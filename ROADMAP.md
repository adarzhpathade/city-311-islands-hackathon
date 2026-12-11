# Roadmap: City 311 Islands (PS-06)

> **The one decision our tool helps with:** *"Which department's backlog of unfixed complaints should the analyst escalate first, and why?"*
> Everything below serves that decision. What we're building and why: [docs/PROJECT-OVERVIEW.md](docs/PROJECT-OVERVIEW.md).
> Facts, definitions and wording rules: [docs/data-notes.md](docs/data-notes.md). Every rule we chose and why: [docs/DECISIONS.md](docs/DECISIONS.md).

## Who is who

| Tag | Person | Owns |
|---|---|---|
| 🟦 **A** | **Adarsh** | Design system, all UI, the islands, and the critical decision logic (`analyze()`) |
| 🟪 **K** | **Khushi** | Correct numbers: starter bug fixes, robust CSV loading, data checks, tests, fixtures, number verification |
| 🟩 **B** | **Both** | Kickoff, integration, demo, submission |

Task IDs read **owner-phase.task**: `A-4.2` is Adarsh's 2nd task in Phase 4. Each task line shows *done when* (how we know it's finished), *needs* (what it waits on) and a rough time estimate.

## Progress

Run `npm run progress` after ticking boxes. It rewrites this block.

<!-- progress:start -->
| Person | Done | Progress |
|---|---|---|
| 🟦 Adarsh | 23 / 35 | ███████░░░ 66% |
| 🟪 Khushi | 25 / 27 | █████████░ 93% |
| 🟩 Both | 0 / 8 | ░░░░░░░░░░ 0% |
| **Total** | 48 / 70 | ███████░░░ 69% |

| Phase | Done | Progress |
|---|---|---|
| Phase 0: Kickoff | 1 / 5 | ██░░░░░░░░ 20% |
| Phase 1: Design system | 6 / 6 | ██████████ 100% |
| Phase 2: Fix the starter's numbers | 10 / 10 | ██████████ 100% |
| Phase 3: Robust loading and data checks | 10 / 10 | ██████████ 100% |
| Phase 4: Decision logic, `analyze()` | 9 / 9 | ██████████ 100% |
| Phase 5: Build the app | 3 / 10 | ███░░░░░░░ 30% |
| Phase 6: The islands | 7 / 8 | █████████░ 88% |
| Phase 7: Integration and hardening | 0 / 6 | ░░░░░░░░░░ 0% |
| Phase 8: Demo and submission | 2 / 6 | ███░░░░░░░ 33% |

_Updated 2026-12-11 09:51 UTC._
<!-- progress:end -->

## Key info (fill in during Phase 0)

| | |
|---|---|
| Deadline | **TBD** |
| What we submit | **TBD** (repo link? live URL? video?) |
| AI-assisted code rules | **TBD** (allowed? must declare?) |
| GitHub repo | https://github.com/adarzhpathade/city-311-islands (public; fresh history started 11 Dec 2026) |
| Live URL | **TBD** |

## Milestones

| | Milestone | Done when | Owner | Target date |
|---|---|---|---|---|
| M1 | Kickoff | Phase 0 complete; both can run the project | 🟩 | |
| M2 | Numbers are right | Phase 2 complete; every starter bug has a passing test | 🟪 | |
| M3 | Design system ready | Phase 1 complete; tokens + component kit page exist | 🟦 | |
| M4 | Real analysis | Phase 4 complete; no mock data left | 🟦 + 🟪 check | |
| M5 | Feature complete | Phases 3, 5 and 6 complete | 🟦 + 🟪 | |
| M6 | Hardened | Phase 7 complete; an unseen CSV loads live without problems | 🟩 | |
| M7 | Submitted | Phase 8 complete | 🟩 | |

## Who waits on whom

```
Khushi  P0 → P2 bug fixes → P3 loading + data checks → K-4.8 independent check → P7 verification → P8 script + README
                  │                  │                          │
                  ▼                  ▼                          ▼
Adarsh  P0 → P1 design system → P4 analyze() ──────────→ P5 screens + P6 islands → P7 fixes → P8 polish
               (UI waits on A-1.6)   (builds on mock until K-2.1–2.4 land)
```

