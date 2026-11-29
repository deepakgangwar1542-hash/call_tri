"""Free-text 999 call transcript PII redaction, Groq LLM extraction, and Whisper transcription."""

from __future__ import annotations

import base64
import json
import os
import re
from typing import Any
import requests

from common import FEATURE_CATEGORIES, SPEED_LIMITS

# Regex patterns for PII redaction
UK_POSTCODE_RE = re.compile(r"\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b", re.IGNORECASE)
PHONE_RE = re.compile(r"\b(?:\+44\s?7\d{3}|\(?07\d{3}\)?|0\d{2,4})[\s-]?\d{3}[\s-]?\d{3,4}\b")
EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
NAME_RE = re.compile(
    r"\b(?:my name is|caller is|i am|this is|name:|caller:)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)",
    re.IGNORECASE,
)


def _regex_extract(text: str) -> dict[str, Any]:
    low = text.lower()

    speed_limit = 30
    speed_match = re.search(r"\b(20|30|40|50|60|70)\s*(?:mph|miles per hour|zone|limit)?\b", low)
    if speed_match:
        speed_limit = int(speed_match.group(1))
    elif "motorway" in low or re.search(r"\bm\d{1,2}\b", low):
        speed_limit = 70
    elif "national speed limit" in low or "dual carriageway" in low:
        speed_limit = 60
    elif "school" in low or "residential" in low:
        speed_limit = 20

    road_type = "Single carriageway"
    if "roundabout" in low:
        road_type = "Roundabout"
    elif "dual carriageway" in low or "motorway" in low or re.search(r"\bm\d{1,2}\b", low):
        road_type = "Dual carriageway"
    elif "slip road" in low:
        road_type = "Slip road"
    elif "one way" in low or "one-way" in low:
        road_type = "One way street"

    weather = "Fine, no high winds"
    if "fog" in low or "mist" in low or "low visibility" in low:
        weather = "Fog or mist"
    elif ("snow" in low or "blizzard" in low or "sleet" in low) and ("wind" in low or "gale" in low or "storm" in low):
        weather = "Snowing, high winds"
    elif "snow" in low or "blizzard" in low or "sleet" in low:
        weather = "Snowing, no high winds"
    elif ("rain" in low or "pouring" in low or "heavy rain" in low or "downpour" in low) and (
        "wind" in low or "gale" in low or "storm" in low
    ):
        weather = "Raining, high winds"
    elif "rain" in low or "wet" in low or "drizzle" in low or "pouring" in low or "downpour" in low:
        weather = "Raining, no high winds"
    elif "wind" in low or "gale" in low or "storm" in low:
        weather = "Fine, high winds"

    light_condition = "Daylight"
    if "no street light" in low or "unlit" in low or "pitch black" in low or "no lighting" in low:
        light_condition = "Darkness - no lighting"
    elif "dark" in low or "night" in low or "midnight" in low or "dusk" in low or "evening" in low:
        light_condition = "Darkness - lights lit"

    junction_detail = "Not at junction / roundabout / slip road"
    if "crossroad" in low:
        junction_detail = "Crossroads"
    elif "t-junction" in low or "t junction" in low or "staggered" in low:
        junction_detail = "T or staggered junction"
    elif "driveway" in low or "private drive" in low:
        junction_detail = "Private drive or entrance"
    elif "junction" in low:
        junction_detail = "Other junction"

    ev_involved = any(
        k in low for k in ("electric", "ev ", "ev,", "ev.", "tesla", "hybrid", "battery", "lithium", "smoking")
    )
    entrapment = any(
        k in low for k in ("trapped", "entrapment", "pinned", "cut out", "can't get out", "cannot get out", "stuck inside")
    )
    vru_involved = any(
        k in low
        for k in (
            "pedestrian",
            "cyclist",
            "bicycle",
            "bike",
            "motorbike",
            "motorcycle",
            "hit a person",
            "knocked down",
            "mobility scooter",
        )
    )
    heavy_or_hazmat = any(
        k in low for k in ("lorry", "hgv", "truck", "tanker", "hazmat", "chemical", "bus", "coach", "artic")
    )

    road_surface_conditions = "-1"
    if "ice" in low or "icy" in low or "frost" in low or "black ice" in low:
        road_surface_conditions = "4"
    elif "flood" in low or "standing water" in low:
        road_surface_conditions = "5"
    elif "snow" in low:
        road_surface_conditions = "3"
    elif "wet" in low or "rain" in low or "slippery" in low:
        road_surface_conditions = "2"

    urban_or_rural_area = "-1"
    if "rural" in low or "country lane" in low or "countryside" in low or "village" in low:
        urban_or_rural_area = "2"
    elif "city" in low or "town" in low or "urban" in low or "high street" in low:
        urban_or_rural_area = "1"

    return {
        "road_type": road_type,
        "speed_limit": speed_limit,
        "weather": weather,
        "light_condition": light_condition,
        "junction_detail": junction_detail,
        "ev_involved": ev_involved,
        "entrapment": entrapment,
        "vru_involved": vru_involved,
        "heavy_or_hazmat": heavy_or_hazmat,
        "road_surface_conditions": road_surface_conditions,
        "urban_or_rural_area": urban_or_rural_area,
    }


