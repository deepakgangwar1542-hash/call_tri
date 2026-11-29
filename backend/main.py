"""FastAPI backend for UK 999 Call Severity Triage."""

from __future__ import annotations

from contextlib import asynccontextmanager
from datetime import datetime, timezone
import json
import math
from pathlib import Path
from typing import Literal, Optional
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, field_validator

from common import FEATURE_CATEGORIES, SPEED_LIMITS, UK_MTCS
from db import (
    compute_shift_metrics,
    get_call_by_id,
    get_calls,
    init_db,
    log_call,
    update_outcome,
    update_override,
    verify_chain,
)
from geo_weather import lookup_postcode
from handover import build_handover_brief
from intake import redact_and_parse, transcribe_audio_base64
from predict import load_artifacts, score_call
from report import generate_dossier_pdf

BACKEND_DIR = Path(__file__).resolve().parent
HEX_GRID_PATH = BACKEND_DIR / "data" / "processed" / "hex_risk.json"
FRONTEND_DIST = BACKEND_DIR.parent / "frontend" / "dist"

@asynccontextmanager
async def lifespan(_app: FastAPI):
    load_dotenv(BACKEND_DIR / ".env")
    init_db()
    load_artifacts()
    yield


app = FastAPI(title="UK 999 Call Severity Triage API", version="1.0.0", lifespan=lifespan)


def _sanitize_json(obj):
    if isinstance(obj, float) and not math.isfinite(obj):
        return str(obj)
    if isinstance(obj, Exception):
        return str(obj)
    if isinstance(obj, dict):
        return {k: _sanitize_json(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple)):
        return [_sanitize_json(v) for v in obj]
    return obj


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(_request: Request, exc: RequestValidationError):
    return JSONResponse(status_code=422, content={"detail": _sanitize_json(exc.errors())})

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class PredictRequest(BaseModel):
    road_type: str = Field(..., min_length=1)
    speed_limit: int = Field(..., ge=20, le=70)
    weather: str = Field(..., min_length=1)
    light_condition: str = Field(..., min_length=1)
    junction_detail: str = Field(..., min_length=1)

    # T2 time features (auto-filled from UTC now if omitted)
    hour: Optional[int] = Field(default=None, ge=0, le=23)
    day_of_week: Optional[str] = None
    month: Optional[str] = None

    # T3 optional context
    urban_or_rural_area: str = "-1"
    first_road_class: str = "-1"
    junction_control: str = "-1"
    road_surface_conditions: str = "-1"
    police_force: str = "-1"

    # Hazards
    ev_involved: bool = False
    entrapment: bool = False
    vru_involved: bool = False
    heavy_or_hazmat: bool = False

    # Location
    postcode: Optional[str] = None
    lat: Optional[float] = None
    lon: Optional[float] = None

    # Optional: skip DB logging during interactive "Ask Next" previews if desired, default True
    log_to_audit: bool = True

    @field_validator("speed_limit")
    @classmethod
    def check_speed_limit(cls, v: int) -> int:
        if v not in SPEED_LIMITS:
            raise ValueError(f"speed_limit must be one of {SPEED_LIMITS}")
        return v

    @field_validator("road_type")
    @classmethod
    def check_road_type(cls, v: str) -> str:
        if v not in FEATURE_CATEGORIES["road_type"]:
            raise ValueError(f"Invalid road_type: {v}")
        return v

    @field_validator("weather")
    @classmethod
    def check_weather(cls, v: str) -> str:
        if v not in FEATURE_CATEGORIES["weather"]:
            raise ValueError(f"Invalid weather: {v}")
        return v

    @field_validator("light_condition")
    @classmethod
    def check_light(cls, v: str) -> str:
        if v not in FEATURE_CATEGORIES["light_condition"]:
            raise ValueError(f"Invalid light_condition: {v}")
        return v

    @field_validator("junction_detail")
    @classmethod
    def check_junction(cls, v: str) -> str:
        if v not in FEATURE_CATEGORIES["junction_detail"]:
            raise ValueError(f"Invalid junction_detail: {v}")
        return v

    @field_validator("lat", "lon")
    @classmethod
    def check_finite_coord(cls, v: Optional[float]) -> Optional[float]:
        if v is not None and not math.isfinite(v):
            raise ValueError("Coordinate must be finite (not NaN or Inf)")
        return v


class IntakeParseRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=5000)


class TranscribeRequest(BaseModel):
    audio_base64: str = Field(..., min_length=10)
    filename: str = Field(default="voice_note.webm", max_length=120)


class OutcomeRequest(BaseModel):
    outcome: Literal["serious_fatal", "slight"]


class OverrideRequest(BaseModel):
    decision: Literal["Agree", "Escalate", "Downgrade"]
    reason: str = Field(default="", max_length=1000)


@app.get("/api/health")
def health() -> dict:
    _, _, meta = load_artifacts()
    metrics = compute_shift_metrics()
    return {
        "status": "operational",
        "model": meta,
        "total_logged_calls": metrics["total_calls"],
        "db_status": "ok",
    }


@app.post("/api/predict")
def predict_endpoint(req: PredictRequest) -> dict:
    now = datetime.now(timezone.utc)
    payload = req.model_dump()
    if payload["hour"] is None:
        payload["hour"] = now.hour
    if not payload["day_of_week"]:
        # STATS19 day_of_week: 1=Sunday .. 7=Saturday
        payload["day_of_week"] = str(((now.weekday() + 1) % 7) + 1)
    if not payload["month"]:
        payload["month"] = str(now.month)

    result = score_call(payload)
    audit = None
    if req.log_to_audit:
        audit = log_call(payload, result)

    return {
        **result,
        "audit": audit,
        "input_echo": payload,
    }


@app.post("/api/intake/parse")
def intake_parse_endpoint(req: IntakeParseRequest) -> dict:
    return redact_and_parse(req.text)


@app.post("/api/intake/transcribe")
def intake_transcribe_endpoint(req: TranscribeRequest) -> dict:
    try:
        text = transcribe_audio_base64(req.audio_base64, req.filename)
        return {"text": text}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.get("/api/lookup/postcode/{postcode}")
def postcode_lookup_endpoint(postcode: str) -> dict:
    try:
        return lookup_postcode(postcode)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@app.get("/api/calls")
def list_calls_endpoint() -> dict:
    calls = get_calls(limit=50)
    metrics = compute_shift_metrics()
    return {
        "calls": calls,
        "metrics": metrics,
    }


@app.post("/api/calls/{call_id}/outcome")
def record_outcome_endpoint(call_id: int, req: OutcomeRequest) -> dict:
    ok = update_outcome(call_id, req.outcome)
    if not ok:
        raise HTTPException(status_code=404, detail=f"Call #{call_id} not found")
    return {"status": "updated", "call_id": call_id, "outcome": req.outcome, "metrics": compute_shift_metrics()}


@app.post("/api/calls/{call_id}/override")
def record_override_endpoint(call_id: int, req: OverrideRequest) -> dict:
    ok = update_override(call_id, req.decision, req.reason)
    if not ok:
        raise HTTPException(status_code=404, detail=f"Call #{call_id} not found")
    return {"status": "updated", "call_id": call_id, "decision": req.decision}


@app.get("/api/calls/{call_id}/dossier.pdf")
def dossier_pdf_endpoint(call_id: int) -> Response:
    rec = get_call_by_id(call_id)
    if not rec:
        raise HTTPException(status_code=404, detail=f"Call #{call_id} not found")
    pdf_bytes = generate_dossier_pdf(rec)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="call_{call_id}_dossier.pdf"'},
    )


@app.get("/api/audit/verify")
def audit_verify_endpoint() -> dict:
    return verify_chain()


@app.get("/api/shift/summary")
def shift_summary_endpoint() -> dict:
    metrics = compute_shift_metrics()
    calls = get_calls(limit=50)
    brief = build_handover_brief(metrics, calls)
    return {
        "metrics": metrics,
        "handover_brief": brief,
    }


@app.get("/api/map/risk-grid")
def map_risk_grid_endpoint() -> dict:
    cells = []
    if HEX_GRID_PATH.exists():
        cells = json.loads(HEX_GRID_PATH.read_text(encoding="utf-8"))
    return {
        "cells": cells,
        "mtcs": UK_MTCS,
    }


if FRONTEND_DIST.exists():
    app.mount("/", StaticFiles(directory=str(FRONTEND_DIST), html=True), name="frontend")
