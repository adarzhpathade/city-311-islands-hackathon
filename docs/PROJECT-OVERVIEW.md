# Project overview: City 311 Islands

**Hackathon:** Synapse AI · **Problem statement:** PS-06 City 311 Dashboard ([brief](../PS.md))
**Team:** Adarsh (Dev A) · Khushi (Dev B)
**Status:** Planning done, build starting. Tasks and progress: [ROADMAP.md](../ROADMAP.md)

---

## 1. In one sentence

A tool that tells a city operations analyst **which department's backlog of unfixed complaints to escalate first**,
shows the evidence behind it, and is honest about what the data can't tell.

## 2. The problem

New York City's **311** line takes non-emergency complaints: noise, illegal parking, a fallen tree, a broken streetlight,
a dirty building. Every complaint becomes one row in an export.

Every morning a city **operations analyst** opens that export and has to decide where to look first.
Today they get a basic dashboard (the starter we were given) with:

- a bar chart of complaints per borough,
- a bar chart of complaints per day,
- one "average time to close",
- a table with two filters.

It shows *how many* complaints there are, not *where something is going wrong*. Worse, **several of its numbers are wrong**
(dates read backwards, unfixed complaints counted as fixed in 0 hours, a chart axis that makes a borough look empty).
An analyst trusting it would make bad calls.

> A borough with many requests may have a different problem from a desk with older unresolved cases. (From the brief)

## 3. What the judges asked for

The brief asks for **one meaningful improvement** to how the analyst reviews the export or hands off a finding.
The demo must:

| # | Requirement | How we meet it |
|---|---|---|
| 1 | Open a supplied export | The sample loads on start; **Open CSV** loads any other file |
| 2 | Show one decision the tool helps make | The **"Look here first"** recommendation |
| 3 | Trace it back to the relevant requests | Click any finding to open the exact complaint rows |
| 4 | Explain the limits of the comparison and what's next | A **limits** strip on screen plus the Data Check screen |
| 5 | Be ready to try another extract | Every number is computed from whatever file is loaded; messy files don't crash it |

Also: *"keep your conclusions scoped to what the data contains."* We never claim trends from 4 partial days.

## 4. Our solution

### The one decision
> **"Which department's backlog of unfixed complaints should the analyst escalate first, and why?"**

Every feature serves this decision. Nothing is added just because it looks nice.

### How the analyst uses it

1. **Open the file.** The tool reads it in the browser, fixes the starter's broken numbers, and flags bad rows.
2. **See the city.** Each borough is shown as an island; departments with old unfixed complaints stand out.
3. **Read the answer.** A "Look here first" card names the backlog to escalate, with the reason.
4. **Check the proof.** One click shows the exact complaints behind it.
5. **Pass it on.** Copy a ready-made handoff note (with request IDs) for that department.

### Screens

| Screen | Purpose |
|---|---|
| **Morning Review** (main) | Borough islands, "Look here first" card, top backlogs, size toggle, limits strip |
| **Request panel** (slides in) | The exact complaint rows behind any finding: the "trace it back" proof |
| **Handoff note** (slides in) | A short message for the department, with request IDs, ready to copy |
| **Compare** | Fair comparison: raw counts vs per 100,000 people; backlog by count vs by share |
| **Data Check** | What was wrong in the file, with include/exclude switches that update every number |
| **All Requests** | The full table, fixed: open complaints show "still open · N days", not "0 h" |

### The islands (our visual idea)

The 3D/isometric view is how we make the answer obvious at a glance. Its exact look comes from Adarsh's design system (roadmap Phase 1).

| In the view | In the data |
|---|---|
| One island | One borough (5 islands) |
| Island size | Complaints, or complaints per 100,000 people (toggle) |
| A plot on the island | One department (Parks, Police, Housing…) |
| Healthy, blooming plot | Its complaints get closed |
| Overgrown, wilted plot | Many complaints with no closed date, and old ones |
| Click a plot | Opens its complaint rows |

## 5. The data

**Source:** NYC Open Data, *311 Service Requests from 2020 to Present* (see [DATA_SOURCE.md](../DATA_SOURCE.md)).
**Bundled sample:** `data/requests.csv`, 8,000 rows, 7 columns: ID, created date, closed date, agency, problem, borough, status.

**What makes this sample tricky** (full details in [data-notes.md](data-notes.md)):

- Only 4 days, and only the **first 2,000 requests of each**, so roughly midnight to 9 AM. Mostly overnight police complaints (noise, parking).
- No addresses or coordinates, so nothing below borough level.
- Status and closed date disagree on 39 rows; 11 rows close before they were created; 48 close in the same second.

