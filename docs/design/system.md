# Design System: City 311 Islands

**Tasks covered:** `A-1.1` · `A-1.2` · `A-1.3` · `A-1.4` · `A-1.5`  
**Theme:** *Gouache on Crisp White Paper* — an editorial, storybook-clarity spatial dashboard where five NYC borough islands sit painted on a full-bleed white sheet, framed by sharp (`0px` radius) floating paper HUD cards, warm umber ink rules, and terracotta/clay action accents.

> **Originality & License Note (`D-08`):** Visual inspiration (sharp paper HUD cards, `Bricolage Grotesque` + `Instrument Sans` pairing, floating bottom dock, and matte gouache palette) was studied from a visual reference kept outside this repo at `../synapse-refs/`. **Do not copy CSS, markup, or code from it.** The CSS, layout primitives, shaders, and 3D island geometry in this repository are original code written specifically for NYC 311 data.

---

## 1. Core Aesthetic Rules

1. **The window is a white sheet of paper (`#ffffff`).** There are no heavy grey dashboard sidebars or SaaS chrome boxes. The orthographic 3D borough islands sit directly on the white page; UI controls float at the edges like cut slips of heavy paper.
2. **Soft rounded cards and pills (approved 11 Dec 2026, replaces "sharp corners everywhere").** App panels are white cards with `28px` corners and a soft warm shadow; buttons, chips, toggles and the dock are full pills (`999px`); zoom and fit controls are dotted circles. Headings use large `Bricolage Grotesque` at weight 400 (e.g. the "Look here first" agency at `80px`), never small black uppercase label blocks. Data pages (Compare) also use hatched bars, dotted rings and soft paint blobs. The rounded styles live in `src/app/app.css`; `tokens.css` and the kit page keep their original sharp look as a reference. See the design canvas "City 311 Islands: panel drafts".
3. **Tabular numerals everywhere numbers appear.** Counts, per-100k rates, hours, open ages, and request IDs always set `font-variant-numeric: tabular-nums` so columns and live toggles never jitter.
4. **Canvas stays visible during inspection.** Clicking a finding slides up the **Request Proof Sheet** above the bottom dock or slides in a **Right Side Sheet** (`420px` max), keeping the islands in view for spatial context.

---

## 2. Design Tokens (`A-1.2`)

### 2.1 Surfaces, Ink & UI Accents

| Token | Value | Role |
|---|---|---|
| `--paper` | `#ffffff` | Full-bleed canvas background & primary page surface |
| `--card` | `#fbf8f2` | Warm off-white card surface for recessed notes, code/handoff blocks, table headers |
| `--panel` | `#ffffff` | Solid floating sheet surface |
| `--panel-glass` | `rgba(255, 255, 255, 0.95)` | Frosted floating HUD panel (`backdrop-filter: blur(6px)`) |
| `--ink` | `#2b2a27` | Primary charcoal-umber text, primary button fill, active selection |
| `--ink-2` | `#5d5a54` | Secondary labels, captions, timestamps, axis text |
| `--field` | `#8a867e` | Form input borders, quiet button borders, inactive control outlines |
| `--rule` | `rgba(43, 42, 39, 0.14)` | Hairline dividers, table row borders, card inset strokes |
| `--wash` | `rgba(43, 42, 39, 0.06)` | Hover fill on icon/dock buttons, subtle callout wash |
| `--clay` | `#d9623b` | Primary brand accent, focus ring (`2px solid`), active underline bar |
| `--rust` | `#a8411f` | Pressed/active dock tint, links, hover outline on 3D plots |
| `--clay-tint` | `rgba(217, 98, 59, 0.11)` | Active toggle / expanded dock button background |
| `--moss` | `#4f6a33` | Healthy / resolved badge, verified check state |
| `--gold` | `#f3b62a` | Caution / sampling-limit highlight, moderate aging |
| `--alarm` | `#a3261b` | Critical backlog alert, excluded/impossible data warning |

### 2.2 Data Scale: Agency Plot Health (`1.0` Healthy → `0.0` Neglected)

Used consistently across 3D agency plots, legend swatches, backlog bars, and status pills:

