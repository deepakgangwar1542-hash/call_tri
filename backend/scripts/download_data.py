"""Automated UK DfT STATS19 Open Data downloader (Open Government Licence v3.0)."""

from __future__ import annotations

import argparse
from pathlib import Path
import sys
import requests

RAW_DIR = Path(__file__).resolve().parent.parent / "data" / "raw"

URLS_FULL = {
    "collision": "https://data.dft.gov.uk/road-accidents-safety-data/dft-road-casualty-statistics-collision-last-5-years.csv",
    "vehicle": "https://data.dft.gov.uk/road-accidents-safety-data/dft-road-casualty-statistics-vehicle-last-5-years.csv",
    "casualty": "https://data.dft.gov.uk/road-accidents-safety-data/dft-road-casualty-statistics-casualty-last-5-years.csv",
}

URLS_FAST = {
    "collision": "https://data.dft.gov.uk/road-accidents-safety-data/dft-road-casualty-statistics-collision-2023.csv",
}


def download_file(url: str, dest: Path, force: bool = False) -> None:
    """Stream-download a file with progress output, skipping existing non-empty files unless --force."""
    if dest.exists() and dest.stat().st_size > 0 and not force:
        mb = dest.stat().st_size / (1024 * 1024)
        print(f"[skip] {dest.name} already exists ({mb:.1f} MB)")
        return

    dest.parent.mkdir(parents=True, exist_ok=True)
    print(f"[download] {url} -> {dest.name}")
    with requests.get(url, stream=True, timeout=60) as resp:
        resp.raise_for_status()
        total = int(resp.headers.get("content-length", 0))
        downloaded = 0
        tmp = dest.with_suffix(".part")
        with open(tmp, "wb") as f:
            for chunk in resp.iter_content(chunk_size=1024 * 256):
                if not chunk:
                    continue
                f.write(chunk)
                downloaded += len(chunk)
                if total > 0:
                    pct = (downloaded / total) * 100
                    print(f"\r  {downloaded / (1024*1024):.1f} / {total / (1024*1024):.1f} MB ({pct:.1f}%)", end="", flush=True)
                else:
                    print(f"\r  {downloaded / (1024*1024):.1f} MB", end="", flush=True)
        print()
        tmp.replace(dest)


def main() -> int:
    parser = argparse.ArgumentParser(description="Download UK DfT STATS19 open datasets")
    parser.add_argument("--fast", action="store_true", help="Download 2023 collision CSV only (~22 MB)")
    parser.add_argument("--force", action="store_true", help="Re-download even if files already exist")
    args = parser.parse_args()

    targets = URLS_FAST if args.fast else URLS_FULL
    for name, url in targets.items():
        filename = url.rsplit("/", 1)[-1]
        download_file(url, RAW_DIR / filename, force=args.force)

    print("[done] STATS19 data ready in", RAW_DIR)
    return 0


if __name__ == "__main__":
    sys.exit(main())
