"""Train LightGBM + Isotonic calibrator + 3-tier thresholds + spatial risk grid from STATS19."""

from __future__ import annotations

import hashlib
import json
from pathlib import Path
import sys
import joblib
import numpy as np
import pandas as pd
from lightgbm import LGBMClassifier
from sklearn.isotonic import IsotonicRegression
from sklearn.metrics import average_precision_score, brier_score_loss, roc_auc_score
from sklearn.model_selection import train_test_split

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

from common import (
    ALL_FEATURES,
    CATEGORICAL_FEATURES,
    FEATURE_CATEGORIES,
    JUNCTION_DETAIL_MAP,
    LIGHT_CONDITION_MAP,
    OPTIONAL_CONTEXT_FEATURES,
    ROAD_TYPE_MAP,
    WEATHER_MAP,
    normalize_code,
)

RAW_DIR = BACKEND_DIR / "data" / "raw"
PROCESSED_DIR = BACKEND_DIR / "data" / "processed"
MODELS_DIR = BACKEND_DIR / "models"


def find_collision_csv() -> Path:
    candidates = sorted(RAW_DIR.glob("*collision*.csv"))
    if not candidates:
        raise FileNotFoundError(f"No collision CSV found in {RAW_DIR}. Run scripts/download_data.py first.")
    # Prefer 5-year file if present, else 2023 fast file
    for c in candidates:
        if "last-5-years" in c.name:
            return c
    return candidates[0]


def parse_hour(time_series: pd.Series) -> pd.Series:
    s = time_series.astype(str).str.slice(0, 2)
    h = pd.to_numeric(s, errors="coerce").fillna(12).astype(int)
    return h.clip(0, 23)


def parse_month(date_series: pd.Series) -> pd.Series:
    # STATS19 dates are dd/mm/yyyy
    dt = pd.to_datetime(date_series, format="%d/%m/%Y", errors="coerce")
    m = dt.dt.month.fillna(-1).astype(int).astype(str)
    return m.where(m.isin(FEATURE_CATEGORIES["month"]), "-1")


def map_int_code(series: pd.Series, mapping: dict[int, str]) -> pd.Series:
    num = pd.to_numeric(series, errors="coerce").fillna(-1).astype(int)
    return num.map(lambda x: mapping.get(x, "Unknown"))


def prepare_features(df: pd.DataFrame) -> pd.DataFrame:
    out = pd.DataFrame(index=df.index)

    out["hour"] = parse_hour(df["time"]) if "time" in df.columns else 12
    out["road_type"] = map_int_code(df.get("road_type", pd.Series(-1, index=df.index)), ROAD_TYPE_MAP)

    spd = pd.to_numeric(df.get("speed_limit", pd.Series(-1, index=df.index)), errors="coerce").fillna(-1).astype(int).astype(str)
    out["speed_limit"] = spd.where(spd.isin(FEATURE_CATEGORIES["speed_limit"]), "-1")

    weather_col = "weather_conditions" if "weather_conditions" in df.columns else "weather"
    out["weather"] = map_int_code(df.get(weather_col, pd.Series(-1, index=df.index)), WEATHER_MAP)

    light_col = "light_conditions" if "light_conditions" in df.columns else "light_condition"
    out["light_condition"] = map_int_code(df.get(light_col, pd.Series(-1, index=df.index)), LIGHT_CONDITION_MAP)

    out["junction_detail"] = map_int_code(df.get("junction_detail", pd.Series(-1, index=df.index)), JUNCTION_DETAIL_MAP)

    dow = df.get("day_of_week", pd.Series(-1, index=df.index)).apply(
        lambda v: normalize_code(v, set(FEATURE_CATEGORIES["day_of_week"]))
    )
    out["day_of_week"] = dow
    out["month"] = parse_month(df["date"]) if "date" in df.columns else "-1"

    for col in OPTIONAL_CONTEXT_FEATURES:
        valid = set(FEATURE_CATEGORIES[col])
        if col in df.columns:
            out[col] = df[col].apply(lambda v: normalize_code(v, valid))
        else:
            out[col] = "-1"

    for col in CATEGORICAL_FEATURES:
        out[col] = pd.Categorical(out[col], categories=FEATURE_CATEGORIES[col])

    return out[ALL_FEATURES]


