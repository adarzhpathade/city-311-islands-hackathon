# City 311 Islands (PS-06)

**Synapse AI Hackathon · Problem PS-06: City 311 Dashboard** ([PS.md](PS.md))  
**Team:** Adarsh (Dev A — design system, 3D islands, UI, `analyze()`) · Khushi (Dev B — CSV robustness, data-quality checks, tests, independent verification)

---

## What It Does

Every morning, a New York City 311 operations analyst opens a CSV export of non-emergency service requests and has to answer one question:

> **"Which department's backlog of unfixed complaints should the analyst escalate first, and why?"**

**City 311 Islands** runs 100% inside the browser (no backend, no upload server) and pairs a painted 3D borough-island view with auditable numbers:

- **Borough Islands (`kit.html` showcase):** Each NYC borough is a 3D island and each department is a themed plot that reflects its backlog health, with hover tooltips, click-to-trace request proof, and look-first highlights.
- **Robust CSV loading & Data Check (`csv.js`, `counts.js`, `src/data/load.ts`, `src/trust.ts`):** Handles messy exports (40+ columns, reordered headers, aliases like `Complaint Type`, US 12-hour and ISO `T`/ms/offset timestamps, UTF-8 BOM, CRLF, quoted commas) and flags problem rows with their IDs instead of crashing or silently skewing numbers.
- **Fair comparisons (`src/data/compareCharts.ts`):** Zero-based chart helpers comparing boroughs by raw total, per 100,000 residents (2020 Census), and per 100,000 excluding NYPD, plus agencies by open count vs. open share.
- **No hard-coded numbers:** Every metric, issue list, and limit is computed from whatever CSV file is loaded.

---

## How to Run

Requires **Node.js 20+**.

```sh
npm install
npm run dev
```

- Open **`http://localhost:5173/kit.html`** for the 3D borough island showcase.
- Open **`http://localhost:5173/index.html`** for the fixed starter dashboard table/charts.

### Checks & Tests

```sh
npm test            # Vitest suite (csv, counts, charts, trust, fixtures, compare helpers)
npm run typecheck   # TypeScript check (tsc --noEmit)
npm run build       # Production static bundle in dist/
npm run progress    # Recomputes the progress table in ROADMAP.md
```

Optional independent Python verification (uses Python 3 standard library only):

```sh
python tests/verify_expected.py
```

---

## Cleaning & Data-Quality Choices

Before trusting any dashboard view, we fixed 9 starter bugs (one failing test + PR per fix) and documented every rule in [docs/DECISIONS.md](docs/DECISIONS.md) and [docs/data-notes.md](docs/data-notes.md):

| Rule | Choice | Why |
|---|---|---|
| **Created-date format** | Parse `MM/DD/YYYY` as month/day (plus ISO, `T`/ms, offsets) | Starter swapped month/day (`08/12` became Dec 8; `08/21` and `08/30` vanished). |
| **"Open" definition (D-10)** | **No closed date** (`Closed Date` empty) | Dates record events while status labels can lag; 39 rows in the sample disagree and are flagged. |
| **"As of" date (D-11)** | Latest `Closed Date` in the loaded file (`2026-12-04` for the sample) | Exports have no export-date header; shown explicitly on screen as an assumption. |
| **Close times (D-12)** | Only count when `closed > created` | Open rows (`null`, never `0 h`), 11 closed-before-created rows, and 48 same-second rows are excluded from close-time stats and flagged in Data Check. |
| **Typical close time (D-13)** | **Median per agency**, never one global mean | Agencies differ by 200×+ (sample medians: NYPD ~1.3 h, HPD ~266.0 h, DCWP ~742.2 h). |
| **Missing boroughs (D-15)** | Normalized to `"No borough given"` | Kept in totals and Data Check (4 rows in sample), excluded from borough charts and per-100k rates. |
| **Malformed CSV rows (D-18)** | Skip row and report `{ line, reason }` | One broken row never blocks the rest of the file; 100k-row CSVs parse in < 1 second. |
| **Chart scales** | Strict zero-based axes (`min = 0`) and all days shown | Starter cropped the borough axis near the smallest bar and sliced the day chart to 20 days. |

---

## Decision & Comparison Rules

- **No black-box ML/AI in decision logic (D-07):** Rankings and health scores use transparent, deterministic rules that can be inspected line by line and traced back to exact request IDs.
- **Three borough views (D-16):**
  1. Raw count (Brooklyn leads in the sample: `2,485`)
  2. Per 100,000 residents using verified 2020 Census counts (Bronx leads: `112.1`)
  3. Per 100,000 residents excluding NYPD (Manhattan leads: `45.0`; Bronx drops to `40.5`)
- **Count vs. share trade-off (D-20):** In the bundled sample, **Parks (DPR)** has the largest open backlog by count (`94` of `278`, `34%`), while **Taxi & Limousine (TLC)** has the largest open share (`50` of `65`, `77%`). A minimum request threshold (`MIN_TOTAL_FOR_SHARE = 30`) prevents tiny agencies (e.g. 1 of 1) from winning on share alone.
- **Wording discipline (D-22):** Describe what the data records (`"94 Parks requests with no closed date as of 4 Dec 2026"`), never motives (`"ignored"`, `"hazards"`), and never claim trends.

---

## Limits of the Bundled Extract

1. **Partial days only:** `data/requests.csv` contains the first 2,000 requests of each of 4 days in August 2026 (`4`, `12`, `21`, `30 Aug` — roughly `00:00` to `08:45`, with `30 Aug` ending at `04:33`).
2. **Overnight skew:** Because the slice is overnight, **57%** (`4,550` of `8,000`) of rows are NYPD noise and parking complaints.
3. **Borough granularity only:** Street addresses and coordinates are omitted, so analysis stops at borough level.
4. **Correlation, not cause:** The export shows *that* an open backlog exists, not *why* closed dates are missing.

---

## Key Docs & Files

- [ROADMAP.md](ROADMAP.md) — 70-task plan, owners, dependencies, and live progress
- [src/contract.ts](src/contract.ts) — shared `Summary` and `Request` TypeScript contract + verified 2020 Census populations
- [docs/PROJECT-OVERVIEW.md](docs/PROJECT-OVERVIEW.md) — product overview and architecture
- [docs/data-notes.md](docs/data-notes.md) — verified sample facts, starter bug list, and 100k-row benchmarks
- [docs/DECISIONS.md](docs/DECISIONS.md) — design and data rules (`D-01`–`D-23`)
- [docs/demo-script.md](docs/demo-script.md) — 5-minute demo script mapped to [PS.md](PS.md)

---

## Credits

- **Data:** NYC Open Data, *311 Service Requests from 2020 to Present* (`erm2-nwe9`); see [DATA_SOURCE.md](DATA_SOURCE.md) for terms of use and modification notice.
- **Population figures:** U.S. Census Bureau, 2020 Decennial Census (PL 94-171) via NYC Department of City Planning (`8,804,190` citywide).
- **Starter kit:** AiNexus Club, Synapse_6 (`PS-06`).
- **Libraries:** React, Three.js, React Three Fiber, `@react-three/drei`, GSAP, Vite, Vitest, TypeScript.
- **AI assistance:** AI coding assistants were used during development for planning, refactoring, test generation, and documentation; all data calculations, tests, and domain rules were verified directly against the datasets and independent Python checks.
