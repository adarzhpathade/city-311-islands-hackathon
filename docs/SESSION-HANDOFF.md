# Session handoff: City 311 Islands (PS-06)

_Written 11 Dec 2026 at the end of a Claude Code session. Read this first, then the docs it links._

## 1. What this project is

Synapse AI hackathon, **PS-06 City 311 Dashboard** ([PS.md](../PS.md)). We're building a browser tool that tells a NYC operations analyst
**"which department's backlog of unfixed complaints to escalate first, and why"**, shown as painted 3D borough islands, with every finding traceable to the exact request rows.

- Team: **Adarsh** (Dev A, the user): design, all UI, islands, decision logic `analyze()`. **Khushi** (Dev B): starter bug fixes, CSV robustness, data checks, tests.
- Read next: [PROJECT-OVERVIEW.md](PROJECT-OVERVIEW.md) (what and why) · [../ROADMAP.md](../ROADMAP.md) (70 tasks, owners, progress) · [DECISIONS.md](DECISIONS.md) (rules D-01…D-23) · [data-notes.md](data-notes.md) (verified facts, 9 starter bugs) · [design/system.md](design/system.md) (design system) · [CLAUDE-HANDOFF.md](CLAUDE-HANDOFF.md) (earlier handoff from the Antigravity session).

## 2. Current state (verified at hand-off)

- `npx tsc --noEmit` ✅ · `npm test` ✅ (2 smoke tests), both re-run at hand-off. `npm run build` ✅ as reported by the helper agent after the last change.
- Roadmap progress: Adarsh 7/35 (Phase 1 design system A-1.1…A-1.6 and A-6.1 done), Khushi 0/27, total 7/70. Run `npm run progress` after ticking boxes.
- **Git (updated 11 Dec):** fresh history. `origin` is now our own public repo https://github.com/adarzhpathade/city-311-islands; Khushi (`khushichouhan22`) has been invited with write access. The organisers' 12 starter commits were moved out of the project to `E:\Projects\College  Hackathons\synapse-old-git-backup` (a plain `.git` folder, kept as a backup). Never push to the organisers' repo `AiNexus-Club/Synapse_6`.
- The real React app does **not exist yet**: root `index.html` is still the organisers' starter page (`board.js`). The showcase is `kit.html`.
- `src/analysis.ts` still returns the **mock** `fixtures/summary.sample.json`. The real `analyze()` is roadmap Phase 4.

## 3. The showcase: `kit.html` (the user loves this look; don't break it)

Run `npm run dev` → **http://localhost:5173/kit.html**. Entry `src/kitMain.ts`, wired to the mock summary + `data/requests.csv`.

- **Design:** "Gouache on crisp white paper". Sharp corners, paper HUD cards, Bricolage Grotesque + Instrument Sans, 5-tier health scale. Code: `src/design/tokens.css`, `src/design/palette.ts`.
- **Island code (`src/islands/`):** `gouacheScene.ts` (island controller: 5×5 lot grid, pan/zoom, hover tooltip, click → request drawer, look-first flag, DOM tags), `floraProps.ts` (trees, beds, plaza…), `gouacheMaterials.ts` (matte shader, outlines, sun shadow), `strokeBatch.ts` (instanced ruled strokes).
- **New this session: themed agency lots** in `src/islands/agencyLots.ts`. A `LOT_BUILDERS` registry keyed by agency code; `gouacheScene.ts` uses a builder if one exists, else the original garden beds.
  - Done: **NYPD** (precinct, patrol car, paper piles, roof beacon), **DSNY** (depot, truck, bins, garbage bags, flies), **DOT** (road, traffic light, bus shelter, potholes, cones, dead streetlight), **HPD** (apartment block, boarded/cracked windows, repair sign, leaking pipe).
  - Neglect: `n = clamp((0.85 - health) / 0.75, 0, 1)`; props appear one by one at thresholds. Shared on every themed lot: a ground plate tinted by health tier, weeds and litter at the edges.
  - **Update 11 Dec (later session): every agency now has a themed lot.** Shared helpers moved to `src/islands/lotKit.ts`; each new lot is its own file in `src/islands/lots/`: `parks.ts` (DPR: fountain plaza, swing with child, walking ranger, butterflies; neglect = reported-tree tags, withering, overgrowth, broken limb, dead tree, dry fountain, broken swing), `environment.ts` (DEP), `buildings.ts` (DOB), `health.ts` (DOHMH), `homeless.ts` (DHS), `taxi.ts` (TLC), and `civic.ts`, the generic civic office that `gouacheScene.ts` uses for any agency code without its own lot (`LOT_BUILDERS[code] ?? CIVIC_LOT`). The old garden-bed branch in `gouacheScene.ts` is now unreachable (left in place; delete once the lots are approved), and the butterflies that came from garden beds no longer spawn (Parks draws its own).
  - Not yet checked: frame rate on a real laptop GPU with all 25 themed lots (each lot is ~60–75 meshes plus outline hulls). Roadmap A-6.8.
  - Known caveats: with real data these 4 never reach low health, so neglect only showed in forced-health test runs. Low-health bins/bags read weakly (can look like bushes). Themed lots no longer draw from the shared RNG, so some countryside trees and flowers shifted slightly. The look-first flag only appears if the lot has open requests.
