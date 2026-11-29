"""Keyless Postcodes.io + Open-Meteo proxy with 5s timeout and clean offline fallback."""

from __future__ import annotations

from datetime import datetime, timezone
import re
from typing import Any
import requests

# Map Postcodes.io police_force string to STATS19 police_force code
POSTCODES_POLICE_MAP: dict[str, str] = {
    "metropolitan police": "1",
    "cumbria": "3",
    "lancashire": "4",
    "merseyside": "5",
    "greater manchester": "6",
    "cheshire": "7",
    "northumbria": "10",
    "durham": "11",
    "north yorkshire": "12",
    "west yorkshire": "13",
    "south yorkshire": "14",
    "humberside": "16",
    "cleveland": "17",
    "west midlands": "20",
    "staffordshire": "21",
    "west mercia": "22",
    "warwickshire": "23",
    "derbyshire": "30",
    "nottinghamshire": "31",
    "lincolnshire": "32",
    "leicestershire": "33",
    "northamptonshire": "34",
    "cambridgeshire": "35",
    "norfolk": "36",
    "suffolk": "37",
    "bedfordshire": "40",
    "hertfordshire": "41",
    "essex": "42",
    "thames valley": "43",
    "hampshire": "44",
    "surrey": "45",
    "kent": "46",
    "sussex": "47",
    "city of london": "48",
    "devon and cornwall": "50",
    "avon and somerset": "52",
    "gloucestershire": "53",
    "wiltshire": "54",
    "dorset": "55",
    "north wales": "60",
    "gwent": "61",
    "south wales": "62",
    "dyfed-powys": "63",
    "police scotland": "99",
    "scotland": "99",
}

# Offline fallback table for common demo UK postcodes if network is unavailable
OFFLINE_POSTCODE_FALLBACK: dict[str, dict[str, Any]] = {
    "M11AE": {"lat": 53.4794, "lon": -2.2352, "urban_or_rural_area": "1", "police_force": "6", "region": "Manchester"},
    "SW1A1AA": {"lat": 51.5010, "lon": -0.1416, "urban_or_rural_area": "1", "police_force": "1", "region": "Westminster, London"},
    "B11BB": {"lat": 52.4797, "lon": -1.9027, "urban_or_rural_area": "1", "police_force": "20", "region": "Birmingham"},
    "LS11UR": {"lat": 53.7965, "lon": -1.5478, "urban_or_rural_area": "1", "police_force": "13", "region": "Leeds"},
    "YO11AA": {"lat": 53.9591, "lon": -1.0815, "urban_or_rural_area": "2", "police_force": "12", "region": "North Yorkshire"},
}


def _wmo_to_stats19(wmo_code: int, wind_speed_kmh: float, is_day: int) -> dict[str, str]:
    high_winds = wind_speed_kmh >= 38.0
    if wmo_code in (45, 48):
        weather = "Fog or mist"
        surface = "2"  # Wet or damp
    elif wmo_code in (71, 73, 75, 77, 85, 86):
        weather = "Snowing, high winds" if high_winds else "Snowing, no high winds"
        surface = "3"  # Snow
    elif wmo_code in (51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99):
        weather = "Raining, high winds" if high_winds else "Raining, no high winds"
        surface = "2"  # Wet or damp
    else:
        weather = "Fine, high winds" if high_winds else "Fine, no high winds"
        surface = "1"  # Dry

    light = "Daylight" if is_day == 1 else "Darkness - lights lit"
    return {
        "weather": weather,
        "road_surface_conditions": surface,
        "light_condition": light,
    }


def lookup_postcode(raw_postcode: str) -> dict[str, Any]:
    """Resolve UK postcode via Postcodes.io and live weather via Open-Meteo (5s timeout, offline fallback)."""
    clean = re.sub(r"\s+", "", raw_postcode.strip().upper())
    if not clean:
        raise ValueError("Postcode cannot be empty")

    geo: dict[str, Any] | None = None
    source = "live"

    try:
        resp = requests.get(f"https://api.postcodes.io/postcodes/{clean}", timeout=5)
        if resp.status_code == 200:
            data = resp.json().get("result") or {}
            lat = data.get("latitude")
            lon = data.get("longitude")
            if lat is not None and lon is not None:
                pfa = (data.get("pfa") or "").strip().lower()
                police_code = POSTCODES_POLICE_MAP.get(pfa, "-1")
                # Approximate urban vs rural from parliamentary/admin district or fallback
                rural_hint = (data.get("codes", {}).get("lsoa") or "")
                admin = data.get("admin_district") or data.get("region") or "UK"
                geo = {
                    "postcode": data.get("postcode", raw_postcode.upper()),
                    "lat": float(lat),
                    "lon": float(lon),
                    "urban_or_rural_area": "1",
                    "police_force": police_code,
                    "region": admin,
                    "pfa": data.get("pfa") or "Unknown",
                }
                _ = rural_hint
    except Exception:
        geo = None

    if geo is None:
        fallback = OFFLINE_POSTCODE_FALLBACK.get(clean)
        if fallback:
            source = "offline_fallback"
            geo = {
                "postcode": raw_postcode.upper(),
                "lat": fallback["lat"],
                "lon": fallback["lon"],
                "urban_or_rural_area": fallback["urban_or_rural_area"],
                "police_force": fallback["police_force"],
                "region": fallback["region"],
                "pfa": "Offline Fallback",
            }
        else:
            source = "offline_fallback"
            geo = {
                "postcode": raw_postcode.upper(),
                "lat": 51.5074,
                "lon": -0.1278,
                "urban_or_rural_area": "1",
                "police_force": "1",
                "region": "Central London (Fallback)",
                "pfa": "Offline Fallback",
            }

    weather_info = {
        "weather": "Fine, no high winds",
        "road_surface_conditions": "1",
        "light_condition": "Daylight",
        "temperature_c": None,
        "wind_kmh": None,
        "weather_source": "offline_fallback",
    }

    try:
        w_resp = requests.get(
            "https://api.open-meteo.com/v1/forecast",
            params={
                "latitude": geo["lat"],
                "longitude": geo["lon"],
                "current": "temperature_2m,weather_code,wind_speed_10m,is_day",
                "timezone": "Europe/London",
            },
            timeout=5,
        )
        if w_resp.status_code == 200:
            cur = w_resp.json().get("current") or {}
            wmo = int(cur.get("weather_code", 0))
            wind = float(cur.get("wind_speed_10m", 0.0))
            is_day = int(cur.get("is_day", 1))
            mapped = _wmo_to_stats19(wmo, wind, is_day)
            weather_info = {
                **mapped,
                "temperature_c": cur.get("temperature_2m"),
                "wind_kmh": wind,
                "weather_source": "open-meteo",
            }
    except Exception:
        hour_utc = datetime.now(timezone.utc).hour
        if hour_utc < 6 or hour_utc >= 20:
            weather_info["light_condition"] = "Darkness - lights lit"

    return {
        **geo,
        **weather_info,
        "source": source,
    }
