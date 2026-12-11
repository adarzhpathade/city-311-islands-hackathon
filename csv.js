function csvRecords(text) {
  const records = [];
  let record = [];
  let value = "";
  let inQuotes = false;
  let closedQuote = false;
  let recordError = null;
  let lineNumber = 1;
  let recordStartLine = 1;
  const input = text.replace(/^\uFEFF/, "");

  function finishValue() {
    record.push(value);
    value = "";
    closedQuote = false;
  }

  function finishRecord() {
    if (recordError) {
      records.push({fields: null, line: recordStartLine, error: recordError});
    } else {
      finishValue();
      if (record.some(field => field.trim())) {
        records.push({fields: record, line: recordStartLine, error: null});
      }
    }
    record = [];
    value = "";
    inQuotes = false;
    closedQuote = false;
    recordError = null;
  }

  for (let index = 0; index < input.length; index++) {
    const char = input[index];
    if (char !== "\n" && char !== "\r" &&
        record.length === 0 && value === "" && !inQuotes && !closedQuote && !recordError) {
      recordStartLine = lineNumber;
    }
    if (recordError) {
      if (char === "\n" || char === "\r") {
        if (char === "\r" && input[index + 1] === "\n") index++;
        lineNumber++;
        finishRecord();
      }
      continue;
    }
    if (inQuotes) {
      if (char !== '"') {
        if (char === "\n" || char === "\r") {
          if (char === "\r" && input[index + 1] === "\n") index++;
          lineNumber++;
          value += "\n";
        } else {
          value += char;
        }
      } else if (input[index + 1] === '"') {
        value += '"';
        index++;
      } else {
        inQuotes = false;
        closedQuote = true;
      }
      continue;
    }
    if (char === ",") {
      finishValue();
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && input[index + 1] === "\n") index++;
      lineNumber++;
      finishRecord();
    } else if (char === '"' && !value.trim() && !closedQuote) {
      value = "";
      inQuotes = true;
    } else if (closedQuote && (char === " " || char === "\t")) {
      continue;
    } else if (closedQuote || char === '"') {
      recordError = "A CSV field has an extra quote or text after a quote.";
    } else {
      let end = index + 1;
      while (end < input.length) {
        const next = input[end];
        if (next === "," || next === "\n" || next === "\r" || next === '"') break;
        end++;
      }
      value += input.slice(index, end);
      index = end - 1;
    }
  }
  if (inQuotes && !recordError) {
    recordError = "A quoted CSV field never ended.";
  }
  finishRecord();
  return records;
}

const columns = {
  id: ["unique key", "request id", "id"],
  created: ["created date", "created"],
  closed: ["closed date", "closed"],
  agency: ["agency", "agency code"],
  problem: ["problem", "complaint type"],
  borough: ["borough", "boro"],
  status: ["status"],
};

function normalizeHeader(name) {
  return name.trim().toLowerCase().replace(/[\s_-]+/g, " ");
}

function findColumnIndex(names, aliases) {
  for (const alias of aliases) {
    const position = names.indexOf(alias);
    if (position !== -1) return position;
  }
  return -1;
}

export const FIELD_NAMES = Object.keys(columns);

/** Where each field sits in the header. A columnMap entry (field -> header name) wins over the aliases. */
function locateColumns(names, columnMap) {
  return Object.fromEntries(Object.entries(columns).map(([field, aliases]) => {
    const wanted = columnMap?.[field];
    const position = wanted !== undefined
      ? names.indexOf(normalizeHeader(String(wanted)))
      : findColumnIndex(names, aliases);
    return [field, position];
  }));
}

/**
 * Reads the header, up to 3 non-empty sample values per column, and the fields the usual
 * column names cannot find. Used when a file's columns need matching by AI. Never throws
 * for a missing column; it lists them in `missing` instead.
 */
export function inspectColumns(text) {
  const [headerRecord, ...records] = csvRecords(text);
  if (!headerRecord) return {headers: [], samples: [], missing: [...FIELD_NAMES], found: {}};
  if (headerRecord.error) throw new Error(headerRecord.error);

  const headers = headerRecord.fields.map(name => name.trim());
  const names = headers.map(normalizeHeader);
  const samples = headers.map(() => []);
  const SAMPLE_LIMIT = 3;
  const SAMPLE_MAX_CHARS = 80;
  let filled = 0;
  for (const record of records) {
    if (filled === headers.length) break;
    if (record.error || record.fields.length !== headers.length) continue;
    for (let column = 0; column < headers.length; column++) {
      const value = record.fields[column].trim();
      if (!value || samples[column].length >= SAMPLE_LIMIT) continue;
      samples[column].push(value.slice(0, SAMPLE_MAX_CHARS));
      if (samples[column].length === SAMPLE_LIMIT) filled++;
    }
  }
  const located = locateColumns(names, null);
  const missing = FIELD_NAMES.filter(field => located[field] === -1);
  // Fields the usual names already found, with the header index each one uses.
  const found = Object.fromEntries(FIELD_NAMES.filter(field => located[field] !== -1).map(field => [field, located[field]]));
  return {headers, samples, missing, found};
}

export function readRequestsWithSkipped(text, columnMap) {
  const [headerRecord, ...records] = csvRecords(text);
  if (!headerRecord) return {rows: [], skipped: []};
  if (headerRecord.error) throw new Error(headerRecord.error);

  const header = headerRecord.fields;
  const names = header.map(normalizeHeader);
  const located = locateColumns(names, columnMap);
  const index = Object.fromEntries(Object.entries(columns).map(([field, aliases]) => {
    const position = located[field];
    if (position === -1) throw new Error("Missing column: " + aliases[0]);
    return [field, position];
  }));

  const {id, created, closed, agency, problem, borough, status} = index;
  const rows = [];
  const skipped = [];
  for (const record of records) {
    if (record.error) {
      skipped.push({line: record.line, reason: record.error});
      continue;
    }
    if (record.fields.length !== header.length) {
      skipped.push({
        line: record.line,
        reason: `Unexpected field count (expected ${header.length}, got ${record.fields.length}).`,
      });
      continue;
    }
    rows.push({
      id: record.fields[id].trim(),
      created: record.fields[created].trim(),
      closed: record.fields[closed].trim(),
      agency: record.fields[agency].trim(),
      problem: record.fields[problem].trim(),
      borough: record.fields[borough].trim(),
      status: record.fields[status].trim(),
    });
  }
  return {rows, skipped};
}

export function readRequests(text, onSkip) {
  const {rows, skipped} = readRequestsWithSkipped(text);
  if (typeof onSkip === "function") {
    for (const item of skipped) onSkip(item);
  }
  return rows;
}
