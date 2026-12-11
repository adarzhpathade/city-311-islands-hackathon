# Agent Handoff: City 311 Islands (`PS-06`)

_Generated: 11 Dec 2026 · Active workspace: `e:\Projects\College  Hackathons\synapse - ai`_

---

## 1. Project Context & Core Objective

- **Hackathon & Brief:** Synapse AI · **PS-06: City 311 Dashboard** ([`PS.md`](../PS.md)).
- **The One Decision Our Tool Helps Make:**  
  > *"Which department's backlog of unfixed complaints should the morning operations analyst escalate first, and why?"*
- **Key Docs (read these first):**
  - [`ROADMAP.md`](../ROADMAP.md) — 70-task plan split between **Adarsh (`A`)** (design system, `analyze()`, React screens, 3D islands) and **Khushi (`K`)** (9 starter bug fixes, robust CSV parsing, `src/trust.ts`, tests & number verification).
  - [`docs/PROJECT-OVERVIEW.md`](PROJECT-OVERVIEW.md) — Problem framing, screens, demo script, risk plan.
  - [`docs/DECISIONS.md`](DECISIONS.md) — Architectural & data rules (`D-01` through `D-23`).
  - [`docs/data-notes.md`](data-notes.md) — Verified facts on `data/requests.csv` (8,000 rows = first 2,000 rows of 4 Aug 2026 mornings 00:00–08:45; 57% overnight NYPD; Parks `DPR` leads open count with **94 open** / 63 tree issues; `TLC` leads open share at **77%** / 50 of 65; 9 starter bugs documented).
  - [`src/contract.ts`](../src/contract.ts) & [`fixtures/summary.sample.json`](../fixtures/summary.sample.json) — Shared `Summary` TypeScript contract and real-number mock JSON so UI/3D and data tracks work in parallel.

> **Important License Guardrail (`D-08`):** the visual reference is kept outside this repo at `../synapse-refs/` (visual-only, not tracked). **Do not copy CSS, markup, or code from it.** The CSS in this repo (`src/design/tokens.css` and the inline styles in `kit.html`), shaders, geometry, and application code are original and must stay that way.

---

## 2. What Has Been Built & Verified So Far

Both `npm run typecheck` (`tsc --noEmit`) and `npm test` (`vitest run`) pass cleanly.

### Phase 1: Design System (`A-1.1` – `A-1.6`) — Complete
- [`docs/design/system.md`](design/system.md) — Full *Gouache on Crisp White Paper* design specification:
  - Pure `#ffffff` canvas backdrop, sharp `0px` corners everywhere, frosted paper HUD sheets (`.panel`), `3px` inset color stripes, `Bricolage Grotesque` (display) + `Instrument Sans` (UI/body) with `tabular-nums`.
  - 5-tier health/neglect color scale (`1.0` Caught up `#6cb350` → `0.0` Escalate first `#c44536`), 5 borough identity accents, and layouts for all 7 views.
- [`src/design/tokens.css`](../src/design/tokens.css) — Production CSS custom properties and HUD layout primitives (`.hud-top-left`, `.hud-top-right`, `.hud-bottom-left`, `.dock`, `.ib`, `.sheet-side`, `.drawer-bottom`, `.look-card`, `.tag`, `.seg`, `.choice`, `.data-table`).
- [`src/design/palette.ts`](../src/design/palette.ts) — Typed `GOUACHE`, `BOROUGH_COLORS`, `HEALTH_TIERS`, and `healthTier(health)` helper.

