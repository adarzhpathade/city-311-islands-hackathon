const hour = 3600000;

function clock(year, month, day, hours, minutes, seconds, ms = 0) {
  const value = new Date(Date.UTC(year, month - 1, day, hours, minutes, seconds, ms));
  if (value.getUTCFullYear() !== year || value.getUTCMonth() !== month - 1 ||
      value.getUTCDate() !== day || hours > 23 || minutes > 59 || seconds > 59) {
    return null;
  }
  return value.getTime();
}

function parseOffsetMs(tz) {
  if (!tz || tz.toUpperCase() === "Z") return 0;
  const match = /^([+-])(\d{2}):?(\d{2})$/.exec(tz);
  if (!match) return null;
  const [, signText, hh, mm] = match;
  const offH = Number(hh);
  const offM = Number(mm);
  if (offH > 23 || offM > 59) return null;
  const sign = signText === "-" ? -1 : 1;
  return sign * (offH * 60 + offM) * 60000;
}

function timestamp(text) {
  const trimmed = (text || "").trim();
  if (!trimmed) return null;

  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?(Z|[+-]\d{2}:?\d{2})?)?$/i.exec(trimmed);
  if (iso) {
    const [, y, mo, d, h, m, s, msText, tz] = iso;
    const ms = msText ? Number(msText.padEnd(3, "0").slice(0, 3)) : 0;
    const base = clock(Number(y), Number(mo), Number(d), Number(h || 0), Number(m || 0), Number(s || 0), ms);
    if (base === null) return null;
    const offset = parseOffsetMs(tz);
    return offset === null ? null : base - offset;
  }

  const parts = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*([AP]M))?)?$/i.exec(trimmed);
  if (!parts) return null;
  const [, month, day, year, h, m, s, period] = parts;
  let hours = Number(h || 0);
  if (period) {
    if (hours < 1 || hours > 12) return null;
    hours = hours % 12 + (period.toUpperCase() === "PM" ? 12 : 0);
  }
  return clock(Number(year), Number(month), Number(day), hours, Number(m || 0), Number(s || 0));
}

export const NO_BOROUGH = "No borough given";
const MISSING_BOROUGHS = new Set(["", "UNSPECIFIED", "UNKNOWN", "NONE", "N/A", "NA", "NO BOROUGH GIVEN"]);

export function normalizeBorough(value) {
  const cleaned = (value || "").trim().toUpperCase();
  return MISSING_BOROUGHS.has(cleaned) ? NO_BOROUGH : cleaned;
}

function classifyCloseTime(start, end) {
  if (start === null || end === null) return null;
  if (end < start) return "closed-before-created";
  if (end === start) return "closed-same-second";
  return null;
}

function hasStatusDateMismatch(row) {
  const hasClosedDate = (row.closed || "").trim() !== "";
  const statusIsClosed = (row.status || "").trim().toLowerCase() === "closed";
  return hasClosedDate !== statusIsClosed;
}

export function prepare(rows) {
  return rows.map(row => {
    const start = timestamp(row.created);
    const end = timestamp(row.closed);
    const closeIssue = classifyCloseTime(start, end);
    return {
      ...row,
      borough: normalizeBorough(row.borough),
      createdStamp: start,
      day: start === null ? "" : new Date(start).toISOString().slice(0, 10),
      elapsed: start === null || end === null || end <= start ? null : (end - start) / hour,
      closeIssue,
      statusMismatch: hasStatusDateMismatch(row),
    };
  });
}

export function closeTimeIssues(rows) {
  const closedBeforeCreated = [];
  const closedSameSecond = [];
  for (const row of rows) {
    const issue = "closeIssue" in row
      ? row.closeIssue
      : classifyCloseTime(timestamp(row.created), timestamp(row.closed));
    if (issue === "closed-before-created") closedBeforeCreated.push(row.id);
    else if (issue === "closed-same-second") closedSameSecond.push(row.id);
  }
  return {closedBeforeCreated, closedSameSecond};
}

export function statusDateMismatchIds(rows) {
  return rows
    .filter(row => ("statusMismatch" in row ? row.statusMismatch : hasStatusDateMismatch(row)))
    .map(row => row.id);
}

export function distinct(rows, field) {
  return [...new Set(rows.map(row => row[field]).filter(Boolean))]
    .sort((left, right) => left.localeCompare(right));
}

function countBy(rows, field) {
  const counts = new Map();
  for (const row of rows) {
    const value = row[field];
    if (value) counts.set(value, (counts.get(value) || 0) + 1);
  }
  return [...counts.entries()];
}

export function daily(rows) {
  return countBy(rows, "day").sort(([left], [right]) => left.localeCompare(right));
}

export function byBorough(rows) {
  return countBy(rows.filter(row => row.borough && row.borough !== NO_BOROUGH), "borough")
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

export function noBoroughIds(rows) {
  return rows.filter(row => normalizeBorough(row.borough) === NO_BOROUGH).map(row => row.id);
}

export function per100k(count, borough, populations) {
  const key = normalizeBorough(borough);
  if (key === NO_BOROUGH) return null;
  const population = populations?.[key];
  if (!Number.isFinite(population) || population <= 0) return null;
  return (count / population) * 100000;
}

export function meanElapsed(rows) {
  const times = rows.map(row => row.elapsed).filter(Number.isFinite);
  if (!times.length) return null;
  return times.reduce((sum, time) => sum + time, 0) / times.length;
}

export function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

export {timestamp as parseTimestamp};

export function medianElapsedByAgency(rows) {
  const byAgency = new Map();
  for (const row of rows) {
    if (!row.agency) continue;
    if (!byAgency.has(row.agency)) byAgency.set(row.agency, []);
    if (Number.isFinite(row.elapsed)) byAgency.get(row.agency).push(row.elapsed);
  }
  return [...byAgency.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([agency, times]) => [agency, median(times)]);
}
