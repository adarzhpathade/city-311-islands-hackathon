// Generates a 100,000-row CSV in the OS temp directory from data/requests.csv
// and times readRequests -> prepare -> analyze across 5 runs in Node.
// Usage: node scripts/perf-load.mjs

import {mkdirSync, readFileSync, rmSync, statSync, writeFileSync} from "node:fs";
import {registerHooks} from "node:module";
import {arch, cpus, platform, tmpdir, totalmem} from "node:os";
import {join} from "node:path";
import {performance} from "node:perf_hooks";

// Node 24 strips TypeScript from src/analysis.ts natively, but requires an explicit
// import attribute for its JSON fixture import unless supplied via a load hook.
registerHooks({
  load(url, context, nextLoad) {
    if (url.endsWith(".json") && context.importAttributes?.type !== "json") {
      return nextLoad(url, {
        ...context,
        importAttributes: {...context.importAttributes, type: "json"},
      });
    }
    return nextLoad(url, context);
  },
});

const {readRequests} = await import("../csv.js");
const {prepare} = await import("../counts.js");
const {analyze} = await import("../src/analysis.ts");

const TARGET_ROWS = 100_000;
const RUNS = 5;

function mulberry32(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function replaceFirstField(csvLine, newId) {
  const comma = csvLine.indexOf(",");
  if (comma === -1) return newId;
  return newId + csvLine.slice(comma);
}

const sourceUrl = new URL("../data/requests.csv", import.meta.url);
const sourceLines = readFileSync(sourceUrl, "utf8").trim().split(/\r?\n/);
const header = sourceLines[0];
const baseRows = sourceLines.slice(1).filter(Boolean);

const rand = mulberry32(20261211);
const generated = new Array(TARGET_ROWS + 1);
generated[0] = header;

// Shuffle baseRows in blocks and assign sequential unique IDs up to 100,000 rows.
const pool = [...baseRows];
let written = 0;
while (written < TARGET_ROWS) {
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const take = Math.min(pool.length, TARGET_ROWS - written);
  for (let i = 0; i < take; i++) {
    const id = String(100_000_000 + written);
    generated[written + 1] = replaceFirstField(pool[i], id);
    written++;
  }
}

const tempDir = join(tmpdir(), "city-311-islands-perf");
mkdirSync(tempDir, {recursive: true});
const tempCsv = join(tempDir, "requests-100k.csv");

try {
  writeFileSync(tempCsv, generated.join("\n") + "\n", "utf8");
  const sizeBytes = statSync(tempCsv).size;
  const csvText = readFileSync(tempCsv, "utf8");

  const results = [];
  for (let run = 1; run <= RUNS; run++) {
    const t0 = performance.now();
    const raw = readRequests(csvText);
    const t1 = performance.now();
    const prepared = prepare(raw);
    const t2 = performance.now();
    const summary = analyze(prepared, "requests-100k.csv");
    const t3 = performance.now();

    if (raw.length !== TARGET_ROWS || summary.source.rowsRead !== TARGET_ROWS) {
      throw new Error(`Expected ${TARGET_ROWS} rows, got raw=${raw.length}, summary=${summary.source.rowsRead}`);
    }

    results.push({
      run,
      readMs: t1 - t0,
      prepareMs: t2 - t1,
      analyzeMs: t3 - t2,
      totalMs: t3 - t0,
    });
  }

  const medRead = median(results.map(r => r.readMs));
  const medPrepare = median(results.map(r => r.prepareMs));
  const medAnalyze = median(results.map(r => r.analyzeMs));
  const medTotal = median(results.map(r => r.totalMs));

  const cpu = cpus()[0]?.model ?? "unknown";
  console.log(`Generated ${TARGET_ROWS.toLocaleString()} rows (${(sizeBytes / (1024 * 1024)).toFixed(2)} MiB) in ${tempCsv}`);
  console.log(`Machine: ${cpu} (${cpus().length} logical cores, ${(totalmem() / (1024 ** 3)).toFixed(1)} GiB RAM), ${platform()}-${arch()}, Node ${process.version}`);
  console.log("");
  for (const r of results) {
    console.log(
      `Run ${r.run}: total ${r.totalMs.toFixed(1)} ms ` +
      `(readRequests ${r.readMs.toFixed(1)} ms, prepare ${r.prepareMs.toFixed(1)} ms, analyze ${r.analyzeMs.toFixed(1)} ms)`,
    );
  }
  console.log("");
  console.log(`Median total: ${medTotal.toFixed(1)} ms`);
  console.log(`Median stages: readRequests=${medRead.toFixed(1)} ms, prepare=${medPrepare.toFixed(1)} ms, analyze=${medAnalyze.toFixed(1)} ms`);
} finally {
  rmSync(tempDir, {recursive: true, force: true});
}
