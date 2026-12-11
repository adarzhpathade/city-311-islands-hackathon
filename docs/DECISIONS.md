# Decisions log

Every rule we chose, and why. When a judge asks *"why did you…?"*, the answer is here.

**How to use this file**
- One entry per decision. Never delete one; if we change our mind, mark the old one **Replaced by D-xx** and add a new entry.
- **Status:** ✅ **Agreed** (both of us said yes) · 🟡 **Proposed** (written down, needs both to confirm, usually in roadmap task B-0.4) · ⚪ **Open** (not decided yet; the owner decides in the named task).
- Numbers quoted here come from the bundled sample (`data/requests.csv`). See [data-notes.md](data-notes.md).

## Index

| ID | Decision | Status | Owner |
|---|---|---|---|
| **Project** | | | |
| D-01 | We chose PS-06 City 311 Dashboard | ✅ Agreed | Both |
| D-02 | The tool answers one decision: which backlog to escalate first | ✅ Agreed | Both |
| D-03 | No backend: the CSV is read in the browser | ✅ Agreed | Both |
| D-04 | React + TypeScript on Vite, not Next.js | ✅ Agreed | Both |
| D-05 | Extend the starter's data code and fix it; don't replace it | 🟡 Proposed | Khushi |
| D-06 | One shared `Summary` contract plus a mock file, so both work in parallel | 🟡 Proposed | Both |
| D-07 | Rules decide; AI suggests, checks and explains (verified on the rows) | ✅ Agreed (revised) | Adarsh |
| D-08 | Visuals are our own code; reuse only openly licensed code, with credit | ✅ Agreed | Adarsh |
| D-09 | Numbers and design system first, islands after | ✅ Agreed | Adarsh |
| **Data rules** | | | |
| D-10 | "Open" means *no closed date* | 🟡 Proposed | Adarsh |
| D-11 | The "as of" date is the latest closed date in the file | 🟡 Proposed | Adarsh |
| D-12 | Close times only count when closed is after created | 🟡 Proposed | Khushi |
| D-13 | Typical close time is the median, per agency | 🟡 Proposed | Adarsh |
| D-14 | Fair comparison uses 2020 Census population, per 100,000 people | 🟡 Proposed | Khushi |
| D-15 | Rows with no borough are counted but kept out of borough comparisons | 🟡 Proposed | Khushi |
| D-16 | Show three borough views (raw, per 100k, per 100k without police) instead of picking one | 🟡 Proposed | Adarsh |
| D-17 | Day totals are not compared | 🟡 Proposed | Khushi |
| D-18 | Bad rows are skipped and reported, never crash the load | 🟡 Proposed | Khushi |
| D-19 | Default include/exclude for each data problem | 🟡 Proposed | Khushi |
| **Decision logic** | | | |
| D-20 | How "Look here first" ranks backlogs | ✅ Agreed · 11 Dec 2026 | Adarsh (A-4.5) |
| D-21 | How the health score is calculated | ✅ Agreed · 11 Dec 2026 | Adarsh (A-4.4) |
| **Communication** | | | |
| D-22 | Wording: describe what the data shows, never motives | 🟡 Proposed | Both |
| D-23 | Nothing from the sample is hard-coded | ✅ Agreed | Both |

---

## Project

### D-01 · We chose PS-06 City 311 Dashboard · ✅ Agreed · 10 Dec 2026
- **Why:** real public data (NYC Open Data) with real stories in it; the starter has concrete, findable bugs; it leaves room for a visual idea few teams will attempt; and it fits Adarsh's strengths (3D, motion, front end).
- **Alternatives:** PS-03 (scored highest on paper, but its core is optimisation logic) and PS-02 (strong empathy, but likely crowded, with little data).

### D-02 · The tool answers one decision · ✅ Agreed
- **Decision:** *"Which department's backlog of unfixed complaints should the analyst escalate first, and why?"*
- **Why:** the brief asks for *one meaningful improvement* and to *show one decision your tool helps make*. A focused tool is easier to judge and to trust.
- **Consequence:** every feature must serve this decision. Anything that doesn't is cut.

### D-03 · No backend · ✅ Agreed
- **Decision:** the CSV is read and analysed inside the browser. No server, no database.
- **Why:** the brief's starter already works this way; a judge's file loads instantly; nothing is uploaded; nothing can go down during the demo.
- **Consequence:** large files must be handled carefully in the browser (roadmap K-3.10: Web Worker if parsing takes over 2s).

### D-04 · React + TypeScript on Vite, not Next.js · ✅ Agreed
- **Why:** Next.js is built around a server we don't need, and Three.js in Next needs extra workarounds. Vite is faster to develop with and deploys as a static site.
- **Stack:** React, TypeScript, Vite, Three.js via React Three Fiber, GSAP, Vitest, Vercel.

