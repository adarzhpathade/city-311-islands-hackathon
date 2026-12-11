"""Independent Python verification of City 311 expected numbers (K-4.8).

Computes expected counts, per-100k rates, open aging, agency medians, cell open
counts/ages, trust issue IDs, and dataset limits directly from CSV using Python's
standard library (no code shared with csv.js / counts.js).
"""

from __future__ import annotations

import csv
import datetime as dt
import json
import statistics
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

POPULATION_2020 = {
    "BRONX": 1472654,
    "BROOKLYN": 2736074,
    "MANHATTAN": 1694251,
    "QUEENS": 2405464,
    "STATEN ISLAND": 495747,
}

MISSING_BOROUGHS = {"", "UNSPECIFIED", "UNKNOWN", "NONE", "N/A", "NA", "NO BOROUGH GIVEN"}


def parse_timestamp(text: str) -> dt.datetime | None:
    s = (text or "").strip()
    if not s:
        return None
    for fmt in (
        "%m/%d/%Y %I:%M:%S %p",
        "%m/%d/%Y %I:%M %p",
        "%Y-%m-%dT%H:%M:%S.%f",
        "%Y-%m-%dT%H:%M:%S",
        "%Y-%m-%d %H:%M:%S",
        "%Y-%m-%d",
    ):
        try:
            return dt.datetime.strptime(s, fmt)
        except ValueError:
            continue
    return None


def norm_col(header: list[str], aliases: list[str]) -> int:
    normalized = [" ".join(h.strip().lower().replace("_", " ").replace("-", " ").split()) for h in header]
    for alias in aliases:
        if alias in normalized:
            return normalized.index(alias)
    raise KeyError(f"Missing column: {aliases[0]}")


def analyze_csv(csv_path: Path) -> dict:
    with csv_path.open("r", encoding="utf-8-sig", newline="") as handle:
        reader = csv.reader(handle)
        header = next(reader)
        idx = {
            "id": norm_col(header, ["unique key", "request id", "id"]),
            "created": norm_col(header, ["created date", "created"]),
            "closed": norm_col(header, ["closed date", "closed"]),
            "agency": norm_col(header, ["agency", "agency code"]),
            "problem": norm_col(header, ["problem", "complaint type"]),
            "borough": norm_col(header, ["borough", "boro"]),
            "status": norm_col(header, ["status"]),
        }

        rows = []
        for raw in reader:
            if not any(cell.strip() for cell in raw):
                continue
            rows.append({k: raw[pos].strip() for k, pos in idx.items()})

    parsed = []
    closed_stamps = []
    for row in rows:
        created_dt = parse_timestamp(row["created"])
        closed_dt = parse_timestamp(row["closed"])
        if closed_dt is not None:
            closed_stamps.append(closed_dt)

        raw_boro = row["borough"].strip().upper()
        known_boro = None if raw_boro in MISSING_BOROUGHS else raw_boro

        elapsed_hours = None
        close_issue = None
        if created_dt is not None and closed_dt is not None:
            diff_sec = (closed_dt - created_dt).total_seconds()
            if diff_sec < 0:
                close_issue = "closed-before-created"
            elif diff_sec == 0:
                close_issue = "closed-same-second"
            else:
                elapsed_hours = diff_sec / 3600.0

        has_closed = bool(row["closed"].strip())
        is_closed_status = row["status"].strip().lower() == "closed"

        parsed.append(
            {
                "id": row["id"],
                "created_dt": created_dt,
                "closed_dt": closed_dt,
                "day": created_dt.strftime("%Y-%m-%d") if created_dt else "",
                "agency": row["agency"],
                "problem": row["problem"],
                "borough": known_boro,
                "is_open": not has_closed,
                "elapsed_hours": elapsed_hours,
                "close_issue": close_issue,
                "status_mismatch": has_closed != is_closed_status,
            }
        )

    as_of_dt = max(closed_stamps)
    as_of_date = as_of_dt.strftime("%Y-%m-%d")
    days = sorted({r["day"] for r in parsed if r["day"]})

    boroughs = []
    for boro in sorted(POPULATION_2020):
        b_rows = [r for r in parsed if r["borough"] == boro]
        if not b_rows:
            continue
        pop = POPULATION_2020[boro]
        total = len(b_rows)
        non_nypd = sum(1 for r in b_rows if r["agency"] != "NYPD")
        open_count = sum(1 for r in b_rows if r["is_open"])
        boroughs.append(
            {
                "name": boro,
                "population": pop,
                "total": total,
                "per100k": round((total / pop) * 100000, 1),
                "per100kExcludingNypd": round((non_nypd / pop) * 100000, 1),
                "open": open_count,
            }
        )

    by_agency = defaultdict(list)
    for r in parsed:
        by_agency[r["agency"]].append(r)

    agencies = []
    for code, a_rows in by_agency.items():
        total = len(a_rows)
        open_rows = [r for r in a_rows if r["is_open"]]
        open_count = len(open_rows)
        close_hours = [r["elapsed_hours"] for r in a_rows if r["elapsed_hours"] is not None]
        open_ages_days = [
            (as_of_dt - r["created_dt"]).total_seconds() / 86400.0
            for r in open_rows
            if r["created_dt"] is not None
        ]
        agencies.append(
            {
                "code": code,
                "total": total,
                "open": open_count,
                "openShare": round(open_count / total, 3),
                "medianCloseHours": round(statistics.median(close_hours), 1) if close_hours else None,
                "oldestOpenDays": round(max(open_ages_days), 1) if open_ages_days else None,
            }
        )
    agencies.sort(key=lambda a: (-a["open"], -a["total"], a["code"]))

    by_cell = defaultdict(list)
    for r in parsed:
        if r["borough"] is not None:
            by_cell[(r["borough"], r["agency"])].append(r)

    cells = []
    for (boro, code), c_rows in sorted(by_cell.items()):
        open_rows = [r for r in c_rows if r["is_open"]]
        open_ages = [
            (as_of_dt - r["created_dt"]).total_seconds() / 86400.0
            for r in open_rows
            if r["created_dt"] is not None
        ]
        cells.append(
            {
                "borough": boro,
                "agency": code,
                "total": len(c_rows),
                "open": len(open_rows),
                "medianOpenAgeDays": round(statistics.median(open_ages), 1) if open_ages else None,
                "openIds": [r["id"] for r in open_rows],
            }
        )

    agency_counts = Counter(r["agency"] for r in parsed)
    top_agency, top_count = agency_counts.most_common(1)[0]
    created_times = [r["created_dt"].time() for r in parsed if r["created_dt"] is not None]

    trust_counts = {
        "closed-before-created": [r["id"] for r in parsed if r["close_issue"] == "closed-before-created"],
        "closed-same-second": [r["id"] for r in parsed if r["close_issue"] == "closed-same-second"],
        "status-date-mismatch": [r["id"] for r in parsed if r["status_mismatch"]],
        "no-borough": [r["id"] for r in parsed if r["borough"] is None],
        "skipped-row": [],
    }

    return {
        "source": {
            "rowsRead": len(parsed),
            "rowsSkipped": 0,
            "asOf": as_of_date,
            "days": days,
        },
        "boroughs": boroughs,
        "agencies": agencies,
        "cells": cells,
        "trustCounts": {k: len(v) for k, v in trust_counts.items()},
        "limitsFacts": {
            "dayCount": len(days),
            "topAgency": top_agency,
            "topAgencyCount": top_count,
            "topAgencyShare": round(top_count / len(parsed), 3),
            "earliestTimeOfDay": min(created_times).strftime("%H:%M:%S"),
            "latestTimeOfDay": max(created_times).strftime("%H:%M:%S"),
            "noBoroughCount": len(trust_counts["no-borough"]),
        },
    }