def build_spatial_grid(df: pd.DataFrame, target: pd.Series) -> list[dict]:
    lat_col = "latitude" if "latitude" in df.columns else "Latitude"
    lon_col = "longitude" if "longitude" in df.columns else "Longitude"
    if lat_col not in df.columns or lon_col not in df.columns:
        return []

    sub = pd.DataFrame({
        "lat": pd.to_numeric(df[lat_col], errors="coerce"),
        "lon": pd.to_numeric(df[lon_col], errors="coerce"),
        "ksi": target.values,
    }).dropna()

    # Snap to 0.05-degree grid centers
    sub["cell_lat"] = (np.floor(sub["lat"] / 0.05) * 0.05 + 0.025).round(4)
    sub["cell_lon"] = (np.floor(sub["lon"] / 0.05) * 0.05 + 0.025).round(4)

    grouped = (
        sub.groupby(["cell_lat", "cell_lon"], as_index=False)
        .agg(count=("ksi", "size"), ksi_sum=("ksi", "sum"))
    )
    grouped = grouped[grouped["count"] >= 15].copy()
    grouped["ksi_rate"] = (grouped["ksi_sum"] / grouped["count"]).round(4)

    cells = [
        {
            "lat": float(row.cell_lat),
            "lon": float(row.cell_lon),
            "count": int(row.count),
            "ksi_rate": float(row.ksi_rate),
        }
        for row in grouped.itertuples(index=False)
    ]
    return cells


def mask_context(X: pd.DataFrame, keep_count: int, seed: int = 42) -> pd.DataFrame:
    masked = X.copy()
    if keep_count <= 0:
        for col in OPTIONAL_CONTEXT_FEATURES:
            masked[col] = pd.Categorical(["-1"] * len(masked), categories=FEATURE_CATEGORIES[col])
        return masked

    rng = np.random.default_rng(seed)
    n = len(masked)
    cols = OPTIONAL_CONTEXT_FEATURES
    # Randomly choose which `keep_count` optional columns to retain per row
    for i in range(len(cols)):
        pass
    keep_matrix = np.zeros((n, len(cols)), dtype=bool)
    for row_idx in range(n):
        chosen = rng.choice(len(cols), size=min(keep_count, len(cols)), replace=False)
        keep_matrix[row_idx, chosen] = True

    for j, col in enumerate(cols):
        vals = masked[col].astype(str).to_numpy()
        vals[~keep_matrix[:, j]] = "-1"
        masked[col] = pd.Categorical(vals, categories=FEATURE_CATEGORIES[col])
    return masked


def precision_at_k(y_true: np.ndarray, y_score: np.ndarray, frac: float = 0.02) -> float:
    k = max(1, int(len(y_true) * frac))
    idx = np.argsort(y_score)[::-1][:k]
    return float(np.mean(y_true[idx]))