- **Hard-coded showcase text** in `kit.html` (94, 63, "33 in Queens", "102 flagged", the scope line) is fine for the kit, but the real app must compute everything from the loaded file (D-23).
- Known UI bug: the "Queens Island" tag is hidden under the Homeless Services tag.

## 4. Rules and preferences to keep

1. **Don't break the kit's look.** Any visual change: screenshot before/after and compare.
2. **No copying code whose author hasn't licensed it**, even with credit. MIT and other open licenses are fine with credit. The Kudos Garden page (studied for inspiration) lives **outside** the repo at `E:\Projects\College  Hackathons\synapse-refs\kudos-garden-reference.html`; never copy from it. `tokens.css` was rewritten to remove copied text (0 distinctive verbatim lines left).
3. **Honest git history.** The hackathon wants commits made during the event. Make the commits then; never backdate; commit messages describe what is actually in them.
4. The user prefers **simple, plain explanations**, and wants token-saving: use cheaper subagents for bulk work, and keep the critical checks yourself.
5. Wording in the product: "no closed date", never "ignored"/"hazards" (D-22).

## 5. Data facts you'll need (sample `data/requests.csv`)

8,000 rows = first 2,000 requests of each of 4 August mornings (4, 12, 21, 30 Aug; ≈00:00–08:45). NYPD is 4,550 rows (57%).
Parks: 94 with no closed date (63 overgrown/damaged trees; 48 open Parks in Queens, 33 of them trees). TLC: 50 of 65 open (77%).
As-of date (latest closed date) 4 Dec 2026. 9 starter bugs: see data-notes.md (date swap in `prepare()`, open = 0 h, etc.).

## 6. Open decisions

- **D-20:** "Look here first" ranking (count vs share, minimum size). **D-21:** health score formula. Both owned by Adarsh, needed before `analyze()` is done.
- All 🟡 Proposed decisions in DECISIONS.md need both people to confirm (roadmap B-0.4).

## 7. Next steps (when the user says go; don't start on your own)

The user said: *"we will figure it out later what we have to do."* Ask before acting. Likely candidates:
1. Set up the hackathon repo (their own GitHub, honest first commit during the event).
2. Remaining themed lots + generic civic office; fix the Queens tag overlap.
3. Khushi: Phase 2 starter bug fixes with tests.
4. Adarsh: Phase 4 real `analyze()`, then Phase 5 React app reusing `tokens.css` and `src/islands/`.

## 8. Handy paths

- Project: `E:\Projects\College  Hackathons\synapse - ai`
- Puppeteer screenshot helpers (scratchpad from the last session, may be wiped): `D:\Video Creation\remotion-tmp\claude\s\693737397619\scratchpad\clicktest\shot.mjs` and `shot2.mjs` (pauses motion via `#btn-pause`). Latest lot screenshots: `scratchpad\lots-*.png`.
- Overlap checker against the reference: `scratchpad\overlap.py`.
