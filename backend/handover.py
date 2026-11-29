"""Shift Handover Brief generator."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any


def build_handover_brief(metrics: dict[str, Any], recent_calls: list[dict[str, Any]]) -> str:
    now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    p_at_k = f"{metrics['precision_at_k'] * 100:.1f}%" if metrics["precision_at_k"] is not None else "Pending outcomes"
    lines = [
        f"=== 999 SEVERITY TRIAGE — SHIFT HANDOVER BRIEF ({now_str}) ===",
        f"Total Calls Logged : {metrics['total_calls']}",
        f"High-Risk Flags    : {metrics['high_risk_count']}",
        f"Elevated Flags     : {metrics['elevated_count']}",
        f"Outcomes Recorded  : {metrics['outcomes_recorded']} (Pending: {metrics['outcomes_pending']})",
        f"Live Precision@K   : {p_at_k}",
        "",
        "Recent High-Priority Incidents:",
    ]
    high_calls = [c for c in recent_calls if c["verdict"] in ("High risk", "Elevated")][:5]
    if not high_calls:
        lines.append("  - None logged in current shift.")
    else:
        for c in high_calls:
            inp = c["input"]
            lines.append(
                f"  - Call #{c['id']} [{c['verdict']} | score={c['ml_score']:.3f} | {c['tier']}] "
                f"{inp.get('road_type')} ({inp.get('speed_limit')} mph), {inp.get('weather')}, "
                f"Outcome: {c.get('actual_outcome') or 'Pending'}"
            )
    return "\n".join(lines)