| Health Score | Tier Label | Surface / Foliage Hex | Accent / Trim Hex | Visual Meaning |
|---|---|---|---|---|
| `0.85 – 1.00` | **Caught up** | `#6cb350` (Leaf) | `#3f7f45` (Moss) | Few or zero open complaints; vibrant green growth |
| `0.65 – 0.84` | **Steady** | `#86b04e` (Olive) | `#4f6a33` (Deep Moss) | Small, recent open queue within normal pace |
| `0.40 – 0.64` | **Aging** | `#e0a020` (Mustard) | `#b87d14` (Ochre) | Noticeable open share or aging unresolved requests |
| `0.20 – 0.39` | **Backlogged** | `#d9623b` (Clay) | `#a8411f` (Rust) | High open count/share; wilting amber-orange foliage |
| `0.00 – 0.19` | **Escalate first** | `#c44536` (Brick Red) | `#6b4630` (Dry Soil) | Severe open backlog + ~120d old cases; dry weeds & bare soil |

### 2.3 Borough Identity Accents (5 Islands)

Each borough island's floating signpost tag and Compare bar carries a distinct gouache stripe:

| Borough | Token | Hex | Gouache Name |
|---|---|---|---|
| **BRONX** | `--boro-bronx` | `#d9623b` | Clay |
| **BROOKLYN** | `--boro-brooklyn` | `#2f6fbe` | Bay Blue |
| **MANHATTAN** | `--boro-manhattan` | `#e0a020` | Mustard Gold |
| **QUEENS** | `--boro-queens` | `#2aa585` | Jade |
| **STATEN ISLAND** | `--boro-staten` | `#4f6a33` | Moss Green |

### 2.4 3D Gouache Terrain Palette

| Surface | Hex | Usage |
|---|---|---|
| Meadow Lawn | `#bdd394` / `#9fcf62` | Top lawn surface of each borough island |
| Cut Earth Slab | `#e2d8c8` | Beveled cliff/board edge of floating island slab |
| Sandy Path | `#f2deac` | Grid paths dividing agency plots on an island |
| Raised Plank | `#dca865` | Wooden raised-bed frame around each agency plot |
| Tilled Bed Soil | `#6b4630` | Base soil visible inside open/neglected plots |
| Umber Line Ink | `#4a3528` | Crisp hand-ruled edge lines & plot selection rings |
| Sun Shadow Multiply | `#b3b5e0` | Cool violet shadow tint on faces turned away from the sun |

### 2.5 Typography

Loaded from Google Fonts (`Bricolage Grotesque` + `Instrument Sans`):

- **Display (`--font-display`):** `"Bricolage Grotesque", "Instrument Sans", system-ui, sans-serif`
  - App Title (`h1`): `650 21px/1.15`, `opsz 36`, `-0.01em`
  - Sheet / Drawer Heading (`h2`): `650 20px/1.2`, `opsz 32`
  - Hero Stat Tile Numeral: `650 30px/1`, `opsz 40`, `tabular-nums`
  - Inline Stat Numeral: `650 17px/1`, `opsz 24`, `tabular-nums`
- **Body & Controls (`--font-body`):** `"Instrument Sans", system-ui, -apple-system, sans-serif`
  - Base UI copy: `400 14.5px/1.45`
  - Buttons / Dock items / Tags: `600 14.5px/1`
  - Table cells & meta captions: `400 13.5px/1.35`, `tabular-nums`
  - Monospace IDs / Handoff text (`--font-mono`): `"JetBrains Mono", ui-monospace, Consolas, monospace` (`13px`)

### 2.6 Spacing, Elevation & Motion

- **Viewport gutters:** `--gutter: 16px` (respecting `safe-area-inset-*`).
- **Dock clearance:** Bottom sheets and side sheets stop at `bottom: 80px` so the floating dock is always reachable.
- **Paper shadow (`--shadow`):** `0 1px 0 rgba(43, 42, 39, 0.05), 0 6px 22px rgba(74, 60, 40, 0.13)`
- **Motion curves:**
  - Sheet / drawer entrance: `240ms cubic-bezier(0.2, 0.9, 0.2, 1)` (`translateY(24px)` or `translateX(24px)` + fade)
  - Button / tag hover: `160ms ease`
  - Island resize (GSAP) & camera fly-to: `650ms power3.inOut` (instant `0ms` when `prefers-reduced-motion: reduce` or **Pause motion** is toggled).

