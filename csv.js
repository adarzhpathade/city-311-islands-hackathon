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

export function readRequestsWithSkipped(text) {
  const [headerRecord, ...records] = csvRecords(text);
  if (!headerRecord) return {rows: [], skipped: []};
  if (headerRecord.error) throw new Error(headerRecord.error);

  const header = headerRecord.fields;
  const names = header.map(normalizeHeader);
  const index = Object.fromEntries(Object.entries(columns).map(([field, aliases]) => {
    const position = findColumnIndex(names, aliases);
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
