<div align="center">

# City 311 Islands

**Which department's backlog should New York escalate first, and why?**

A painted 3D map of New York's five boroughs that answers that question every morning, with every number traced back to the request rows behind it. A companion citizen app lets residents report a problem and track it.

[**▶ Open the analyst app**](https://city-311-islands.vercel.app/app.html) · [**▶ Open the citizen app**](https://city-311-islands.vercel.app/citizen.html) · [Problem statement](PS.md) · [Design decisions](docs/DECISIONS.md)

![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-7-3178C6?logo=typescript&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-0.187-000000?logo=threedotjs&logoColor=white)
![Neon](https://img.shields.io/badge/Neon-Postgres-00E599?logo=postgresql&logoColor=white)
![Tests](https://img.shields.io/badge/tests-123%20passing-2EA44F)
![Deployed on Vercel](https://img.shields.io/badge/deployed-Vercel-000000?logo=vercel&logoColor=white)

*Synapse AI Hackathon · PS-06: City 311 Dashboard*

![Morning Review: the five borough islands, with the "look here first" card for Parks](docs/screenshots/morning-review.webp)

</div>

---

## Live demo

| | Link | What to try |
|---|---|---|
| **Analyst app** | **https://city-311-islands.vercel.app/app.html** | Hover a lot on any island, open **Compare**, switch **Data Check** rules on and off, click a row in **All Requests** |
| **Citizen app** | **https://city-311-islands.vercel.app/citizen.html** | Open it on your phone. Track the demo report **C-2026-0001** with PIN **K7M4P9**, or any real 311 number such as **69945050** |

---

## The problem

Every morning, a New York City 311 operations analyst opens an export of non-emergency service requests (noise, potholes, heat, trees, parking) and has to decide:

> **Which department's backlog of requests with no closed date should be escalated first, and why?**

A table of 8,000 rows doesn't answer that. A dashboard that hides how it counts can't be trusted. **City 311 Islands** gives a clear answer, explains it in plain words, and lets the analyst check every number against the rows behind it.

---

## What's inside

### Analyst app: four views

| | |
|---|---|
| **Morning Review**: each borough is a painted 3D island and each department is a lot on it, coloured from *caught up* to *escalate first*. The "Look here first" card names one department, with the reason and the next in line. | ![Morning Review](docs/screenshots/morning-review.webp) |
| **Compare**: *who's first depends on how you count.* A borough race by raw count, per 100,000 residents, and per 100,000 with police complaints set aside, plus a slope chart that shows *biggest backlog* versus *worst share*. | ![Compare](docs/screenshots/compare.webp) |
| **Data Check**: *can we trust these numbers?* It lists every suspicious row it finds (closed before created, closed in the same second, status and date disagreeing, no borough), shows the request IDs, and lets you choose what counts. Every view recomputes instantly. | ![Data Check](docs/screenshots/data-check.webp) |
| **All Requests**: every row, searchable and filterable by status, borough and department, with live counts. Click any row for a detail drawer showing every field and any Data Check flags. | ![All Requests](docs/screenshots/all-requests.webp) |

### Citizen app: report it, track it

A phone-first app in the same visual language:

- **Report** a problem in six short steps, choosing from real NYC 311 categories. The report is routed to the responsible department.
- Get a **reference and a 6-character PIN** right away. PINs are stored hashed.
- **Track** your own report, or any real NYC 311 request number from the dataset.
- See **what to expect**: real timelines for that problem type, computed from 311 data.
- **My borough**: a public summary of each borough.

Citizen reports are stored in **Neon Postgres** through serverless API routes on Vercel. On phones the 3D island is replaced by a 50 KB still of the same island, so the app stays light.

<p align="center">
  <img src="docs/screenshots/citizen-borough-mobile.webp" width="260" alt="Citizen app on a phone: My borough">
  &nbsp;&nbsp;
  <img src="docs/screenshots/citizen-track-mobile.webp" width="260" alt="Citizen app on a phone: tracking a report">
</p>

---

## How the decision is made

Every rule is deterministic, so you can read it line by line and trace it to exact request IDs.

| Rule | What it does |
|---|---|
| **Open (D-10)** | A request is open when it has **no closed date**. Status labels can lag, and the 39 rows where status and date disagree are flagged. |
| **"Today" (D-11)** | The latest closed date in the file (4 Dec 2026 for the sample), shown on screen as an assumption, because exports carry no export date. |
| **Look here first (D-20)** | Departments are ranked by open count, with ties broken by open share and then by code. Share only counts for departments with at least **30** requests, so a 1-of-1 can't win. |
| **Lot health (D-21)** | `health = 1 − (0.5 × open/total + 0.5 × min(median open age in days / 365, 1))`, which drives the colour of each lot. |
| **Close times (D-12, D-13)** | Close times are counted only when *closed > created*, and shown as a **median per department**, never as one city-wide mean. |
| **Fair borough comparison (D-16)** | Raw count, per 100,000 residents (2020 Census), and per 100,000 without NYPD, all shown side by side. |
| **Wording (D-22)** | The text describes what the data records ("94 Parks requests with no closed date"), never motives, and never claims trends. |

**In the bundled sample:** Parks has the largest backlog (94 of 278 requests with no closed date). Taxi & Limousine has the worst share (50 of 65, 77%). Brooklyn leads on raw count (2,485), the Bronx per resident (112.1 per 100k), and Manhattan once police complaints are set aside (45.0 per 100k).

The full rationale is in [docs/DECISIONS.md](docs/DECISIONS.md) (D-01 to D-23).

---

## Built to survive messy data

- Handles real exports: 40+ columns, reordered or renamed headers, US 12-hour and ISO timestamps, UTF-8 BOM, CRLF, and quoted commas.
- A malformed row is **skipped and reported** with its line number and reason, never guessed at. 100,000 rows parse in under a second.
- Charts start at zero, and every day in the file is shown.
- **Open CSV**: load your own 311 export and every view recomputes in the browser. No upload server is involved.
- No hard-coded numbers anywhere: every figure is computed from the loaded file.

---

## Architecture

```
NYC 311 CSV ──► csv.js / counts.js ──► analyze() ──► Summary ──► Morning Review · Compare · Data Check · All Requests
                (parse, normalise)     (rank, health,            (React 19 + Three.js islands, GSAP motion)
                                        trust checks)

Citizen app ──► /api/complaints (Vercel functions, zod validation, hashed PINs) ──► Neon Postgres
```

| Layer | Tech |
|---|---|
| UI | React 19, TypeScript 7, Vite 8 (multi-page: `app.html`, `citizen.html`) |
| 3D islands | Three.js, with a painted SVG fallback when WebGL is missing |
| Motion | GSAP, respecting `prefers-reduced-motion` |
| Citizen backend | Vercel serverless functions, `zod`, `@neondatabase/serverless` |
| Database | Neon Postgres (`complaints`, `complaint_events`) |
| Tests | Vitest (123 tests), plus an independent Python check |

---

## Run it locally

Requires **Node.js 20+**.

```sh
npm install
npm run dev
```

- Analyst app: http://localhost:5173/app.html
- Citizen app: http://localhost:5173/citizen.html (needs `DATABASE_URL` and `ANALYST_KEY` in `.env.local`; see `.env.example` and [docs/citizen-app.md](docs/citizen-app.md))
- 3D island showcase: http://localhost:5173/kit.html

```sh
npm test            # Vitest suite
npm run typecheck   # tsc --noEmit
npm run build       # production bundle in dist/
python tests/verify_expected.py   # independent check, Python standard library only
```

---

## Limits of the bundled extract

1. **Partial days:** the first 2,000 requests of each of 4 days in August 2026, mostly overnight.
2. **Overnight skew:** 57% of rows (4,550 of 8,000) are NYPD noise and parking complaints.
3. **Borough level only:** addresses and coordinates are left out.
4. **Correlation, not cause:** the data shows *that* a backlog exists, not *why* closed dates are missing.

---

## Team

| | Role |
|---|---|
| **Adarsh Pathade** | Product and visual design, 3D islands, analyst and citizen UI, `analyze()` decision logic |
| **Khushi** | CSV robustness, data-quality checks, comparison helpers, tests and independent verification |

More docs: [ROADMAP.md](ROADMAP.md) · [docs/PROJECT-OVERVIEW.md](docs/PROJECT-OVERVIEW.md) · [docs/data-notes.md](docs/data-notes.md) · [docs/demo-script.md](docs/demo-script.md)

---

## Credits

- **Data:** NYC Open Data, *311 Service Requests from 2020 to Present* (`erm2-nwe9`). See [DATA_SOURCE.md](DATA_SOURCE.md) for the terms of use and the modification notice.
- **Population:** U.S. Census Bureau, 2020 Decennial Census, via NYC Department of City Planning.
- **Starter kit:** AiNexus Club, Synapse_6 (PS-06).
- **AI assistance:** AI coding assistants helped with planning, refactoring, tests and documentation. All calculations and domain rules were checked against the data and an independent Python script.
