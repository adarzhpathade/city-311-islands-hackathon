// Counts the task checkboxes in ROADMAP.md and rewrites its progress block.
// Usage: npm run progress
import {readFileSync, writeFileSync} from "node:fs";

const file = new URL("../ROADMAP.md", import.meta.url);
const text = readFileSync(file, "utf8");
const people = {A: "🟦 Adarsh", K: "🟪 Khushi", B: "🟩 Both"};

const tasks = [];
let phase = "";
for (const line of text.split(/\r?\n/)) {
  const heading = /^## (Phase \d+: [^·]+)/.exec(line);
  if (heading) phase = heading[1].trim();
  const task = /^- \[( |x|X)\] \*\*([AKB])-(\d+)\.(\d+)\*\*/.exec(line);
  if (task) tasks.push({done: task[1] !== " ", owner: task[2], phase});
}

const bar = (done, total) => {
  const filled = total ? Math.round((done / total) * 10) : 0;
  return "█".repeat(filled) + "░".repeat(10 - filled);
};
const row = (label, list) => {
  const done = list.filter(t => t.done).length;
  const pct = list.length ? Math.round((done / list.length) * 100) : 0;
  return `| ${label} | ${done} / ${list.length} | ${bar(done, list.length)} ${pct}% |`;
};

const phases = [...new Set(tasks.map(t => t.phase))];
const block = [
  "| Person | Done | Progress |",
  "|---|---|---|",
  ...Object.entries(people).map(([key, label]) => row(label, tasks.filter(t => t.owner === key))),
  row("**Total**", tasks),
  "",
  "| Phase | Done | Progress |",
  "|---|---|---|",
  ...phases.map(p => row(p, tasks.filter(t => t.phase === p))),
  "",
  `_Updated ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC._`,
].join("\n");

const updated = text.replace(
  /<!-- progress:start -->[\s\S]*?<!-- progress:end -->/,
  `<!-- progress:start -->\n${block}\n<!-- progress:end -->`,
);
writeFileSync(file, updated);
console.log(block);
