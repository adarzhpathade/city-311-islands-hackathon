# Island & Load Performance (A-6.8)

Benchmark of the CSV load pipeline (`readRequests` → `prepare` → `analyze`) on a 100,000-row dataset generated from `data/requests.csv`, plus notes on 3D vs. fallback rendering cost.

## 1. 100,000-Row Load Benchmark

Generated via [`scripts/perf-load.mjs`](../scripts/perf-load.mjs), which shuffles and duplicates the 8,000 real rows from [`data/requests.csv`](../data/requests.csv) with sequential unique request IDs (`100000000`–`100099999`) into the OS temp directory (`8.88 MiB`, 7 columns), then times 5 consecutive in-memory runs of `readRequests(csvText)` → `prepare(rows)` → `analyze(prepared, sourceName)`.

### Machine Notes

- **CPU:** 12th Gen Intel(R) Core(TM) i5-12450HX (12 logical cores)
- **Memory:** 15.7 GiB RAM
- **OS / Runtime:** `win32-x64`, Node `v24.15.0`
- **Dataset:** 100,000 rows (`8.88 MiB`, 7 columns matching `data/requests.csv`)

### Measured Timings (5 Runs)

| Run | `readRequests` (ms) | `prepare` (ms) | `analyze` (ms) | Total (ms) |
|---|---:|---:|---:|---:|
| 1 | 509.9 | 412.9 | 0.4 | 923.3 |
| 2 | 456.5 | 390.7 | 0.3 | 847.5 |
| 3 | 534.7 | 242.5 | 0.2 | 777.3 |
| 4 | 293.6 | 234.9 | 0.1 | 528.7 |
| 5 | 325.1 | 265.8 | 0.2 | 591.1 |
| **Median** | **456.5** | **265.8** | **0.2** | **777.3** |

## 2. Interpretation & Caveats

1. **Under the 2 s threshold today:** Median total time is **777.3 ms** (and **528–591 ms** after V8 JIT warm-up), well below `2,000 ms`.
2. **`analyze()` is currently a mock:** [`src/analysis.ts`](../src/analysis.ts) still clones `fixtures/summary.sample.json` (`0.2 ms` median) instead of aggregating all 100,000 rows. When the real Phase 4 `analyze()` is implemented, expect an additional linear scan + per-agency/cell median sort (typically ~50–150 ms for 100k rows).
3. **Wider raw NYC Open Data files:** Full NYC Open Data exports have 40+ columns rather than 7. At 100,000 rows, character-by-character CSV scanning in `csvRecords()` (`csv.js`) scales linearly with byte size (~5–6× wider files can push `readRequests` past 2 s on mid-range laptops).
4. **3D scene scaling is decoupled from row count:** The 3D islands (`src/islands/gouacheScene.ts`) build one lot per `borough × agency` cell (~70 lots max across all 5 boroughs), never one mesh per request row. Likewise, [`IslandFallback`](../src/app/IslandFallback.tsx) renders one button row per cell. Rendering cost stays constant from 8k to 100k+ rows.

## 3. Recommendation

- **Now (7-column sample / up to ~100k rows on modern laptops):** No Web Worker is strictly required for throughput — `777.3 ms` is comfortably under 2 s.
- **When A-5.2 (CSV upload/drop) and K-3.2 (40-column raw exports) land:** Move `readRequests` → `prepare` → `analyze` into a dedicated **module Web Worker** (`new Worker(..., { type: "module" })`). Even when total runtime is ~0.8–1.5 s, running it off the main thread avoids blocking UI paint, drag-and-drop dropzone feedback, and motion on slower machines or wide 40-column files.
- **Zero-copy / quick win if needed later:** If `csv.js` ever exceeds 2 s on 40-column files, scanning by `indexOf` for commas/newlines on unquoted lines (falling back to the character state machine only when `"` appears) typically cuts `readRequests` time by 3–5× without changing output.