### Phase 6 Proof: High-Craft Single-Island Storybook Gouache Showcase (`A-6.1`) — Complete
Live previewable at **`http://127.0.0.1:5173/kit.html`** (`npm run dev`):
- [`src/islands/gouacheMaterials.ts`](../src/islands/gouacheMaterials.ts) — Custom GLSL matte gouache surface shader (warm cream sun highlight, cool periwinkle-violet shaded faces & cast shadows via texel-snapped orthographic `SunShadowPass`, zoom-adaptive directional brushstrokes pinned to the 2D picture plane, radial intro reveal, and constant-pixel warm umber `#4a3528` outline hulls).
- [`src/islands/strokeBatch.ts`](../src/islands/strokeBatch.ts) — GPU-instanced screen-billboarded ribbon/dab renderer (`STROKE_LAYER = 1`) drawing thousands of constant-pixel ruled edges, wood/earth hatches, grass blades, cattail reeds, flower petals, and drifting water ripples in 1 draw call with vertex wind-gust sway.
- [`src/islands/floraProps.ts`](../src/islands/floraProps.ts) — Procedural multi-clump trees (oak, blossom, pine, birch), multi-petal blooms (sunflowers, hydrangeas, lavender, tulips/daisies), tangled rust/clay scrub & fallen broken tree branches for backlogged lots, raised wooden beds, cobbled Borough Square (grand oak, string bunting, hanging lanterns, street lamps, benches, 311 kiosk), lily-pad pond, gabled shed, and miniature walking city inspectors.
- [`src/islands/gouacheScene.ts`](../src/islands/gouacheScene.ts) — 5×5 rounded-square village grid island controller (defaults to `QUEENS`, switchable across all 5 boroughs), 1–4 raised wooden beds per agency lot scaled by request volume, walking inspectors on 90° sandy avenues, fluttering butterflies on healthy beds, swirling dry leaves + pulsing outline + waving banner on neglected backlogs (`Parks DPR`), overhead bird flock, inertial pan momentum, smooth cursor-centered wheel zoom, raycast hover tooltips, click-to-inspect, and projected DOM lawn tags.
- [`kit.html`](../kit.html) & [`src/kitMain.ts`](../src/kitMain.ts) — Interactive HUD + 3D island harness wired to `fixtures/summary.sample.json` and `data/requests.csv`.

---

## 3. Open Architectural Watch-Outs (Address Early)

1. **Contract Gaps in [`src/contract.ts`](../src/contract.ts) & [`src/analysis.ts`](../src/analysis.ts):**
   - `Request` currently has `createdStamp: number | null` and `elapsed: number | null`, **but no `closedStamp: number | null`**. Adding `closedStamp: number | null` in `prepare()` avoids double-parsing `closed` strings inside `analyze()` when finding `source.asOf` (`D-11`, latest closed date in file).
   - `analyze(requests, sourceName)` needs an optional 3rd parameter (e.g., `{ skipped, excludedKinds }`) so skipped malformed CSV lines (`K-3.1`) and interactive Data Check include/exclude toggles (`A-4.7` / `D-19`) flow cleanly into `Summary`.
   - Lock the two `⚪ Open` formulas in [`docs/DECISIONS.md`](DECISIONS.md): **`D-20`** (`LookFirst` ranking + min-size rule so a 1-of-1 agency doesn't beat Parks' 94 open) and **`D-21`** (`0..1` `cell.health` formula combining open share + median open age).
2. **Unseen Judge CSV Resilience (`D-23`):**
   - Fall back gracefully when `row.agency` is not in `AGENCY_NAMES` (e.g., `FDNY`, `DFTA`, `3-1-1`).
   - Generate `summary.limits[]` dynamically from actual date span, hour distribution, and top-agency share rather than hard-coding the bundled 4-day sample's limits.
3. **Entry Point & Git State:**
   - Root [`index.html`](../index.html) still mounts the legacy starter [`board.js`](../board.js). When starting Phase 5 (`A-5.1`), create `src/main.tsx` + `src/App.tsx` and point `index.html` to React while reusing `src/design/tokens.css` and `src/islands/`.
   - All new docs, Vite/TS configs, `src/`, and `kit.html` are currently untracked in `git status` — commit a clean baseline before creating feature branches.

---

## 4. Recommended Next Steps

1. **Review/polish the single-island showcase** in [`kit.html`](../kit.html) (`http://127.0.0.1:5173/kit.html`) if Adarsh has visual feedback, and decide how all **5 borough islands** sit together in the full-city view (`A-6.2`: either 5 multi-lot islands laid out geographically on one sheet, or 5 overview islands that zoom seamlessly into the detailed grid).
2. **Implement Phase 4 (`src/analysis.ts` — real `analyze()`)** against `src/contract.ts` (`A-4.1` to `A-4.9`).
3. **Build Phase 5 React screens (`src/App.tsx`)** using `src/design/tokens.css` (Morning Review HUD, Request Proof Drawer, Handoff Note copy sheet, zero-based SVG Compare charts, Data Check toggles, CSV drag-and-drop loader, and All Requests log).
4. **Coordinate with Khushi's Phase 2 & Phase 3** fixes (`counts.js`, `csv.js`, `charts.js`, `src/trust.ts`).
