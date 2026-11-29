"""Comprehensive backend tests covering validation, 3-tier ML scoring, overrides, MTC routing, SHA-256 chain, and PDF."""

from __future__ import annotations

from pathlib import Path
import sys
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

from common import find_nearest_mtc
from db import get_conn, log_call, verify_chain
from intake import redact_and_parse
from main import app

client = TestClient(app)


def test_health_endpoint() -> None:
    resp = client.get("/api/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "operational"
    assert "threshold_t1" in data["model"]
    assert "threshold_t2" in data["model"]
    assert "threshold_t3" in data["model"]


def test_validation_rejects_invalid_and_nan() -> None:
    # Missing required fields -> 422
    resp = client.post("/api/predict", json={"speed_limit": 30})
    assert resp.status_code == 422

    # Invalid speed limit -> 422
    resp = client.post(
        "/api/predict",
        json={
            "road_type": "Roundabout",
            "speed_limit": 999,
            "weather": "Fine, no high winds",
            "light_condition": "Daylight",
            "junction_detail": "Not at junction / roundabout / slip road",
        },
    )
    assert resp.status_code == 422

    # NaN coordinate -> 422
    resp = client.post(
        "/api/predict",
        content='{"road_type":"Roundabout","speed_limit":30,"weather":"Fine, no high winds","light_condition":"Daylight","junction_detail":"Not at junction / roundabout / slip road","lat":NaN}',
        headers={"Content-Type": "application/json"},
    )
    assert resp.status_code == 422


def test_t1_high_risk_scenario() -> None:
    resp = client.post(
        "/api/predict",
        json={
            "road_type": "Dual carriageway",
            "speed_limit": 70,
            "weather": "Fog or mist",
            "light_condition": "Darkness - no lighting",
            "junction_detail": "Not at junction / roundabout / slip road",
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["tier"] == "T1"
    assert data["verdict"] == "High risk"


def test_t1_low_risk_scenario() -> None:
    resp = client.post(
        "/api/predict",
        json={
            "road_type": "Roundabout",
            "speed_limit": 20,
            "weather": "Fine, no high winds",
            "light_condition": "Daylight",
            "junction_detail": "Not at junction / roundabout / slip road",
            "hour": 12,
            "day_of_week": "3",
            "month": "6",
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["tier"] == "T1"
    assert data["verdict"] == "Low risk"


def test_ev_and_entrapment_overrides() -> None:
    resp = client.post(
        "/api/predict",
        json={
            "road_type": "Roundabout",
            "speed_limit": 20,
            "weather": "Fine, no high winds",
            "light_condition": "Daylight",
            "junction_detail": "Not at junction / roundabout / slip road",
            "ev_involved": True,
            "entrapment": True,
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["verdict"] == "High risk"
    rules = {inv["rule"] for inv in data["invariants"]}
    assert "EV Thermal Runaway Protocol" in rules
    assert "Confirmed Entrapment" in rules
    assert "15m" in data["dispatch"]["fire_rescue"]


def test_mtc_haversine_routing() -> None:
    # Central London should route to Royal London or King's College / St George's
    mtc = find_nearest_mtc(51.5186, -0.0597)
    assert mtc["name"] == "Royal London Hospital"
    assert mtc["distance_km"] < 1.0
    assert mtc["bypass_recommended"] is False

    # Rural Highlands should trigger HEMS bypass (>35 min road ETA)
    remote = find_nearest_mtc(57.4778, -4.2247)
    assert remote["bypass_recommended"] is True
    assert "BYPASS LOCAL A&E" in remote["recommendation"]


def test_audit_chain_and_pdf_dossier() -> None:
    r1 = client.post(
        "/api/predict",
        json={
            "road_type": "Single carriageway",
            "speed_limit": 60,
            "weather": "Raining, high winds",
            "light_condition": "Darkness - lights unlit",
            "junction_detail": "T or staggered junction",
            "lat": 53.4794,
            "lon": -2.2352,
        },
    )
    assert r1.status_code == 200
    a1 = r1.json()["audit"]
    assert a1 is not None
    call_id_1 = a1["call_id"]

    r2 = client.post(
        "/api/predict",
        json={
            "road_type": "Roundabout",
            "speed_limit": 20,
            "weather": "Fine, no high winds",
            "light_condition": "Daylight",
            "junction_detail": "Not at junction / roundabout / slip road",
        },
    )
    assert r2.status_code == 200
    a2 = r2.json()["audit"]
    assert a2["prev_hash"] == a1["chain_hash"]

    pdf_resp = client.get(f"/api/calls/{call_id_1}/dossier.pdf")
    assert pdf_resp.status_code == 200
    assert pdf_resp.headers["content-type"] == "application/pdf"
    assert pdf_resp.content.startswith(b"%PDF")


def test_intake_pii_redaction() -> None:
    parsed = redact_and_parse(
        "My name is John Smith, phone 07700900123, email john@example.com, near M1 1AE on a 70 mph motorway in thick fog, electric car trapped."
    )
    assert "[name]" in parsed["redacted_text"]
    assert "[phone]" in parsed["redacted_text"]
    assert "[email]" in parsed["redacted_text"]
    assert "[postcode]" in parsed["redacted_text"]
    assert parsed["extracted"]["speed_limit"] == 70
    assert parsed["extracted"]["weather"] == "Fog or mist"
    assert parsed["extracted"]["ev_involved"] is True
    assert parsed["extracted"]["entrapment"] is True


def test_audit_verify_endpoint_and_tamper_detection(tmp_path: Path) -> None:
    resp = client.get("/api/audit/verify")
    assert resp.status_code == 200
    body = resp.json()
    assert "valid" in body
    assert "total_records" in body
    assert "verified_records" in body

    # Isolated DB tamper check
    test_db = tmp_path / "tamper.db"
    log_call({"speed_limit": 30}, {"verdict": "Low risk", "ml_score": 0.1, "tier": "T1"}, db_path=test_db)
    log_call({"speed_limit": 70}, {"verdict": "High risk", "ml_score": 0.8, "tier": "T1"}, db_path=test_db)
    intact = verify_chain(db_path=test_db)
    assert intact["valid"] is True
    assert intact["total_records"] == 2
    assert intact["verified_records"] == 2

    with get_conn(test_db) as conn:
        conn.execute("UPDATE calls SET verdict = 'Low risk', result_json = '{\"verdict\":\"Low risk\"}' WHERE id = 2")
        conn.commit()

    tampered = verify_chain(db_path=test_db)
    assert tampered["valid"] is False
    assert 2 in tampered["broken_ids"]


def test_shift_summary_and_risk_grid_endpoints() -> None:
    shift_resp = client.get("/api/shift/summary")
    assert shift_resp.status_code == 200
    shift_data = shift_resp.json()
    assert "metrics" in shift_data
    assert "handover_brief" in shift_data

    grid_resp = client.get("/api/map/risk-grid")
    assert grid_resp.status_code == 200
    grid_data = grid_resp.json()
    assert "cells" in grid_data
    assert len(grid_data["mtcs"]) == 22