**What we found so far:**

- **Parks** has the most complaints with no closed date (94, of which 63 are overgrown or damaged trees).
- **Taxi & Limousine** has the worst *share*: 77% have no closed date.
  → "Which comes first?" depends on count vs share. **This trade-off is what we explain to the judges.**
- Raw counts put Brooklyn first; per 100,000 people the Bronx is first; **remove police complaints and Manhattan leads.**
  → A good example of why the comparison has limits.

## 6. Why we can be trusted (our edge)

Most teams will draw nicer charts on top of the starter's numbers. We:

1. **Fix the numbers first.** Every starter bug gets a test before its fix (9 bugs found, listed in [data-notes.md](data-notes.md)).
2. **Show our cleaning.** The Data Check screen lists every problem row and lets the analyst switch it in or out.
3. **Word findings carefully.** "94 requests with no closed date as of 4 Dec", never "ignored" or "hazards".
4. **Never hard-code the sample.** A judge's file gives a new answer, not a crash.

## 7. How it's built

| Layer | Choice | Why |
|---|---|---|
| App | React + TypeScript on **Vite** | Fast, simple, no server needed |
| Islands | **Three.js** via React Three Fiber | Clickable 3D in the browser |
| Animation | **GSAP** | Smooth transitions (island resize, camera) |
| Charts | Plain SVG | Simple; reuses the starter's fixed charts |
| Tests | **Vitest** | Runs with Vite and TypeScript |
| Hosting | **Vercel**, static | A live link in a minute |
| Backend / database | **None** | The CSV is read **inside the browser**: nothing to upload, nothing to crash during the demo |

**How the code is split:**

```
CSV file
  → csv.js + counts.js      read and clean rows                         (Khushi)
  → src/trust.ts            find data problems                          (Khushi)
  → src/analysis.ts         analyze(): open/aging, health, "look here first"  (Adarsh)
  → Summary                 the shared shape, src/contract.ts           (agreed by both)
  → screens + islands       draw the Summary                            (Adarsh)
```

Until `analyze()` is real, the UI builds against `fixtures/summary.sample.json` (same shape, real numbers), so nobody waits.

## 8. Team and ownership

| | Adarsh (Dev A) | Khushi (Dev B) |
|---|---|---|
| Owns | Design system, all UI, the islands, the decision logic (`analyze()`) | Correct numbers: starter bug fixes, robust CSV loading, data checks, tests, test files, number verification |
| Shared | `src/contract.ts`, integration, demo, submission | |

The detailed task list, dependencies and progress tracker are in [ROADMAP.md](../ROADMAP.md).

## 9. What we are *not* building

- Live data from the internet (listed in the brief as a future idea only).
- AI or machine-learning predictions. Optional in the brief; plain rules are easier to check.
- A street-level map (the data has no locations).
- Trend claims ("NYC is getting worse"). We have 4 partial nights.

## 10. Risks and how we handle them

| Risk | Plan |
|---|---|
| The islands take too long | Build them after the numbers and screens work; the table view is always there as a fallback |
| A judge's CSV breaks the loader | Test files for messy cases (reordered columns, bad rows, other date formats) before the demo |
| A number on screen is wrong | Khushi checks every on-screen number against values computed a different way |
| WebGL doesn't work on the demo laptop | Fall back to the table view; keep a screen recording of the demo |
| Wi-Fi fails during judging | Built copy that runs offline + recording |
| AI-assisted code rules | Check the rules (roadmap B-0.1); declare AI use in the README if required |

## 11. The demo (5 minutes)

1. **Hook:** "Every morning this analyst opens 8,000 complaints. Where do they look first?"
2. **Open the export:** the tool shows what it found wrong in the file and fixed.
3. **Fair comparison:** raw counts say Brooklyn; per person says the Bronx; without police complaints, Manhattan. Explain why.
4. **The decision:** "Look here first: Parks, 94 complaints with no closed date." And the count vs share trade-off with Taxi & Limousine.
5. **Trace it:** click → the exact complaint rows.
6. **Handoff:** copy the note for the Parks team, with request IDs.
7. **Limits:** 4 partial days, mostly overnight, no addresses, shows *that* not *why*.
8. **New file:** load a different export live; the answer updates.

## 12. Credits

- Data: NYC Open Data, 311 Service Requests (NYC Open Data terms of use apply).
- Starter kit: AiNexus Club, Synapse_6.
- Libraries: React, Three.js, React Three Fiber, GSAP, Vite, Vitest.