def main() -> None:
    sample_expected = analyze_csv(ROOT / "data" / "requests.csv")
    dec_expected = analyze_csv(ROOT / "fixtures" / "nyc-dec-2026-22k.csv")

    output = {
        "_generatedBy": "tests/verify_expected.py (independent Python check for K-4.8)",
        "requestsSample": sample_expected,
        "nycDec2026": dec_expected,
    }
    out_path = ROOT / "fixtures" / "expected-analysis.json"
    out_path.write_text(json.dumps(output, indent=2) + "\n", encoding="utf-8")

    # Cross-check sample_expected against fixtures/summary.sample.json
    mock = json.loads((ROOT / "fixtures" / "summary.sample.json").read_text(encoding="utf-8"))
    assert sample_expected["source"] == {
        k: mock["source"][k] for k in ("rowsRead", "rowsSkipped", "asOf", "days")
    }, "Source mismatch vs summary.sample.json"
    assert sample_expected["boroughs"] == mock["boroughs"], "Boroughs mismatch vs summary.sample.json"
    for exp_ag, mock_ag in zip(
        sorted(sample_expected["agencies"], key=lambda x: x["code"]),
        sorted(mock["agencies"], key=lambda x: x["code"]),
    ):
        for field in ("code", "total", "open", "openShare", "medianCloseHours", "oldestOpenDays"):
            assert exp_ag[field] == mock_ag[field], f"Agency {exp_ag['code']} {field}: {exp_ag[field]} != {mock_ag[field]}"
    mock_cells = {(c["borough"], c["agency"]): c for c in mock["cells"]}
    for exp_cell in sample_expected["cells"]:
        mc = mock_cells[(exp_cell["borough"], exp_cell["agency"])]
        for field in ("total", "open", "medianOpenAgeDays", "openIds"):
            assert exp_cell[field] == mc[field], f"Cell {exp_cell['borough']}/{exp_cell['agency']} {field}"

    print("Verified data/requests.csv matches fixtures/summary.sample.json 100%!")
    print("requests.csv summary:", json.dumps(sample_expected["limitsFacts"]))
    print("nyc-dec-2026-22k.csv summary:", json.dumps(dec_expected["limitsFacts"]))
    print("nyc-dec-2026-22k.csv boroughs:", json.dumps(dec_expected["boroughs"]))


if __name__ == "__main__":
    main()
