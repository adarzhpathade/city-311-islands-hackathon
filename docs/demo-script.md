# Demo Script v1 — City 311 Islands (5 Minutes)

**Team:** Adarsh (Dev A — UI, 3D islands, `analyze()`) & Khushi (Dev B — data layer, CSV robustness, Data Check, verification)  
**Problem statement:** [PS-06 City 311 Dashboard](../PS.md)  
**Core decision:** *"Which department's backlog of unfixed complaints should the analyst escalate first, and why?"*

> **Wording reminders (D-22):**
> - Always say **"requests with no closed date as of 4 Dec 2026"**.
> - Never say **"ignored"**, **"neglected by staff"**, **"hazards"**, or **"NYC is getting worse"** (no trend claims).

---

## Brief-to-Beat Map

| Brief requirement ([PS.md](../PS.md)) | Demo beat | Target time |
|---|---|---|
| Open a supplied export | **Beat 1:** Problem hook & opening the 8,000-row sample | `0:00 – 0:45` |
| Data trustworthiness (our edge) | **Beat 2:** Data Check — what the starter got wrong & what we flag | `0:45 – 1:35` |
| Show one decision | **Beat 3:** Borough islands & "Look here first" + Compare trade-off | `1:35 – 2:55` |
| Trace it back to the relevant requests | **Beat 4:** Click the plot → exact rows → copy handoff note | `2:55 – 3:45` |
| Explain the limits & what's next | **Beat 5:** Honest limits of this slice & next operational steps | `3:45 – 4:25` |
| Be ready to try another extract | **Beat 6:** Load a fresh 22,500-row / messy CSV live | `4:25 – 5:00` |

---

## Beat 1 · Open the Export & Hook (`0:00 – 0:45`)

**On screen:** Morning Review loaded with `data/requests.csv` (the 5 NYC borough islands visible).  
**Action:** Point to the file pill (`8,000 rows`, `As of 4 Dec 2026`) and the five borough islands.

**Say:**
> "Every morning, a NYC 311 operations analyst opens a CSV export of complaints and has to answer one question: **which department's backlog of unfixed complaints should I escalate first, and why?**
>
> Everything here runs 100% inside the browser—no server, no upload delay. On launch, it loads the supplied 8,000-row August extract. Each island is one NYC borough, and each plot on an island is a department. Healthy, blooming plots close their requests; overgrown, wilted plots hold older requests with no closed date."

---

## Beat 2 · Fix the Numbers & Data Check (`0:45 – 1:35`)

**On screen:** Open the **Data Check** screen.  
**Action:** Point to the detected issues list and toggle one check briefly to show numbers recompute live.

**Say:**
> "Before trusting any chart, we audited the starter dashboard and found 9 bugs that distorted the numbers:
> - Created dates like `08/12/2026` were parsed backwards as December 8, and `08/21` and `08/30` vanished completely.
> - All **257** requests with no closed date were given `0 hours` close time, pulling averages down.
> - **4** rows with `'Unspecified'` borough became a fake 6th borough.
> - And one malformed CSV row crashed the entire load.
>
> Now, Data Check surfaces every problem row with its ID: **11** rows closed before they were created, **48** closed in the same second, **39** where status and closed date disagree, and **4** with no borough given. The analyst can inspect them or toggle any rule in or out—every chart updates immediately."

---

## Beat 3 · The Decision & Fair Comparison (`1:35 – 2:55`)

**On screen:** Return to **Morning Review** (`Look here first` card), then switch to **Compare** (toggle Raw → Per 100k → Per 100k without NYPD, and Count vs. Share).  
**Action:** Toggle the borough size control on Morning Review / Compare, then show the agency count vs. share bars.

