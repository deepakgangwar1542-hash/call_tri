"""SQLite SHA-256 tamper-evident audit chain for 999 triage calls."""

from __future__ import annotations

from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import sqlite3
from typing import Any

DB_PATH = Path(__file__).resolve().parent / "data" / "triage_audit.db"


def get_conn(db_path: Path | None = None) -> sqlite3.Connection:
    target = db_path or DB_PATH
    target.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(target), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def init_db(db_path: Path | None = None) -> None:
    with get_conn(db_path) as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS calls (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                created_at TEXT NOT NULL,
                input_json TEXT NOT NULL,
                result_json TEXT NOT NULL,
                verdict TEXT NOT NULL,
                ml_score REAL NOT NULL,
                tier TEXT NOT NULL,
                actual_outcome TEXT,
                override_decision TEXT,
                override_reason TEXT,
                input_hash TEXT NOT NULL,
                output_hash TEXT NOT NULL,
                prev_hash TEXT NOT NULL,
                chain_hash TEXT NOT NULL
            )
            """
        )
        conn.commit()


def _sha256(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def log_call(payload: dict[str, Any], result: dict[str, Any], db_path: Path | None = None) -> dict[str, Any]:
    init_db(db_path)
    created_at = datetime.now(timezone.utc).isoformat()
    input_str = json.dumps(payload, sort_keys=True)
    result_str = json.dumps(result, sort_keys=True)
    input_hash = _sha256(input_str)
    output_hash = _sha256(result_str)

    with get_conn(db_path) as conn:
        row = conn.execute("SELECT chain_hash FROM calls ORDER BY id DESC LIMIT 1").fetchone()
        prev_hash = row["chain_hash"] if row else "0" * 64
        chain_hash = _sha256(f"{prev_hash}|{input_hash}|{output_hash}|{created_at}")

        cur = conn.execute(
            """
            INSERT INTO calls (
                created_at, input_json, result_json, verdict, ml_score, tier,
                input_hash, output_hash, prev_hash, chain_hash
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                created_at,
                input_str,
                result_str,
                result["verdict"],
                result["ml_score"],
                result["tier"],
                input_hash,
                output_hash,
                prev_hash,
                chain_hash,
            ),
        )
        conn.commit()
        call_id = cur.lastrowid

    return {
        "call_id": call_id,
        "created_at": created_at,
        "input_hash": input_hash,
        "output_hash": output_hash,
        "prev_hash": prev_hash,
        "chain_hash": chain_hash,
    }


def _row_to_dict(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "created_at": row["created_at"],
        "input": json.loads(row["input_json"]),
        "result": json.loads(row["result_json"]),
        "verdict": row["verdict"],
        "ml_score": row["ml_score"],
        "tier": row["tier"],
        "actual_outcome": row["actual_outcome"],
        "override_decision": row["override_decision"],
        "override_reason": row["override_reason"],
        "input_hash": row["input_hash"],
        "output_hash": row["output_hash"],
        "prev_hash": row["prev_hash"],
        "chain_hash": row["chain_hash"],
    }


def get_calls(limit: int = 50, db_path: Path | None = None) -> list[dict[str, Any]]:
    init_db(db_path)
    with get_conn(db_path) as conn:
        rows = conn.execute("SELECT * FROM calls ORDER BY id DESC LIMIT ?", (limit,)).fetchall()
    return [_row_to_dict(r) for r in rows]


def get_call_by_id(call_id: int, db_path: Path | None = None) -> dict[str, Any] | None:
    init_db(db_path)
    with get_conn(db_path) as conn:
        row = conn.execute("SELECT * FROM calls WHERE id = ?", (call_id,)).fetchone()
    return _row_to_dict(row) if row else None


def update_outcome(call_id: int, outcome: str, db_path: Path | None = None) -> bool:
    init_db(db_path)
    with get_conn(db_path) as conn:
        cur = conn.execute("UPDATE calls SET actual_outcome = ? WHERE id = ?", (outcome, call_id))
        conn.commit()
        return cur.rowcount > 0


def update_override(call_id: int, decision: str, reason: str, db_path: Path | None = None) -> bool:
    init_db(db_path)
    with get_conn(db_path) as conn:
        cur = conn.execute(
            "UPDATE calls SET override_decision = ?, override_reason = ? WHERE id = ?",
            (decision, reason, call_id),
        )
        conn.commit()
        return cur.rowcount > 0


def compute_shift_metrics(db_path: Path | None = None) -> dict[str, Any]:
    calls = get_calls(limit=500, db_path=db_path)
    total = len(calls)
    high_risk_calls = [c for c in calls if c["verdict"] == "High risk"]
    elevated_calls = [c for c in calls if c["verdict"] == "Elevated"]
    recorded_outcomes = [c for c in calls if c["actual_outcome"] is not None]
    pending_outcomes = total - len(recorded_outcomes)

    flagged_with_outcome = [c for c in high_risk_calls if c["actual_outcome"] is not None]
    if flagged_with_outcome:
        true_positives = sum(1 for c in flagged_with_outcome if c["actual_outcome"] == "serious_fatal")
        precision_at_k = round(true_positives / len(flagged_with_outcome), 4)
    else:
        precision_at_k = None

    return {
        "total_calls": total,
        "high_risk_count": len(high_risk_calls),
        "elevated_count": len(elevated_calls),
        "outcomes_recorded": len(recorded_outcomes),
        "outcomes_pending": pending_outcomes,
        "precision_at_k": precision_at_k,
    }


def verify_chain(db_path: Path | None = None) -> dict[str, Any]:
    """Recompute SHA-256 hashes across all audit rows to detect tampering."""
    init_db(db_path)
    with get_conn(db_path) as conn:
        rows = conn.execute(
            "SELECT id, created_at, input_json, result_json, input_hash, output_hash, prev_hash, chain_hash "
            "FROM calls ORDER BY id ASC"
        ).fetchall()

    expected_prev = "0" * 64
    broken_ids: list[int] = []
    verified = 0

    for row in rows:
        calc_in = _sha256(row["input_json"])
        calc_out = _sha256(row["result_json"])
        calc_chain = _sha256(f"{row['prev_hash']}|{calc_in}|{calc_out}|{row['created_at']}")

        intact = (
            row["prev_hash"] == expected_prev
            and row["input_hash"] == calc_in
            and row["output_hash"] == calc_out
            and row["chain_hash"] == calc_chain
        )
        if intact:
            verified += 1
        else:
            broken_ids.append(row["id"])
        expected_prev = row["chain_hash"]

    return {
        "valid": len(broken_ids) == 0,
        "total_records": len(rows),
        "verified_records": verified,
        "broken_ids": broken_ids,
    }