---

## 3. Island Art Direction (`A-1.3`)

- **Camera & Framing:** Fixed-angle **Orthographic camera** (~35° elevation, looking along `(-1, -0.9, -1)` normalized) over a pure `--paper` (`#ffffff`) background. Drag to pan, scroll/buttons to zoom, click island tag to focus, click "All 5 Boroughs" in dock to re-fit.
- **5 Borough Islands:** Placed in rough NYC geographic relation:
  - *Manhattan* (center-northwest), *Bronx* (northeast), *Queens* (east), *Brooklyn* (southeast), *Staten Island* (southwest).
  - Each island is an extruded rounded polygon slab (`cutEarth` `#e2d8c8` sides, `meadow` `#bdd394` top) scaled smoothly by the active size mode (`Raw count`, `Per 100k residents`, `Per 100k excl. NYPD`).
- **Agency Plots (`cells[]`):**
  - **Strict performance rule (`A-6.3`):** One raised wooden plot bed (`#dca865`) per `borough × agency` cell — **never one 3D mesh per complaint** (max ~70 plots total across all 5 islands, effortless 60fps even on 100k-row CSVs).
  - Plot footprint scales modestly with `cell.total`.
  - **How "Neglect" looks (`cell.health`):**
    - High health (`> 0.80`): Lush green shrubs/trees (`#6cb350`) with bright blooms, tidy soil covered.
    - Mid health (`0.40 – 0.80`): Patchy olive/mustard tufts (`#e0a020`), half bare soil (`#6b4630`), leaning stems.
    - Low health (`< 0.40`, backlogged): Bare dark soil (`#6b4630`), tangled dry rust/clay weeds & fallen branches (`#d9623b` / `#a8411f`), and an umber/clay highlight border around the bed when it belongs to the `lookFirst` agency!
- **On-Screen Legend:** Pinned compactly at bottom-left (`Caught up` → `Aging` → `Escalate first` 5-swatch bar + current island size mode explanation).
- **DOM Overlay Labels (`A-6.7`):** Projected from 3D world coordinates to `position: fixed` HTML `.tag` buttons (`transform: translate3d(...)`) — sharp white paper tags with a `3px` bottom borough-color bar, borough name, and open count.

---

## 4. Component Inventory (`A-1.4`)

1. **`.panel` (Floating Paper Sheet):** Frosted white background, `--shadow`, zero radius, optional `1px` inset `--rule`.
2. **`.dock-pill` (Bottom Navigation, approved option B):** A floating white pill centred at the bottom with one pill per page (dark when active, Data Check carries a count badge). It never hides: the proof drawer opens above it. *Original kit version:* **`.dock` & `.ib`:** `44px` tall touch targets, crisp dividers (`.sep`), active state in `--rust` on `--clay-tint`, and dark `--ink` primary CTA button (`.ib.cta`) with `inset 0 -3px 0 var(--clay)`.
3. **`.btn` (Buttons):** `.btn.primary` (`--ink` fill, white text), `.btn.accent` (`--clay` fill), `.btn.quiet` (`1px` inset `--field` border), `.btn.small` (`36px` height).
4. **`.seg` (Segmented Mode Toggle):** Sharp inline button strip for Borough Size Mode (`Raw` / `Per 100k` / `No NYPD`) and Backlog Ranking (`By open count` / `By open share`).
5. **`.look-card` ("Look Here First" Escalation Card):** Featured callout with `inset 3px 0 0 var(--clay)`, agency badge, headline, plain-English detail, and two actions: **Inspect 94 requests** + **Copy handoff**.
6. **`.stat-grid` & `.stat` (Editorial Stat Tiles):** Large `Bricolage Grotesque` tabular numerals + concise muted label, no heavy boxes.
7. **`.tag` & `.tag.isle` (3D Overlay Pins):** Clickable floating paper signs over islands and plots with `inset 0 -3px 0` color coding.
8. **`.drawer-bottom` (Request Proof Sheet):** Slides up above the dock (`height: clamp(290px, 46vh, 540px)`), sticky header with filter/sort pills, scrollable tabular request log (`still open · 122 d` pill for open rows).
9. **`.sheet-side` (Right Slide-In Sheet):** Fixed right (`width: min(440px, calc(100vw - 32px))`), hosts Compare, Data Check, Handoff Note, or File Loader.
10. **`.choice` (Square Checkbox / Radio Switch):** Custom `20×20px` square ink checkbox for Data Check include/exclude toggles (`D-19`).
11. **`.dropzone` (CSV File Drop Zone):** Dashed `--field` border on `--card` background, drag-over `--clay-tint` state, file stats & skipped-row summary.
12. **`.limits-strip` & `.toast` / `.tip`:** Honest scope strip ("4 partial days · midnight–9 AM · 57% NYPD · no street addresses"), dark `--ink` hover tooltip (`#tip`), and bottom copy confirmation toast (`#toast`).

