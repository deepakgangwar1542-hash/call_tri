"""Hybrid ML scoring, deterministic safety guardrails, SHAP explainability, and dispatch engine."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any
import joblib
import numpy as np
import pandas as pd

from common import (
    ALL_FEATURES,
    CATEGORICAL_FEATURES,
    FEATURE_CATEGORIES,
    FIRST_ROAD_CLASS_MAP,
    JUNCTION_CONTROL_MAP,
    OPTIONAL_CONTEXT_FEATURES,
    ROAD_SURFACE_MAP,
    URBAN_OR_RURAL_MAP,
    find_nearest_mtc,
    normalize_code,
)

MODELS_DIR = Path(__file__).resolve().parent / "models"

_MODEL = None
_CALIBRATOR = None
_META: dict[str, Any] | None = None


def load_artifacts() -> tuple[Any, Any, dict[str, Any]]:
    global _MODEL, _CALIBRATOR, _META
    if _MODEL is None:
        _MODEL = joblib.load(MODELS_DIR / "model.joblib")
        _CALIBRATOR = joblib.load(MODELS_DIR / "calibrator.joblib")
        _META = json.loads((MODELS_DIR / "model_meta.json").read_text(encoding="utf-8"))
    return _MODEL, _CALIBRATOR, _META


def build_feature_df(payload: dict[str, Any]) -> pd.DataFrame:
    row: dict[str, Any] = {
        "hour": int(payload.get("hour", 12)),
        "road_type": payload.get("road_type", "Unknown"),
        "speed_limit": str(payload.get("speed_limit", "-1")),
        "weather": payload.get("weather", "Unknown"),
        "light_condition": payload.get("light_condition", "Unknown"),
        "junction_detail": payload.get("junction_detail", "Unknown"),
        "day_of_week": normalize_code(payload.get("day_of_week", "1"), set(FEATURE_CATEGORIES["day_of_week"])),
        "month": normalize_code(payload.get("month", "1"), set(FEATURE_CATEGORIES["month"])),
    }
    for col in OPTIONAL_CONTEXT_FEATURES:
        row[col] = normalize_code(payload.get(col, "-1"), set(FEATURE_CATEGORIES[col]))

    df = pd.DataFrame([row])
    for col in CATEGORICAL_FEATURES:
        val = df[col].iloc[0]
        if val not in FEATURE_CATEGORIES[col]:
            val = "Unknown" if "Unknown" in FEATURE_CATEGORIES[col] else "-1"
        df[col] = pd.Categorical([val], categories=FEATURE_CATEGORIES[col])
    return df[ALL_FEATURES]


def _evaluate_invariants(payload: dict[str, Any]) -> list[dict[str, str]]:
    invariants: list[dict[str, str]] = []
    speed = int(payload.get("speed_limit", 30))
    light = str(payload.get("light_condition", ""))
    weather = str(payload.get("weather", ""))
    urban_rural = str(payload.get("urban_or_rural_area", "-1"))

    if speed >= 70 and "Darkness" in light:
        invariants.append({
            "rule": "High-Speed Darkness Kinetics",
            "severity": "CRITICAL",
            "reason": f"{speed} mph limit in {light} — extreme stopping-distance and kinetic energy risk.",
        })

    if speed >= 60 and weather in ("Fog or mist", "Snowing, high winds", "Raining, high winds"):
        invariants.append({
            "rule": "Reduced Visibility High Speed",
            "severity": "CRITICAL",
            "reason": f"{speed} mph limit during {weather} — severe multi-vehicle pile-up hazard.",
        })

    if payload.get("ev_involved"):
        invariants.append({
            "rule": "EV Thermal Runaway Protocol",
            "severity": "CRITICAL",
            "reason": "Electric/hybrid vehicle involved — 400V-800V isolation, TIC monitoring, 15m exclusion zone.",
        })

    if payload.get("entrapment"):
        invariants.append({
            "rule": "Confirmed Entrapment",
            "severity": "CRITICAL",
            "reason": "Occupant trapped in wreckage — immediate Fire & Rescue extrication and trauma pre-alert.",
        })

    if payload.get("vru_involved"):
        sev = "CRITICAL" if speed >= 40 else "ELEVATED"
        invariants.append({
            "rule": "Vulnerable Road User Impact",
            "severity": sev,
            "reason": f"Pedestrian/cyclist struck at {speed} mph limit — unprotected kinetic trauma risk.",
        })

    if payload.get("heavy_or_hazmat"):
        invariants.append({
            "rule": "HGV / Hazmat Load",
            "severity": "ELEVATED",
            "reason": "Heavy goods or hazardous material vehicle involved — specialist containment required.",
        })

    if urban_rural == "2" and speed >= 60:
        invariants.append({
            "rule": "Rural Extended Transit",
            "severity": "INFO",
            "reason": "Rural high-speed road — extended ambulance transit time; consider HEMS standby.",
        })

    return invariants


def _compute_ask_next(
    model: Any,
    calibrator: Any,
    base_df: pd.DataFrame,
    base_score: float,
    payload: dict[str, Any],
) -> list[dict[str, Any]]:
    candidates_meta: list[tuple[str, str, str, str]] = []
    candidate_rows: list[pd.DataFrame] = []

    question_specs = [
        ("road_surface_conditions", "What is the road surface condition?", ROAD_SURFACE_MAP),
        ("urban_or_rural_area", "Is the location urban or rural?", URBAN_OR_RURAL_MAP),
        ("first_road_class", "What is the road classification?", FIRST_ROAD_CLASS_MAP),
        ("junction_control", "What junction control is present?", JUNCTION_CONTROL_MAP),
    ]

    for col, question, label_map in question_specs:
        current = normalize_code(payload.get(col, "-1"), set(FEATURE_CATEGORIES[col]))
        if current != "-1":
            continue
        for code, label in label_map.items():
            if code == "-1":
                continue
            df_mod = base_df.copy()
            df_mod[col] = pd.Categorical([code], categories=FEATURE_CATEGORIES[col])
            candidate_rows.append(df_mod)
            candidates_meta.append((col, question, code, label))

    if not candidate_rows:
        return []

    batch_df = pd.concat(candidate_rows, ignore_index=True)
    raw_probs = model.predict_proba(batch_df)[:, 1]
    cal_probs = calibrator.predict(raw_probs)

    by_field: dict[str, dict[str, Any]] = {}
    for (col, question, code, label), score in zip(candidates_meta, cal_probs):
        delta = float(score - base_score)
        entry = by_field.setdefault(
            col,
            {
                "field": col,
                "question": question,
                "max_abs_delta": 0.0,
                "options": [],
            },
        )
        entry["options"].append({
            "value": code,
            "label": label,
            "projected_score": round(float(score), 4),
            "delta_score": round(delta, 4),
        })
        if abs(delta) > entry["max_abs_delta"]:
            entry["max_abs_delta"] = round(abs(delta), 4)

    ranked = sorted(by_field.values(), key=lambda x: x["max_abs_delta"], reverse=True)
    return ranked[:3]


def _build_dispatch_and_methane(
    verdict: str,
    payload: dict[str, Any],
    mtc_info: dict[str, Any] | None,
) -> tuple[dict[str, Any], dict[str, str]]:
    ev = bool(payload.get("ev_involved"))
    entrapment = bool(payload.get("entrapment"))
    vru = bool(payload.get("vru_involved"))
    hazmat = bool(payload.get("heavy_or_hazmat"))
    speed = int(payload.get("speed_limit", 30))

    if verdict == "High risk":
        amb = "Category 1 — Immediate Life Threat (Dual-Crew DCA + CCP)"
        hems = "Pre-Alert" if (entrapment or speed >= 60 or (mtc_info and mtc_info["bypass_recommended"])) else "Standby Advisory"
        police = "RPU Priority (Collision Investigation + Carriageway Closure)"
    elif verdict == "Elevated":
        amb = "Category 2 — Emergency (18-min Target DCA)"
        hems = "Standby Advisory" if (entrapment or speed >= 60) else "Not Indicated"
        police = "RPU Priority" if speed >= 50 else "Local Policing Unit"
    else:
        amb = "Category 3 — Urgent (Assess & Treat)"
        hems = "Not Indicated"
        police = "Local Policing Unit"

    if ev and entrapment:
        fire = "2x Rescue Pumps + Heavy Rescue (EV 400V-800V TIC + 15m Exclusion + Extrication)"
    elif ev:
        fire = "1x Rescue Pump + Thermal Imaging Camera (EV 400V-800V Isolation & 15m Exclusion)"
    elif entrapment:
        fire = "2x Rescue Pumps + Hydraulic Extrication Gear"
    elif hazmat:
        fire = "1x Rescue Pump + Hazmat Environmental Containment Unit"
    else:
        fire = "Routine Standby (Scene Safety / Fluid Spill Check)"

    dispatch = {
        "ambulance": amb,
        "hems": hems,
        "fire_rescue": fire,
        "roads_policing": police,
        "scene_safety": (
            "Establish 15m EV thermal runaway exclusion zone, deploy TIC, isolate HV disconnect."
            if ev
            else "Fend-off appliance positioning, 100m inner cordon, PPE & high-vis mandatory."
        ),
    }

    location_str = payload.get("postcode") or (
        f"{payload['lat']:.4f}, {payload['lon']:.4f}" if payload.get("lat") is not None else "Location pending GPS"
    )
    hazards_list = []
    if ev:
        hazards_list.append("EV/Hybrid HV Battery")
    if entrapment:
        hazards_list.append("Confirmed Entrapment")
    if vru:
        hazards_list.append("Vulnerable Road User")
    if hazmat:
        hazards_list.append("HGV/Hazmat")
    if not hazards_list:
        hazards_list.append(f"{payload.get('weather', 'Unknown weather')} / {payload.get('light_condition', 'Unknown light')}")

    methane = {
        "M_major_incident": "STANDBY — Potential Major Trauma" if verdict == "High risk" else "NO — Standard RTC",
        "E_exact_location": f"{location_str} ({payload.get('road_type', 'Road')}, {speed} mph)",
        "T_type_of_incident": f"RTC — {payload.get('junction_detail', 'Roadway')}",
        "H_hazards": ", ".join(hazards_list),
        "A_access": f"Approach via {payload.get('road_type', 'main carriageway')}; caution for emergency lane.",
        "N_number_of_casualties": "Multiple / Unknown — Triage on arrival" if (entrapment or hazmat) else "1+ Reported",
        "E_emergency_services": f"Amb: {amb.split('—')[0].strip()} | HEMS: {hems} | Fire: {'Extrication/EV' if (ev or entrapment) else 'Routine'} | Police: {police.split('(')[0].strip()}",
    }
    return dispatch, methane


def score_call(payload: dict[str, Any]) -> dict[str, Any]:
    """Run tier-aware LightGBM + Isotonic calibration + deterministic safety overrides."""
    model, calibrator, meta = load_artifacts()
    X_df = build_feature_df(payload)

    raw_prob = float(model.predict_proba(X_df)[:, 1][0])
    ml_score = float(calibrator.predict([raw_prob])[0])

    # Count non-blank optional context fields
    provided_context = sum(
        1
        for col in OPTIONAL_CONTEXT_FEATURES
        if normalize_code(payload.get(col, "-1"), set(FEATURE_CATEGORIES[col])) != "-1"
    )
    if provided_context == 0:
        tier = "T1"
        effective_threshold = float(meta["threshold_t1"])
    elif provided_context <= 2:
        tier = "T2"
        effective_threshold = float(meta["threshold_t2"])
    else:
        tier = "T3"
        effective_threshold = float(meta["threshold_t3"])

    invariants = _evaluate_invariants(payload)
    has_critical = any(inv["severity"] == "CRITICAL" for inv in invariants)
    has_elevated = any(inv["severity"] == "ELEVATED" for inv in invariants)

    if ml_score >= effective_threshold or has_critical:
        verdict = "High risk"
    elif ml_score >= 0.85 * effective_threshold or has_elevated:
        verdict = "Elevated"
    else:
        verdict = "Low risk"

    escalated_by_rule = (verdict == "High risk" and ml_score < effective_threshold and has_critical) or (
        verdict == "Elevated" and ml_score < 0.85 * effective_threshold and has_elevated
    )

    # SHAP-style feature contributions from LightGBM
    contribs = model.booster_.predict(X_df, pred_contrib=True)[0]
    feat_contribs = [
        {
            "feature": feat,
            "value": str(X_df[feat].iloc[0]),
            "contribution": round(float(val), 4),
        }
        for feat, val in zip(ALL_FEATURES, contribs[:-1])
    ]
    top_factors = sorted(feat_contribs, key=lambda x: abs(x["contribution"]), reverse=True)[:5]

    ask_next = _compute_ask_next(model, calibrator, X_df, ml_score, payload)

    lat = payload.get("lat")
    lon = payload.get("lon")
    mtc_info = find_nearest_mtc(float(lat), float(lon)) if (lat is not None and lon is not None) else None

    dispatch, methane = _build_dispatch_and_methane(verdict, payload, mtc_info)

    return {
        "verdict": verdict,
        "ml_score": round(ml_score, 4),
        "raw_prob": round(raw_prob, 4),
        "tier": tier,
        "provided_context_count": provided_context,
        "effective_threshold": round(effective_threshold, 4),
        "escalated_by_rule": escalated_by_rule,
        "invariants": invariants,
        "top_factors": top_factors,
        "ask_next": ask_next,
        "mtc": mtc_info,
        "dispatch": dispatch,
        "methane": methane,
        "model_version": meta["version"],
    }