def _groq_extract(redacted_text: str, fallback: dict[str, Any]) -> tuple[dict[str, Any], str]:
    api_key = os.getenv("GROQ_API_KEY", "").strip()
    if not api_key:
        return fallback, "local_regex"

    system_prompt = (
        "You are a UK 999 emergency road-traffic collision CAD extractor. "
        "Extract structured STATS19 fields from the caller transcript as a JSON object with exact keys:\n"
        f"- road_type: one of {FEATURE_CATEGORIES['road_type']}\n"
        f"- speed_limit: integer one of {SPEED_LIMITS} (infer 70 for motorway, 60 for rural/dual carriageway if unspecified, 30 for urban/town)\n"
        f"- weather: one of {FEATURE_CATEGORIES['weather']}\n"
        f"- light_condition: one of {FEATURE_CATEGORIES['light_condition']}\n"
        f"- junction_detail: one of {FEATURE_CATEGORIES['junction_detail']}\n"
        "- ev_involved: boolean (true if electric/hybrid/Tesla/battery/EV mentioned)\n"
        "- entrapment: boolean (true if someone is trapped/pinned/stuck inside)\n"
        "- vru_involved: boolean (true if pedestrian, cyclist, motorbike, scooter involved)\n"
        "- heavy_or_hazmat: boolean (true if HGV, lorry, truck, tanker, bus, hazmat involved)\n"
        "- road_surface_conditions: string code ('1'=Dry, '2'=Wet/damp, '3'=Snow, '4'=Frost/ice, '5'=Flood, '-1'=Unknown)\n"
        "- urban_or_rural_area: string code ('1'=Urban, '2'=Rural, '-1'=Unknown)\n"
        "Return ONLY valid JSON."
    )

    try:
        resp = requests.post(
            "https://api.groq.com/openai/v1/chat/completions",
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            },
            json={
                "model": "openai/gpt-oss-20b",
                "temperature": 0.0,
                "response_format": {"type": "json_object"},
                "messages": [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": redacted_text},
                ],
            },
            timeout=8,
        )
        if resp.status_code != 200:
            return fallback, "local_regex"

        content = resp.json()["choices"][0]["message"]["content"]
        parsed = json.loads(content)

        validated = dict(fallback)
        if parsed.get("road_type") in FEATURE_CATEGORIES["road_type"]:
            validated["road_type"] = parsed["road_type"]
        if parsed.get("speed_limit") in SPEED_LIMITS:
            validated["speed_limit"] = int(parsed["speed_limit"])
        if parsed.get("weather") in FEATURE_CATEGORIES["weather"]:
            validated["weather"] = parsed["weather"]
        if parsed.get("light_condition") in FEATURE_CATEGORIES["light_condition"]:
            validated["light_condition"] = parsed["light_condition"]
        if parsed.get("junction_detail") in FEATURE_CATEGORIES["junction_detail"]:
            validated["junction_detail"] = parsed["junction_detail"]

        for bkey in ("ev_involved", "entrapment", "vru_involved", "heavy_or_hazmat"):
            if isinstance(parsed.get(bkey), bool):
                validated[bkey] = parsed[bkey]

        for ckey in ("road_surface_conditions", "urban_or_rural_area"):
            val = str(parsed.get(ckey, ""))
            if val in FEATURE_CATEGORIES[ckey]:
                validated[ckey] = val

        return validated, "groq_gpt_oss_20b"
    except Exception:
        return fallback, "local_regex"


def redact_and_parse(text: str) -> dict[str, Any]:
    """Redact PII ([phone], [postcode], [email], [name]) locally, then extract STATS19 fields."""
    highlights: list[dict[str, Any]] = []
    redacted = text

    pc_match = UK_POSTCODE_RE.search(text)
    extracted_postcode = pc_match.group(0).upper().strip() if pc_match else None

    def _sub_with_tag(pattern: re.Pattern[str], tag: str, src: str, group_idx: int = 0) -> str:
        def _repl(m: re.Match[str]) -> str:
            if group_idx == 0:
                highlights.append({"type": tag, "original_length": len(m.group(0))})
                return f"[{tag}]"
            full = m.group(0)
            target = m.group(group_idx)
            highlights.append({"type": tag, "original_length": len(target)})
            return full.replace(target, f"[{tag}]")

        return pattern.sub(_repl, src)

    redacted = _sub_with_tag(EMAIL_RE, "email", redacted)
    redacted = _sub_with_tag(PHONE_RE, "phone", redacted)
    redacted = _sub_with_tag(UK_POSTCODE_RE, "postcode", redacted)
    redacted = _sub_with_tag(NAME_RE, "name", redacted, group_idx=1)

    fallback = _regex_extract(text)
    extracted, extractor = _groq_extract(redacted, fallback)
    if extracted_postcode:
        extracted["postcode"] = extracted_postcode

    return {
        "redacted_text": redacted,
        "redaction_count": len(highlights),
        "highlights": highlights,
        "extractor": extractor,
        "extracted": extracted,
    }


def transcribe_audio_base64(audio_base64: str, filename: str = "voice_note.webm") -> str:
    """Transcribe base64-encoded audio using Groq Whisper-large-v3-turbo."""
    api_key = os.getenv("GROQ_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("GROQ_API_KEY is not configured in backend/.env")

    # Strip optional data URL prefix (e.g. data:audio/webm;base64,...)
    if "," in audio_base64:
        audio_base64 = audio_base64.split(",", 1)[1]
    raw_bytes = base64.b64decode(audio_base64)

    resp = requests.post(
        "https://api.groq.com/openai/v1/audio/transcriptions",
        headers={"Authorization": f"Bearer {api_key}"},
        files={"file": (filename, raw_bytes)},
        data={"model": "whisper-large-v3-turbo", "language": "en"},
        timeout=20,
    )
    if resp.status_code != 200:
        raise RuntimeError(f"Groq Whisper error ({resp.status_code}): {resp.text[:200]}")
    return (resp.json().get("text") or "").strip()