### D-05 · Extend the starter's data code and fix it · 🟡 Proposed
- **Decision:** keep `csv.js`, `counts.js` and `charts.js`. Fix each bug with a failing test first, one commit per fix, on top of the starter's git history.
- **Why:** the brief judges extending, reusing and rebuilding equally, but fixed bugs with tests are *visible evidence* that we read and understood the starter. The parser itself is sound apart from its crash on bad rows.
- **Alternative:** a library such as PapaParse. Rejected because it hides the fixes we want to show.

### D-06 · One shared contract plus a mock · 🟡 Proposed
- **Decision:** `src/contract.ts` defines the `Summary` shape. Adarsh's UI draws a `Summary`; the data side produces one. Until `analyze()` is real, the UI uses `fixtures/summary.sample.json`.
- **Why:** two people can work at the same time without waiting for each other.
- **Rule:** change the contract only together, and update the sample JSON in the same commit.

### D-07 · Rules decide; AI suggests, checks and explains · ✅ Agreed (revised) · 11 Dec 2026
- **Was:** no AI in the decision logic.
- **Now:** the rules engine still makes every number and the "Look here first" pick, so the same file always gives the same answer, with or without AI. Gemini (server-side key) helps in five places, and the browser verifies each suggestion on the real rows before showing it, labelled "AI":
  1. **Column matching** when a file's headers are unfamiliar (only real header names accepted; dates must parse).
  2. **Value matching** for unknown borough, department and status spellings (mapped into a fixed list; switchable, with Undo).
  3. **Second opinion** under the rule's pick: agrees or differs, with up to 2 reasons. Its numbers must match the computed facts, or it isn't shown. The analyst sees both.
  4. **Things to check**: AI picks from a fixed list of checks the code can run; only checks that hold on the rows are shown, with their request IDs.
  5. **Ask this file** chat and the **handoff note** draft: wording only, from the computed facts.
- **Never sent to AI:** whole rows or addresses. Only header names with 3 sample values, unknown spellings, and the computed summary.
- **When AI is busy or missing:** everything works on the rules alone, with a small "AI unavailable" note.
- **Why:** hard rules miss unfamiliar column names and spellings, and can't think of every check. AI covers those gaps, and code still checks its work.

### D-08 · Visuals are our own code · ✅ Agreed · 11 Dec 2026
- **Decision:** the island view is written by us. We reuse third-party code only when its license allows it (e.g. MIT), and we credit it.
- **Why:** code without a license (like the "Kudos Garden" artifact we studied) isn't ours to copy, even with credit, and copied code could put the submission at risk. Studying a technique is fine; copying the code is not.

### D-09 · Numbers and design system first, islands after · ✅ Agreed · 11 Dec 2026
- **Why:** islands are the slowest part and depend on both correct numbers and Adarsh's design system. A beautiful view of wrong numbers loses the judging.
- **Consequence:** the first island prototype was removed; islands return in roadmap Phase 6.

---

## Data rules

### D-10 · "Open" means no closed date · 🟡 Proposed
- **Context:** 257 rows have no closed date; 296 rows have a status other than "Closed". They disagree on **39 rows** (status says not closed, but a closed date exists).
- **Decision:** a request is **open** when its **Closed Date is empty**.
- **Why:** a date is a recorded event; a status label can lag behind. One clear rule beats mixing two.
- **Consequence:** the 39 mismatched rows are listed on the Data Check screen so the analyst can see them.

### D-11 · The "as of" date is the latest closed date in the file · 🟡 Proposed
- **Context:** we need a "today" to measure how long a request has been open. The file has no export date.
- **Decision:** use the **latest Closed Date in the loaded file** (4 Dec 2026 in the sample).
- **Why:** it's the last moment we have evidence for. Using the real current date would inflate every age by however long ago the file was exported.
- **Consequence:** the app always shows this date and says it's an assumption.

### D-12 · Close times only count when closed is after created · 🟡 Proposed
- **Context:** 11 rows close before they were created (impossible); 48 close in the same second they were created (probably automatic or administrative closures, not real work).
- **Decision:** both groups are **left out of close-time numbers** but still counted as requests. Both are listed on the Data Check screen.
- **Why:** including them would make agencies look faster than they are.

### D-13 · Typical close time is the median, per agency · 🟡 Proposed
- **Context:** median close time is about 1 hour for NYPD, 257 hours for HPD and 742 hours for DCWP.
- **Decision:** show the **median per agency**. Never one average across all agencies.
- **Why:** a few very long cases pull an average up, and one number across agencies that differ by 100× describes none of them.
- **Replaces:** the starter's single "Average time to close" (which also counted open requests as 0 hours).