- **Adarsh's UI work (P5, P6) waits on his own design system (A-1.6).** Until then he works on P4 logic.
- **`analyze()` is only accurate after Khushi's `prepare()` fixes (K-2.1 to K-2.4).** Until then Adarsh builds against `fixtures/summary.sample.json`.
- **A-5.2 (load screen) needs K-3.1. A-5.8 (Data Check) needs K-3.5.**
- The shared shape is `src/contract.ts`. **Change it only together** and update the sample JSON in the same commit.

---

## Phase 0: Kickoff · 🟩 Both

- [ ] **B-0.1** Read the hackathon rules: deadline, submission format, AI-assisted code policy. *Done when:* "Key info" table filled in. · ~0.5h
- [ ] **A-0.2** Create a private GitHub repo, push the starter history plus our setup, and add Khushi as a collaborator. *Done when:* Khushi can clone it. · ~0.5h
- [x] **K-0.3** Clone, `npm install`, `npm test`. *Done when:* tests pass on Khushi's laptop. · ~0.5h
- [ ] **B-0.4** Read `src/contract.ts`, `docs/data-notes.md` and `docs/DECISIONS.md` together; mark each 🟡 Proposed decision ✅ Agreed or change it. · ~0.5h
- [ ] **B-0.5** Put target dates in the Milestones table once the deadline is known. · ~0.25h

## Phase 1: Design system · 🟦 Adarsh

- [x] **A-1.1** Collect UI references for every screen into `docs/design/refs/`. *Done when:* each screen in Phase 5 has at least one reference. · ~2h
- [x] **A-1.2** Decide design tokens: colors (including the data scale from healthy to neglected, and a warning color), typography, spacing, radius, shadows, motion timing and easing. *Done when:* written in `docs/design/system.md`. · ~2h
- [x] **A-1.3** Island art direction: style references, what "neglect" looks like (wilting, weeds…), level of detail, legend. *Done when:* reference board and one written paragraph. · ~1.5h
- [x] **A-1.4** Component list: button, tab, chip/toggle, card, stat tile, table, drawer, toast, file drop zone, tooltip, empty and error states. · ~1h
- [x] **A-1.5** Screen layouts (wireframe or Figma) for Load, Morning Review, Request panel, Handoff, Compare, Data Check, All Requests. · ~3h
- [x] **A-1.6** Turn the tokens into code (`src/design/tokens.css`) plus a component kit page that renders every component. *Done when:* the kit page matches the references. · needs A-1.2, A-1.4 · ~3h

## Phase 2: Fix the starter's numbers · 🟪 Khushi

