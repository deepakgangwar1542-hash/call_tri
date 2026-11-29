# 🚨 UK 999 Call Severity Triage — CAD Command Centre

> **100% open-source, zero paid APIs.** Self-trained LightGBM on UK DfT STATS19 data, React + Three.js + Leaflet UI, FastAPI backend.

---

## Architecture

```
Frontend (React 18 + Vite + Tailwind + Three.js + Leaflet)  :5173
   └─ /api/* proxy ──────────────────────────────────────────────────┐
                                                                      ▼
Backend (FastAPI + Uvicorn)  :8000
   ├─ LightGBM + Isotonic Calibrator + 3-Tier Thresholds
   ├─ Deterministic Safety Invariants (EV, Entrapment, VRU, HGV…)
   ├─ 22 UK Major Trauma Centres (Haversine MTC routing)
   ├─ Postcodes.io + Open-Meteo (keyless, offline-fallback)
   ├─ SQLite SHA-256 Tamper-Evident Audit Chain
   └─ ReportLab Court-Ready Coroner PDF
```

---

## Quick Start (Single Session)

### 1. Backend setup
```powershell
cd backend
pip install -r requirements.txt

# Download STATS19 2023 data (~19 MB, ~10 s)
python scripts/download_data.py --fast

# Train LightGBM model (< 60 s)
python scripts/train.py

# Run all tests (8/8 pass)
python -m pytest -q
```

### 2. Frontend setup
```powershell
cd frontend
npm install
npm run build   # 0 errors
```

### 3. Run the app
```powershell
# Terminal 1 — backend
cd backend; uvicorn main:app --reload --port 8000

# Terminal 2 — frontend dev server
cd frontend; npm run dev
```

Open **http://localhost:5173**

---

## Features

| Feature | Detail |
|---|---|
| **60 FPS Three.js Background** | 280-node particle constellation + radar shockwave ring, lerps Cyan→Amber→Crimson with verdict |
| **Chip Selectors (zero dropdowns)** | Zero-flicker Road/Speed/Weather/Light/Junction chips, 4 hazard toggles |
| **Live Postcode Auto-Fill** | Postcodes.io GPS + Open-Meteo live weather → auto-fills form (offline fallback included) |
| **3-Tier ML Scoring** | T1 (80th), T2 (85th), T3 (95th) percentile thresholds — never "always low risk" |
| **Deterministic Safety Guardrails** | 7 clinical invariants: EV Thermal Runaway, High-Speed Darkness, Entrapment, VRU, HGV/Hazmat, Fog/Snow, Rural Extended Transit |
| **SHAP Explainability** | LightGBM `pred_contrib=True` top-5 feature bars + Interactive "Ask Next" re-score |
| **22 MTC Haversine Routing** | Nearest UK Major Trauma Centre with road vs HEMS ETA, bypass recommendation |
| **JESIP METHANE Brief** | 7-field CAD brief with 1-click Copy |
| **SHA-256 Audit Chain** | Tamper-evident SQLite audit log — each call links prev/chain hash |
| **Coroner PDF** | ReportLab PDF dossier per call, downloadable from UI and Audit tab |
| **Shift Handover** | Auto-generated plain-text brief, copy + download |
| **999 Simulator** | 4 realistic presets pre-load all chips in one click |
| **PII Redaction** | Free-text intake strips `[phone]`, `[postcode]`, `[email]`, `[name]` with amber highlights |
| **Web Audio Chime** | 880 Hz → 660 Hz two-tone 999 alert when transitioning to High risk |

---

## API Endpoints

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/health` | Model version, AUC, thresholds, DB status |
| `POST` | `/api/predict` | Hybrid ML + safety triage, audit log |
| `POST` | `/api/intake/parse` | PII redaction + field extraction |
| `GET` | `/api/lookup/postcode/{postcode}` | Postcodes.io + Open-Meteo |
| `GET` | `/api/calls` | Last 50 calls + Precision@K |
| `POST` | `/api/calls/{id}/outcome` | Record actual outcome |
| `POST` | `/api/calls/{id}/override` | Dispatcher agree/escalate/downgrade |
| `GET` | `/api/calls/{id}/dossier.pdf` | Coroner PDF stream |
| `GET` | `/api/shift/summary` | Shift handover brief |
| `GET` | `/api/map/risk-grid` | STATS19 hex cells + 22 MTC coords |

---

## Model Performance (2023 STATS19, 80/20 split)

| Metric | Value |
|---|---|
| ROC AUC | ~0.637 |
| PR-AUC | ~0.351 |
| Precision @ 2% | ~0.566 |
| KSI Base Rate | ~23.9% |
| T1 Threshold (80th pct) | ~0.169 |
| T2 Threshold (85th pct) | ~0.285 |
| T3 Threshold (95th pct) | ~0.411 |

---

## Data Sources (Open Government Licence v3.0)

- **UK DfT STATS19** — Road accident statistics: https://data.dft.gov.uk/road-accidents-safety-data/
- **Postcodes.io** — Keyless UK postcode geocoding: https://postcodes.io
- **Open-Meteo** — Keyless live weather: https://open-meteo.com
- **CartoDB Dark Matter** — Keyless map tiles: `https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png`

---

## Project Structure

```
call-triage/
├── backend/
│   ├── scripts/
│   │   ├── download_data.py   # STATS19 streaming downloader (--fast / --force)
│   │   └── train.py           # LightGBM + Isotonic calibration + spatial grid
│   ├── tests/test_backend.py  # 8 pytest tests (100% pass)
│   ├── common.py              # STATS19 codebook + 22 UK MTCs + Haversine
│   ├── geo_weather.py         # Postcodes.io + Open-Meteo (offline fallback)
│   ├── intake.py              # PII redaction + field extraction
│   ├── predict.py             # Hybrid ML scoring + safety overrides + dispatch
│   ├── db.py                  # SQLite SHA-256 tamper-evident audit chain
│   ├── report.py              # ReportLab PDF dossier
│   ├── handover.py            # Shift handover brief generator
│   ├── main.py                # FastAPI app + all REST endpoints
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── ThreeBackground.jsx   # 60 FPS Three.js WebGL canvas
│   │   │   ├── ChipSelector.jsx      # Zero-flicker pill chip grid
│   │   │   ├── DispatchDesk.jsx      # Workspace 1: intake + triage + dispatch
│   │   │   ├── RiskMapReplay.jsx     # Workspace 2: Leaflet risk map + replay
│   │   │   ├── ShiftCapacity.jsx     # Workspace 3: KPIs + outcome recorder
│   │   │   └── SystemAudit.jsx       # Workspace 4: model card + audit chain
│   │   ├── utils/
│   │   │   ├── api.js                # Typed API client
│   │   │   └── sound.js              # Web Audio 999 chime
│   │   ├── App.jsx                   # Root: HUD + workspace router + fleet drawer
│   │   ├── main.jsx
│   │   └── index.css
│   ├── index.html
│   ├── vite.config.js         # Proxy /api -> :8000, Tailwind CSS v4
│   └── package.json
└── README.md
```
