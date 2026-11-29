"""Shared STATS19 codebook mappings, feature definitions, and 22 UK Major Trauma Centres."""

from __future__ import annotations

import math
from typing import Any

# Base T1 features (known on every 999 call)
ROAD_TYPE_MAP: dict[int, str] = {
    1: "Roundabout",
    2: "One way street",
    3: "Dual carriageway",
    6: "Single carriageway",
    7: "Slip road",
    12: "One way street/Slip road",
    9: "Unknown",
    -1: "Unknown",
}

SPEED_LIMITS: list[int] = [20, 30, 40, 50, 60, 70]

WEATHER_MAP: dict[int, str] = {
    1: "Fine, no high winds",
    2: "Raining, no high winds",
    3: "Snowing, no high winds",
    4: "Fine, high winds",
    5: "Raining, high winds",
    6: "Snowing, high winds",
    7: "Fog or mist",
    8: "Other",
    9: "Unknown",
    -1: "Unknown",
}

LIGHT_CONDITION_MAP: dict[int, str] = {
    1: "Daylight",
    4: "Darkness - lights lit",
    5: "Darkness - lights unlit",
    6: "Darkness - no lighting",
    7: "Darkness - lighting unknown",
    -1: "Unknown",
}

# Supports both legacy and STATS20 2024 codes
JUNCTION_DETAIL_MAP: dict[int, str] = {
    0: "Not at junction / roundabout / slip road",
    1: "Not at junction / roundabout / slip road",
    2: "Not at junction / roundabout / slip road",
    5: "Not at junction / roundabout / slip road",
    3: "T or staggered junction",
    13: "T or staggered junction",
    6: "Crossroads",
    16: "Crossroads",
    7: "More than 4 arms (not roundabout)",
    17: "More than 4 arms (not roundabout)",
    8: "Private drive or entrance",
    18: "Private drive or entrance",
    9: "Other junction",
    19: "Other junction",
    99: "Unknown",
    -1: "Unknown",
}

# Optional context T3 features
URBAN_OR_RURAL_MAP: dict[str, str] = {
    "1": "Urban",
    "2": "Rural",
    "-1": "Unknown",
}

FIRST_ROAD_CLASS_MAP: dict[str, str] = {
    "1": "Motorway",
    "2": "A(M) road",
    "3": "A road",
    "4": "B road",
    "5": "C road",
    "6": "Unclassified",
    "-1": "Unknown",
}

JUNCTION_CONTROL_MAP: dict[str, str] = {
    "1": "Authorised person",
    "2": "Automatic traffic signal",
    "3": "Stop sign",
    "4": "Give way or uncontrolled",
    "-1": "Unknown",
}

ROAD_SURFACE_MAP: dict[str, str] = {
    "1": "Dry",
    "2": "Wet or damp",
    "3": "Snow",
    "4": "Frost or ice",
    "5": "Flood",
    "-1": "Unknown",
}

POLICE_FORCE_MAP: dict[str, str] = {
    "1": "Metropolitan Police",
    "3": "Cumbria",
    "4": "Lancashire",
    "5": "Merseyside",
    "6": "Greater Manchester",
    "7": "Cheshire",
    "10": "Northumbria",
    "11": "Durham",
    "12": "North Yorkshire",
    "13": "West Yorkshire",
    "14": "South Yorkshire",
    "16": "Humberside",
    "17": "Cleveland",
    "20": "West Midlands",
    "21": "Staffordshire",
    "22": "West Mercia",
    "23": "Warwickshire",
    "30": "Derbyshire",
    "31": "Nottinghamshire",
    "32": "Lincolnshire",
    "33": "Leicestershire",
    "34": "Northamptonshire",
    "35": "Cambridgeshire",
    "36": "Norfolk",
    "37": "Suffolk",
    "40": "Bedfordshire",
    "41": "Hertfordshire",
    "42": "Essex",
    "43": "Thames Valley",
    "44": "Hampshire",
    "45": "Surrey",
    "46": "Kent",
    "47": "Sussex",
    "48": "City of London",
    "50": "Devon and Cornwall",
    "52": "Avon and Somerset",
    "53": "Gloucestershire",
    "54": "Wiltshire",
    "55": "Dorset",
    "60": "North Wales",
    "61": "Gwent",
    "62": "South Wales",
    "63": "Dyfed-Powys",
    "99": "Police Scotland",
    "-1": "Unknown",
}

CATEGORICAL_FEATURES: list[str] = [
    "road_type",
    "speed_limit",
    "weather",
    "light_condition",
    "junction_detail",
    "day_of_week",
    "month",
    "urban_or_rural_area",
    "first_road_class",
    "junction_control",
    "road_surface_conditions",
    "police_force",
]

NUMERIC_FEATURES: list[str] = ["hour"]

ALL_FEATURES: list[str] = NUMERIC_FEATURES + CATEGORICAL_FEATURES

OPTIONAL_CONTEXT_FEATURES: list[str] = [
    "urban_or_rural_area",
    "first_road_class",
    "junction_control",
    "road_surface_conditions",
    "police_force",
]