Rule: **write a failing test first, then fix, one commit per fix.** Commit message starts with the task ID. Bug details: [data-notes → Starter bugs](docs/data-notes.md#starter-bugs-found-in-the-code).

- [x] **K-2.1** Created dates read as day/month (`prepare()` → `timestamp(row.created, true)`). *Done when:* `08/12/2026` gives `2026-08-12` and all 4 days appear. · ~1h
- [x] **K-2.2** Open requests get 0 hours. *Done when:* an open row has `elapsed = null` and is left out of every average. · ~0.5h
- [x] **K-2.3** Negative and zero close times. *Done when:* flagged, kept out of numbers, test covers both. · ~0.5h
- [x] **K-2.4** "Unspecified" becomes a fake borough. *Done when:* shown as "No borough given", kept out of population rates. · ~0.5h
- [x] **K-2.5** Borough chart axis doesn't start at 0 (`boroughChart()`). *Done when:* bar lengths are proportional; test on the scale function. · ~0.5h
- [x] **K-2.6** Status vs closed-date mismatch. *Done when:* the 39 rows are detected with their IDs. · ~0.5h
- [x] **K-2.7** One bad row crashes the whole load (`readRequests()`). *Done when:* the bad row is skipped and reported with its line number and reason. · ~1h
- [x] **K-2.8** Day chart keeps only the last 20 days (`slice(-20)`). *Done when:* a 30-day file shows all days or is clearly labelled. · ~0.5h
- [x] **K-2.9** One average mixes agencies and the 0 h rows (`meanElapsed()`). *Done when:* replaced by a median per agency. · ~0.5h
- [x] **K-2.10** Re-run the headline facts with the fixed code; update `docs/data-notes.md` if anything changed. · ~0.5h

## Phase 3: Robust loading and data checks · 🟪 Khushi

- [x] **K-3.1** Loading API returns `{rows, skipped: [{line, reason}]}`. Agree on the shape with Adarsh first. *Done when:* used by `src/data/load.ts`. · needs K-2.7 · ~1h
- [x] **K-3.2** Columns: any order, extra columns, aliases (the raw NYC export has 40+ columns and calls Problem "Complaint Type"). · ~1h
- [x] **K-3.3** Date formats: US 12-hour, ISO, ISO with `T` and milliseconds. · ~1h
- [x] **K-3.4** File quirks: byte-order mark, CRLF line endings, quoted commas, blank trailing lines. · ~0.5h
- [x] **K-3.5** `src/trust.ts`: detect every `TrustIssue` kind in `contract.ts` and return them with request IDs. · needs K-2.3, K-2.4, K-2.6 · ~2h
- [x] **K-3.6** Download a second real extract from NYC Open Data (different dates, 20k–50k rows) into `fixtures/`. · ~0.5h
- [x] **K-3.7** Hand-made messy test files: reordered and extra columns, quoted comma, broken row, ISO dates, BOM, unknown borough, empty file, header only. · ~1h
- [x] **K-3.8** Test: every fixture loads without throwing and its problems are reported. · needs K-3.6, K-3.7 · ~1h
- [x] **K-3.9** Verify borough populations against the official 2020 Census source; add the citation to `contract.ts` and the data notes. · ~0.5h
- [x] **K-3.10** Speed: time a 100k-row file. If it takes over 2s, propose a Web Worker (the UI side is Adarsh's). · ~1h

## Phase 4: Decision logic, `analyze()` · 🟦 Adarsh (🟪 Khushi checks)

Builds against the mock until K-2.1 to K-2.4 are merged. Rules are in [data-notes → Definitions](docs/data-notes.md#definitions-use-these-everywhere).

- [x] **A-4.1** Open and aging: as-of date rule, open age in days. · ~1h
- [x] **A-4.2** Boroughs: totals, per 100k, per 100k without NYPD; unknown boroughs reported, not counted. · ~1h
- [x] **A-4.3** Agencies: open, share open, median close time, oldest open. · ~1h
- [x] **A-4.4** Cells (borough × agency) with a **documented** health score and `openIds`. · ~1.5h
- [x] **A-4.5** "Look here first" ranking, documented: count vs share, plus a minimum size so tiny agencies can't win on share alone. Headline and detail text built from the data. · ~2h
- [x] **A-4.6** Limits generated from the file (days and hours covered, biggest agency's share of rows). · ~1h
- [x] **A-4.7** Include/exclude toggles: recompute when a data issue is switched in or out. · needs K-3.5 · ~1h
- [x] **K-4.8** Independent check: compute the expected numbers a different way (spreadsheet or Python) and write `analyze()` tests against them. · ~2h
- [x] **A-4.9** Remove the mock from `src/analysis.ts`; regenerate `fixtures/summary.sample.json` from the real `analyze()`. · needs A-4.1 to A-4.6 · ~0.5h

## Phase 5: Build the app · 🟦 Adarsh (from his design system)

All UI follows `docs/design/system.md`. · needs A-1.6

- [ ] **A-5.1** App shell: header (file name, as-of date, Open CSV), tabs, layout. · ~2h
- [ ] **A-5.2** Load: sample auto-loads, upload or drag-and-drop, progress, error and "rows skipped" states. · needs K-3.1 · ~2h
- [ ] **A-5.3** Morning Review layout: scene area, "Look here first" card, backlog list, size toggle, limits strip. · ~3h
- [ ] **A-5.4** Request panel (drawer): rows, sorting, open-age column, empty state. *This is the "trace it back" proof.* · ~2h
- [ ] **A-5.5** Handoff note: preview + copy, with request IDs, as-of date and a limits line. · ~1.5h
- [x] **A-5.6** Compare screen: boroughs raw vs fair, agencies by count vs share, one sentence explaining why the answers differ. · needs K-5.7 · ~2.5h
- [x] **K-5.7** Chart helpers for Compare: pure functions (data → chart-ready values, zero-based scale) with tests. · needs K-2.5 · ~1.5h
- [x] **A-5.8** Data Check screen: file stats, as-of assumption, each issue with View and include/exclude. · needs K-3.5 · ~2h
- [ ] **A-5.9** All Requests: table with filters, sorting, "still open · N days". · ~2h
- [ ] **A-5.10** Check at 1366×768 and 1920×1080 (projector), keyboard navigation, visible focus states. · ~1h

## Phase 6: The islands · 🟦 Adarsh

- [x] **A-6.1** One island in the final art style (from A-1.3), to approve the look before building all five. · ~3h
- [x] **A-6.2** Layout: 5 boroughs roughly by geography; the camera fits all; survives window resize. · ~2h
- [x] **A-6.3** One plot per `cells[]` entry, sized by total. **Never one object per request.** · ~2h
- [x] **A-6.4** Neglect visuals driven by `health`, plus an on-screen legend explaining what they mean. · ~3h
- [x] **A-6.5** Size toggle (count / per 100k / without police) animated with GSAP. · ~1.5h
- [ ] **A-6.6** Interaction: hover tooltip, click → request panel, highlight the "look here first" agency on every island. · ~2h
- [x] **A-6.7** Labels as a DOM overlay, not drei `<Html>` (it left a label empty in our first try). · ~1h
- [x] **A-6.8** Performance: smooth on a laptop and with a 100k-row file; if WebGL is unavailable, fall back to the table. · ~1.5h

## Phase 7: Integration and hardening · 🟩 Both

- [ ] **B-7.1** Connect the real `analyze()` end to end; no mock anywhere. · needs A-4.9 · ~1h
- [ ] **K-7.2** Load every fixture in the app; log any crash or wrong number as a task below. · ~1.5h
- [ ] **K-7.3** Cross-check every number on every screen against the K-4.8 expected values. · ~1.5h
- [ ] **A-7.4** Fix everything found in K-7.2 and K-7.3. · ~2h
- [ ] **B-7.5** Unseen-CSV drill: each person downloads a fresh extract the other hasn't seen and loads it live. · ~0.5h
- [ ] **A-7.6** Production build, deploy to Vercel, open the live URL on the other person's laptop. · ~1h

## Phase 8: Demo and submission · 🟩 Both

- [x] **K-8.1** Demo script v1 (5 min), with each beat mapped to the brief: open export → decision → trace to rows → limits → new file. · ~1h
- [ ] **A-8.2** Demo polish: clean starting state, smooth intro, no loading pauses. · ~1.5h
- [ ] **B-8.3** Rehearse twice with a timer; one person plays a judge with a surprise CSV. · ~1h
- [x] **K-8.4** README: what it does, how to run it, cleaning choices, decision rules, limits, credits (data source, AI use if the rules require it). · ~1h
- [ ] **B-8.5** Backup: a screen recording of the full demo plus a built copy that runs offline. · ~0.5h
- [ ] **B-8.6** Submit before the deadline. · ~0.25h

## Issues found along the way

Add new tasks here with the next free ID in the right phase, e.g. `- [ ] **A-7.7** …`.

---

## How we work

- **Branches:** `adarsh/A-4.2-borough-rates`, `khushi/K-2.1-date-swap`. Never push straight to `main`.
- **Commits:** start with the task ID: `K-2.1: parse created dates as month/day`.
- **Pull requests:** the other person gives a quick review before merging. Tick the task's box in the same PR.
- **Progress:** run `npm run progress` and commit the updated block.
- **Sync:** a 10-minute check-in at the start and end of each work session: what's done, what's blocked, what's next.