def main() -> int:
    csv_path = find_collision_csv()
    print(f"[load] Reading {csv_path.name} ...")
    df = pd.read_csv(csv_path, low_memory=False)
    print(f"[load] Loaded {len(df):,} rows")

    sev_col = "collision_severity" if "collision_severity" in df.columns else "accident_severity"
    sev = pd.to_numeric(df[sev_col], errors="coerce")
    valid_mask = sev.isin([1, 2, 3])
    df = df.loc[valid_mask].reset_index(drop=True)
    y = sev.loc[valid_mask].isin([1, 2]).astype(int).reset_index(drop=True)

    X = prepare_features(df)

    # Temporal split if multiple years exist, otherwise 80/20 stratified
    year_col = "collision_year" if "collision_year" in df.columns else ("accident_year" if "accident_year" in df.columns else None)
    years = sorted(pd.to_numeric(df[year_col], errors="coerce").dropna().astype(int).unique().tolist()) if year_col else []

    if len(years) >= 2:
        latest_year = years[-1]
        val_mask = pd.to_numeric(df[year_col], errors="coerce").fillna(-1).astype(int) == latest_year
        train_mask = ~val_mask
        X_train, y_train = X.loc[train_mask].reset_index(drop=True), y.loc[train_mask].to_numpy()
        X_val, y_val = X.loc[val_mask].reset_index(drop=True), y.loc[val_mask].to_numpy()
        training_years = f"{years[0]}-{years[-2]} (val {latest_year})"
    else:
        X_train, X_val, y_train, y_val = train_test_split(
            X, y.to_numpy(), test_size=0.2, random_state=42, stratify=y.to_numpy()
        )
        X_train = X_train.reset_index(drop=True)
        X_val = X_val.reset_index(drop=True)
        training_years = str(years[0]) if years else "2023"

    print(f"[train] Train: {len(X_train):,} | Val: {len(X_val):,} | KSI base rate: {y_val.mean():.4f}")

    model = LGBMClassifier(
        n_estimators=500,
        learning_rate=0.03,
        num_leaves=31,
        min_child_samples=50,
        subsample=0.8,
        subsample_freq=1,
        colsample_bytree=0.8,
        reg_lambda=5.0,
        random_state=42,
        verbose=-1,
    )
    model.fit(X_train, y_train)

    raw_val = model.predict_proba(X_val)[:, 1]
    calibrator = IsotonicRegression(out_of_bounds="clip")
    calibrator.fit(raw_val, y_val)
    cal_val = calibrator.predict(raw_val)

    auc = float(roc_auc_score(y_val, cal_val))
    pr_auc = float(average_precision_score(y_val, cal_val))
    p_at_2 = precision_at_k(y_val, cal_val, 0.02)
    brier_raw = float(brier_score_loss(y_val, raw_val))
    brier_cal = float(brier_score_loss(y_val, cal_val))
    speed_vals = pd.to_numeric(X_val["speed_limit"], errors="coerce").fillna(30).to_numpy()
    baseline_auc = float(roc_auc_score(y_val, speed_vals))

    # 3-Tier Thresholds
    X_val_t1 = mask_context(X_val, keep_count=0)
    t1_scores = calibrator.predict(model.predict_proba(X_val_t1)[:, 1])
    threshold_t1 = float(np.percentile(t1_scores, 80))

    X_val_t2 = mask_context(X_val, keep_count=2)
    t2_scores = calibrator.predict(model.predict_proba(X_val_t2)[:, 1])
    threshold_t2 = float(np.percentile(t2_scores, 85))

    threshold_t3 = float(np.percentile(cal_val, 95))

    print(
        f"[metrics] AUC={auc:.4f} (speed baseline={baseline_auc:.4f}) | "
        f"PR-AUC={pr_auc:.4f} | P@2%={p_at_2:.4f} | Brier raw={brier_raw:.4f} -> cal={brier_cal:.4f}"
    )
    print(f"[thresholds] T1(80th)={threshold_t1:.4f} | T2(85th)={threshold_t2:.4f} | T3(95th)={threshold_t3:.4f}")

    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)

    model_path = MODELS_DIR / "model.joblib"
    cal_path = MODELS_DIR / "calibrator.joblib"
    meta_path = MODELS_DIR / "model_meta.json"
    grid_path = PROCESSED_DIR / "hex_risk.json"

    joblib.dump(model, model_path)
    joblib.dump(calibrator, cal_path)

    model_sha256 = hashlib.sha256(model_path.read_bytes()).hexdigest()
    meta = {
        "version": "1.0.0-stats19-lgbm",
        "training_years": training_years,
        "train_rows": int(len(X_train)),
        "val_rows": int(len(X_val)),
        "auc": round(auc, 4),
        "baseline_auc": round(baseline_auc, 4),
        "pr_auc": round(pr_auc, 4),
        "p_at_2pct": round(p_at_2, 4),
        "brier_raw": round(brier_raw, 4),
        "brier_calibrated": round(brier_cal, 4),
        "base_rate": round(float(y_val.mean()), 4),
        "threshold_t1": round(threshold_t1, 4),
        "threshold_t2": round(threshold_t2, 4),
        "threshold_t3": round(threshold_t3, 4),
        "sha256": model_sha256,
    }
    meta_path.write_text(json.dumps(meta, indent=2), encoding="utf-8")

    cells = build_spatial_grid(df, y)
    grid_path.write_text(json.dumps(cells), encoding="utf-8")
    print(f"[save] Saved model, calibrator, meta, and {len(cells):,} spatial risk cells.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