# Fixed category vocabularies so LightGBM inference matches training categories exactly
FEATURE_CATEGORIES: dict[str, list[str]] = {
    "road_type": [
        "Roundabout",
        "One way street",
        "Dual carriageway",
        "Single carriageway",
        "Slip road",
        "One way street/Slip road",
        "Unknown",
    ],
    "speed_limit": ["20", "30", "40", "50", "60", "70", "-1"],
    "weather": [
        "Fine, no high winds",
        "Raining, no high winds",
        "Snowing, no high winds",
        "Fine, high winds",
        "Raining, high winds",
        "Snowing, high winds",
        "Fog or mist",
        "Other",
        "Unknown",
    ],
    "light_condition": [
        "Daylight",
        "Darkness - lights lit",
        "Darkness - lights unlit",
        "Darkness - no lighting",
        "Darkness - lighting unknown",
        "Unknown",
    ],
    "junction_detail": [
        "Not at junction / roundabout / slip road",
        "T or staggered junction",
        "Crossroads",
        "More than 4 arms (not roundabout)",
        "Private drive or entrance",
        "Other junction",
        "Unknown",
    ],
    "day_of_week": ["1", "2", "3", "4", "5", "6", "7", "-1"],
    "month": ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "-1"],
    "urban_or_rural_area": ["1", "2", "-1"],
    "first_road_class": ["1", "2", "3", "4", "5", "6", "-1"],
    "junction_control": ["1", "2", "3", "4", "-1"],
    "road_surface_conditions": ["1", "2", "3", "4", "5", "-1"],
    "police_force": sorted(list(POLICE_FORCE_MAP.keys())),
}

# 22 Real UK Major Trauma Centres (MTCs)
UK_MTCS: list[dict[str, Any]] = [
    {"name": "Royal London Hospital", "city": "London", "lat": 51.5186, "lon": -0.0597},
    {"name": "St George's Hospital", "city": "Tooting, London", "lat": 51.4267, "lon": -0.1749},
    {"name": "King's College Hospital", "city": "Denmark Hill, London", "lat": 51.4682, "lon": -0.0938},
    {"name": "Salford Royal Hospital", "city": "Manchester", "lat": 53.4876, "lon": -2.3234},
    {"name": "Queen Elizabeth Hospital", "city": "Birmingham", "lat": 52.4508, "lon": -1.9388},
    {"name": "Addenbrooke's Hospital", "city": "Cambridge", "lat": 52.1753, "lon": 0.1411},
    {"name": "John Radcliffe Hospital", "city": "Oxford", "lat": 51.7638, "lon": -1.2197},
    {"name": "Leeds General Infirmary", "city": "Leeds", "lat": 53.8027, "lon": -1.5519},
    {"name": "Northern General Hospital", "city": "Sheffield", "lat": 53.4094, "lon": -1.4567},
    {"name": "Royal Victoria Infirmary (RVI)", "city": "Newcastle", "lat": 54.9799, "lon": -1.6194},
    {"name": "Southmead Hospital", "city": "Bristol", "lat": 51.4970, "lon": -2.5920},
    {"name": "Derriford Hospital", "city": "Plymouth", "lat": 50.4167, "lon": -4.1135},
    {"name": "Southampton General Hospital", "city": "Southampton", "lat": 50.9333, "lon": -1.4342},
    {"name": "Queen's Medical Centre (QMC)", "city": "Nottingham", "lat": 52.9436, "lon": -1.1856},
    {"name": "University Hospital Coventry (UHCW)", "city": "Coventry", "lat": 52.4214, "lon": -1.4431},
    {"name": "James Cook University Hospital", "city": "Middlesbrough", "lat": 54.5519, "lon": -1.2138},
    {"name": "Hull Royal Infirmary", "city": "Hull", "lat": 53.7443, "lon": -0.3583},
    {"name": "Royal Preston Hospital", "city": "Preston", "lat": 53.7908, "lon": -2.7052},
    {"name": "Aintree University Hospital", "city": "Liverpool", "lat": 53.4670, "lon": -2.9370},
    {"name": "Royal Stoke University Hospital", "city": "Stoke-on-Trent", "lat": 53.0040, "lon": -2.2149},
    {"name": "Royal Sussex County Hospital", "city": "Brighton", "lat": 50.8195, "lon": -0.1180},
    {"name": "Queen's Hospital", "city": "Romford", "lat": 51.5686, "lon": 0.1790},
]


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Calculate great-circle distance between two lat/lon coordinates in kilometers."""
    r = 6371.0
    p1 = math.radians(lat1)
    p2 = math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2.0) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2.0) ** 2
    return r * 2.0 * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))


def find_nearest_mtc(lat: float, lon: float) -> dict[str, Any]:
    """Return nearest UK Major Trauma Centre with distance and estimated road/HEMS ETAs."""
    best = None
    best_dist = float("inf")
    for mtc in UK_MTCS:
        d = haversine_km(lat, lon, mtc["lat"], mtc["lon"])
        if d < best_dist:
            best_dist = d
            best = mtc
    assert best is not None
    # Road distance factor ~1.3x straight line, average blue-light speed ~65 km/h
    road_km = best_dist * 1.3
    road_eta_min = max(4, round((road_km / 65.0) * 60.0))
    # HEMS cruise ~220 km/h + 6 min dispatch/landing overhead
    hems_eta_min = max(6, round((best_dist / 220.0) * 60.0) + 6)
    bypass = road_eta_min > 35
    return {
        "name": best["name"],
        "city": best["city"],
        "lat": best["lat"],
        "lon": best["lon"],
        "distance_km": round(best_dist, 1),
        "road_eta_min": road_eta_min,
        "hems_eta_min": hems_eta_min,
        "bypass_recommended": bypass,
        "recommendation": (
            "BYPASS LOCAL A&E — HEMS AIRLIFT RECOMMENDED"
            if bypass
            else "DIRECT LAND AMBULANCE TRANSFER TO MTC"
        ),
    }


def normalize_code(val: Any, valid: set[str], default: str = "-1") -> str:
    """Normalize a numeric or string code into a clean string category."""
    if val is None:
        return default
    if isinstance(val, float) and math.isnan(val):
        return default
    s = str(val).strip()
    if s.endswith(".0"):
        s = s[:-2]
    return s if s in valid else default