**Say:**
> "First, why does comparison mode matter? By raw count, **Brooklyn** looks largest (2,485 requests). Per 100,000 residents (2020 Census), the **Bronx** leads (112 vs. Brooklyn's 91). Take out overnight **NYPD** complaints—which are 57% of this file—and **Manhattan** leads (45 per 100k, while the Bronx drops to 41).
>
> So where should the analyst escalate first? Our **Look here first** card recommends **Parks (DPR)**: **94 requests with no closed date as of 4 Dec 2026** (34% of Parks' 278 complaints)—the largest open backlog by count, led by **63** overgrown or damaged tree complaints, including **48** open Parks requests in Queens alone.
>
> On **Compare**, we also show the trade-off transparently: **Taxi & Limousine (TLC)** actually has the highest *share*—**50 of 65** requests with no closed date (**77%**). We rank by open count with a minimum volume threshold so tiny departments don't win on share alone, and let the analyst see both side by side."

---

## Beat 4 · Trace It Back to the Rows & Handoff (`2:55 – 3:45`)

**On screen:** Click the **Queens · Parks** plot (or the `Look here first` proof button) to open the **Request panel**, then open **Handoff note** and click **Copy**.  
**Action:** Scroll a few rows showing `Unique Key`, problem, and `"still open · N days"`, then copy the handoff note.

**Say:**
> "Every finding traces directly back to the exact 311 rows. Clicking the Parks plot on Queens Island opens those exact **48** requests with their Unique Keys, problem types, and how many days each has had no closed date as of 4 Dec.
>
> From there, one click generates a ready-to-paste **handoff note** for the Parks operations lead—including the count, the oldest case age, the exact request IDs, the as-of date assumption, and a limits line—so the analyst can hand off an evidence-backed escalation in seconds."

---

## Beat 5 · Limits & What's Next (`3:45 – 4:25`)

**On screen:** Point to the **Limits strip** at the bottom of Morning Review.

**Say:**
> "We are equally clear about what this extract *cannot* tell us:
> 1. It only covers **4 days** and only the **first 2,000 requests of each**—roughly midnight to 9 AM (and 30 Aug ends at 4:33 AM).
> 2. Because it's overnight, **57%** of rows are NYPD noise and parking complaints, so we never claim citywide trends.
> 3. There are **no street addresses or coordinates**, so nothing goes below borough level.
> 4. And the data shows *that* a backlog exists, **not why**—for example, whether tree crews need dispatch capacity or closed dates weren't recorded.
>
> **What we would do next:** review the 39 status-vs-date mismatches with the Parks and TLC desks, verify whether those 50 TLC cases await inspection or status sync, and run the next full-day extract."

---

## Beat 6 · Live Reload with a New Export (`4:25 – 5:00`)

**On screen:** Click **Open CSV** (or drag-and-drop) and load `fixtures/nyc-dec-2026-22k.csv` (22,500 real NYC Open Data rows from Nov–Dec 2026, 44 raw columns, ISO timestamps) or a judge-provided CSV.  
**Action:** Show the loader complete in under a second and the islands + recommendation + limits strip recompute from the new file.

**Say:**
> "Nothing is hard-coded to the August sample. Let's drop in a completely different real NYC Open Data extract—**22,500 rows** from late November to December 2026 with **44 columns**, `Complaint Type` instead of `Problem`, and ISO timestamps with milliseconds.
>
> In less than a second inside the browser, all 5 islands, the agency medians, the Data Check flags, and the `Look here first` recommendation recompute from scratch. Thank you—happy to take questions or try any CSV you have!"

---

## Backup & Judge Q&A Cheat-Sheet

- **If WebGL isn't available on the demo projector:** Switch straight to the **Compare** and **All Requests** table views; every number, trace drawer, handoff note, and Data Check toggle still works.
- **If asked "why median instead of mean?":** In the sample, NYPD's median close time is **1.3 h**, HPD's is **266.0 h**, and DCWP's is **742.2 h**. One overall average hides a 200× difference across agencies.
- **If asked "why use the latest closed date as 'as of'?":** The export has no export-date header; using today's wall-clock date would inflate ages depending on when you open the file. Showing `As of 4 Dec 2026` explicitly makes the assumption inspectable.
- **If asked "what if a CSV has broken rows or weird formatting?":** Our parser handles UTF-8 BOM, CRLF, quoted commas, arbitrary column order, aliases, ISO/US dates, and skips malformed rows with line numbers and reasons instead of crashing.