---

## 5. Screen Layouts (`A-1.5`)

All 7 views live inside one unified spatial shell so transitions feel instantaneous during the 5-minute demo:

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ [Top-Left Sheet: Title + Source CSV + Open CSV]     [Top-Right: Size Toggle] │
│ [Look Here First Card: Parks · 94 open → Trace / Handoff]   [Data Check: 4]  │
│                                                                              │
│                                                                              │
│                    5 BOROUGH ISLANDS (Full-Bleed 3D Canvas)                  │
│             [Manhattan]        [Bronx]                                       │
│                                              [Queens]       ┌──────────────┐ │
│        [Staten Is.]            [Brooklyn]                   │ Right Side   │ │
│                                                             │ Sheet (.side)│ │
│                                                             │ Compare /    │ │
│ [Bottom-Left: Health Legend + Limits Strip]                 │ Data Check / │ │
│ ┌─────────────────────────────────────────────────────────┐ │ Handoff      │ │
│ │ Slide-Up Bottom Sheet: Request Proof Table (when open)  │ └──────────────┘ │
│ └─────────────────────────────────────────────────────────┘        [+]       │
│            [ All 5 | Backlogs | Compare | Data Check | Logs | Handoff ]  [-] │
└──────────────────────────────────────────────────────────────────────────────┘
```

1. **Load / CSV Drop (`A-5.2`):** Bundled sample auto-loads immediately on startup (zero blocking modal). Clicking **Open CSV** (or dragging a `.csv` anywhere onto the window) shows a paper drop-overlay & reports rows read + any malformed lines skipped.
2. **Morning Review — Default Home (`A-5.3`):** Top-left Title & **"Look here first"** card, top-right Borough Size Mode toggle (`Raw` · `Per 100k` · `Excl. NYPD`), bottom-left 5-tier Health Legend + dynamic Limits strip, center 5 Borough Islands, bottom floating Dock.
3. **Request Proof Drawer (`A-5.4`):** Slides up from bottom when clicking "Inspect requests" or any 3D agency plot. Lists the exact matching rows with `Request ID`, `Created`, `Agency`, `Problem`, `Borough`, `Status`, and `Age / Close time` (`still open · 122.0 d` highlighted in `--rust`).
4. **Handoff Note Sheet (`A-5.5`):** Right side sheet with a clean, editable/copyable plain-text escalation memo containing the agency name, `asOf` date assumption, top problem breakdown, sample request IDs, and one-line data scope caveat. One-click **Copy handoff note** triggers `#toast`.
5. **Compare Sheet (`A-5.6`):** Right side sheet (or wide split sheet) with zero-based SVG bar charts:
   - *Boroughs:* Raw counts (Brooklyn #1) vs. Per 100k (Bronx #1) vs. Per 100k without NYPD (Manhattan #1), with 2020 Census citation and a dynamic 1-sentence explanation.
   - *Agencies:* Open backlog by **Count** (Parks: 94) vs. by **Share** (TLC: 77%, min-size threshold noted).
6. **Data Check Sheet (`A-5.8`):** Lists file coverage, the `asOf` date assumption (`D-11`), and every `TrustIssue` (`closed-before-created`, `closed-same-second`, `status-date-mismatch`, `no-borough`, `skipped-row`) with square `.choice` include/exclude switches that live-recompute `Summary` and a **View rows** link that opens those exact IDs in the Request Proof Drawer.
7. **All Requests View (`A-5.9`):** Expands the bottom Request Drawer to full-height table mode (`80vh`) with Borough, Agency, Problem, and Open-only filters plus column sorting and pagination.
