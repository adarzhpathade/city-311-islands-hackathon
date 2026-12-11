# Data notes: facts, definitions, wording

Reference for both of us. The tasks live in [ROADMAP.md](../ROADMAP.md).

## The one decision our tool helps with
> "Which department's backlog of unfixed complaints should the analyst escalate first, and why?"

## Facts checked in the bundled `data/requests.csv`

- 8,000 requests: the first 2,000 of each of 4 days in Aug 2026 (4, 12, 21, 30 Aug).
- **Each day only covers its early hours**: 4, 12 and 21 Aug run 00:00 to about 08:45; 30 Aug runs 00:00 to 04:33.
  So the data is mostly overnight: NYPD has 4,550 of the 8,000 rows (noise, parking).
- 7 columns: Unique Key, Created Date, Closed Date, Agency, Problem, Borough, Status. 14 agencies, 118 problem types.
- Open: 257 rows have no closed date; 296 have a status other than "Closed". **39 rows disagree.**
- 11 rows close before they were created; 48 close in the same second they were created.
- 4 rows have no borough ("Unspecified").
- Parks (DPR): 94 of 278 have no closed date (34%); 63 of those are overgrown or damaged trees. Largest open backlog by **count**.
- Taxi & Limousine (TLC): 50 of 65 have no closed date (77%). Largest open backlog by **share**.
  → "Which first?" depends on count vs share. That's the trade-off we explain to judges.
- Per 100k residents: Bronx 112 > Brooklyn 91 > Queens 89 > Manhattan 86 > Staten Island 55.
  **Without NYPD, Manhattan leads (45) and the Bronx drops to 41.** "Bronx is highest" is driven by overnight police complaints,
  so use it as a *limits* example, not a headline.
- Median close time differs hugely by agency: NYPD ≈ 1 h, HPD ≈ 266 h, DCWP ≈ 742 h. One overall average means nothing.

## Starter bugs (found in the code)

| # | Bug | Where |
|---|---|---|
| 1 | Created date parsed day/month swapped: 08/12 becomes 8 Dec, and 08/21 and 08/30 become invalid and vanish from the day chart | `counts.js` → `prepare()` calls `timestamp(row.created, true)` |
| 2 | Open requests get `elapsed = 0` hours | `counts.js` → `prepare()` |
| 3 | Negative and zero close times are not flagged | `counts.js` → `prepare()` |
| 4 | "Unspecified" uppercased into a fake borough "UNSPECIFIED" | `counts.js` → `prepare()` |
| 5 | Borough bar chart axis starts near the smallest value, not 0 | `charts.js` → `boroughChart()` |
| 6 | Status vs closed date mismatch not detected | n/a (data) |
| 7 | One malformed row throws and blocks the whole file | `csv.js` → `readRequests()` |
| 8 | Day chart keeps only the last 20 days | `charts.js` → `dayChart()` `slice(-20)` |
| 9 | Mean close time mixes agencies and includes the 0 h open rows | `counts.js` → `meanElapsed()` |

## Definitions (use these everywhere)

| Term | Rule | Why |
|---|---|---|
| Open | No closed date | Status and closed date disagree on 39 rows; those are shown in Data Check |
| "As of" date | Latest closed date in the file (4 Dec 2026 for the sample) | The file has no export date; shown on screen as an assumption |
| Close time | closed − created, only when closed > created | Negative and zero go to Data Check, not into numbers |
| Typical close time | Median, per agency | Agencies differ by 100×+ |
| Population | NYC 2020 Census per borough | Verified: Bronx 1,472,654; Brooklyn 2,736,074; Manhattan 1,694,251; Queens 2,405,464; Staten Island 495,747 (total 8,804,190). Source: U.S. Census Bureau, 2020 Decennial Census (PL 94-171) / NYC Dept. of City Planning |

## Wording rules

- Say "94 Parks requests with **no closed date** as of 4 Dec". Never "ignored" or "hazards".
- Never claim trends ("NYC is getting worse"). We have 4 partial nights.
- Every number on screen must be computed from the loaded file. Nothing hard-coded from the sample.

## Limits to state in the app and demo

1. Only 4 days, only the first 2,000 requests of each (≈ midnight to 9 AM).
2. Mostly overnight police complaints, which dominate raw counts.
3. No addresses or coordinates, so nothing below borough level.
4. Shows *that* a backlog exists, not *why*.

## Loader performance benchmark (K-3.10)

- Measured full `readRequestsWithSkipped()` + `prepare()` + trust checks on **100,000 rows**:
  - **7-column export:** ~295 ms
  - **44-column export (raw NYC Open Data width):** ~640 ms (down from ~2,389 ms after slicing unquoted fields and mapping row fields directly in `csv.js`).
- Both run well under 2 seconds on the main thread, so a Web Worker is not required for 100k rows (though Adarsh can offload `parseRequests()` to a Worker later if we want to support >250k-row uploads without UI pause).
