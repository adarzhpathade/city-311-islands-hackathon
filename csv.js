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
    } else if (char === '"' && !value && !closedQuote) {
      inQuotes = true;
    } else if (closedQuote || char === '"') {
      recordError = "A CSV field has an extra quote or text after a quote.";
    } else {
      value += char;
    }
  }
  if (inQuotes && !recordError) {
    recordError = "A quoted CSV field never ended.";
  }
  finishRecord();
  return records;
}

const columns = {
  id: ["unique key", "unique_key"],
  created: ["created date", "created_date"],
  closed: ["closed date", "closed_date"],
  agency: ["agency"],
  problem: ["problem", "complaint type", "complaint_type"],
  borough: ["borough"],
  status: ["status"],
};

export function readRequestsWithSkipped(text) {
  const [headerRecord, ...records] = csvRecords(text);
  if (!headerRecord) return {rows: [], skipped: []};
  if (headerRecord.error) throw new Error(headerRecord.error);

  const header = headerRecord.fields;
  const names = header.map(name => name.trim().toLowerCase());
  const index = Object.fromEntries(Object.entries(columns).map(([field, aliases]) => {
    const position = names.findIndex(name => aliases.includes(name));
    if (position === -1) throw new Error("Missing column: " + aliases[0]);
    return [field, position];
  }));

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
    rows.push(Object.fromEntries(Object.entries(index).map(([field, position]) => [
      field, record.fields[position].trim(),
    ])));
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