### D-14 · Fair comparison uses 2020 Census population · 🟡 Proposed
- **Decision:** boroughs are compared as **requests per 100,000 residents**, using NYC 2020 Census figures.
- **Why:** Brooklyn has the most requests partly because it has the most people.
- **To do:** verify the figures against the official source and show the citation in the app (roadmap K-3.9).

### D-15 · Rows with no borough · 🟡 Proposed
- **Context:** 4 rows say "Unspecified". The starter turned this into a fake borough, "UNSPECIFIED".
- **Decision:** count them in totals, show them on Data Check as "No borough given", and **keep them out of borough comparisons and rates**.

### D-16 · Three borough views, not one · 🟡 Proposed
- **Context:** raw counts put Brooklyn first; per 100k puts the Bronx first; per 100k without police complaints puts Manhattan first.
- **Decision:** offer all three views and explain the difference in one sentence.
- **Why:** the "right" answer depends on the question. The sample is mostly overnight police complaints (4,550 of 8,000 rows), which dominate the raw and per-person views. Showing this openly is exactly the "explain the limits" the brief asks for.

### D-17 · Day totals are not compared · 🟡 Proposed
- **Context:** the sample holds the *first 2,000 requests* of each day, so every day totals 2,000 by construction and covers different hours (30 Aug ends at 04:33).
- **Decision:** don't present day-to-day differences as findings. If a day chart is shown, label it as a sampling artefact.

### D-18 · Bad rows are skipped and reported · 🟡 Proposed
- **Context:** the starter throws on the first malformed row, so one bad line in a judge's file blocks everything.
- **Decision:** skip the bad row, keep loading, and report it (line number and reason) on the Data Check screen.

### D-19 · Default include/exclude for data problems · 🟡 Proposed

| Problem | Default | Why |
|---|---|---|
| Closed before created (11) | Excluded from close times | Impossible values |
| Closed in the same second (48) | Excluded from close times | Not real resolution work |
| Status and closed date disagree (39) | Included, flagged | D-10 already defines "open" by date |
| No borough given (4) | Included in totals, excluded from borough comparisons | D-15 |
| Malformed rows | Skipped | D-18 |

The analyst can flip any of these (except malformed skipped rows, which could not be parsed) on the Data Check screen, and every number updates:
- **Closed before created / Closed in the same second:** when included, their close duration counts as `0` hours in each agency's median close time (they always count as requests).
- **Status and closed date disagree:** when excluded, those rows are left out of all counts, rates, medians, and `lookFirst`.
- **No borough given:** when excluded, those rows are also left out of agency totals, `lookFirst`, and limits (they are always left out of borough rates and cells).

---

## Decision logic

### D-20 · How "Look here first" ranks backlogs · ✅ Agreed · 11 Dec 2026
- **The tension:** **Parks** has the most open requests (94, 34% of its 278). **Taxi & Limousine** has the worst share (50 of 65, 77%). Ranking by count and ranking by share give different answers.
- **Decision:** rank agencies with open requests by **open count** (no closed date), breaking ties by higher **open share**, then by **agency code**. Show share alongside, and only name another agency as "highest share" when its total requests ≥ `MIN_TOTAL_FOR_SHARE` (`30`). If nothing is open, `lookFirst` is `null`.
- **Why:** raw open count finds the largest backlog to act on first, while the 30-request floor keeps tiny agencies (e.g. 3 of 3 open) from dominating the share comparison. The trade-off is also shown on Compare.

### D-21 · How the health score is calculated · ✅ Agreed · 11 Dec 2026
- **What it's for:** a 0-to-1 score per borough × agency cell that drives how wilted a plot looks (`1` = nothing open), mapped to visual tiers via `healthTier()`.
- **Decision:** when `open === 0`, `health = 1`. Otherwise:
  `health = 1 − (0.5 × (open / total) + 0.5 × min(medianOpenAgeDays / 365, 1))`, rounded to 3 decimals (clamped to `[0, 1]`).
- **Why 365-day cap (instead of 90):** in the August sample every open request is 96–122 days old on 4 Dec 2026, so a 90-day cap maxed out the age term for every single open cell and collapsed almost half the lots into "Aging" with zero "Steady" lots. A 365-day cap preserves the full range across Steady, Aging, Backlogged, and Escalate first.

---

## Communication

### D-22 · Describe what the data shows, never motives · 🟡 Proposed
- **Say:** "94 Parks requests with no closed date as of 4 Dec 2026."
- **Never say:** "ignored", "neglected by staff", "hazards", "NYC is getting worse".
- **Why:** the data shows *that* a backlog exists, not *why*. The brief asks us to keep conclusions to what the data contains.

### D-23 · Nothing from the sample is hard-coded · ✅ Agreed
- **Decision:** every number, name and recommendation on screen is computed from the loaded file.
- **Why:** a judge may load a different export during the demo; the tool must give a new, correct answer.
