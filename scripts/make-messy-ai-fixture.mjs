// Builds fixtures/messy-ai/renamed-columns.csv from data/requests.csv, for the AI column and
// value matching demo. Row IDs and dates are the real ones from the sample. Only the headers,
// their order, and the spellings of borough / agency / status are changed on purpose.
// Run: node scripts/make-messy-ai-fixture.mjs
import {readFileSync, writeFileSync, mkdirSync} from "node:fs";
import {dirname, resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {readRequestsWithSkipped} from "../csv.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = resolve(root, "data/requests.csv");
const target = resolve(root, "fixtures/messy-ai/renamed-columns.csv");

const KNOWN_AGENCY_CODES = new Set([
  "DCWP", "DEP", "DHS", "DOB", "DOE", "DOHMH", "DOT", "DPR", "DSNY", "EDC", "HPD", "NYPD", "OTI", "TLC",
]);
const BOROUGHS = new Set(["BRONX", "BROOKLYN", "MANHATTAN", "QUEENS", "STATEN ISLAND"]);

// Headers are renamed and the columns shuffled. Keys are the real field names.
const HEADERS = {
  borough: "Area",
  id: "Ticket No",
  problem: "Issue",
  status: "State",
  agency: "Dept",
  closed: "Resolved On",
  created: "Opened On",
};
const COLUMN_ORDER = ["borough", "id", "problem", "status", "agency", "closed", "created"];

const BOROUGH_SPELLINGS = {
  BROOKLYN: ["BKLYN", "Kings County", "Brooklyn"],
  BRONX: ["Bx", "Bronx", "Bronx"],
  "STATEN ISLAND": ["S.I.", "Staten Island", "Staten Island"],
  MANHATTAN: ["Manhattan ", "Manhattan", "Manhattan"],
  QUEENS: ["Queens", "Queens", "Queens"],
};

const AGENCY_FULL_NAMES = {
  DCWP: "Dept of Consumer and Worker Protection",
  DEP: "Dept of Environmental Protection",
  DHS: "Dept of Homeless Services",
  DOB: "Dept of Buildings",
  DOHMH: "Health Dept",
  DOT: "Dept of Transportation",
  DPR: "Dept of Parks & Recreation",
  DSNY: "Dept of Sanitation",
  EDC: "Economic Development Corporation",
  HPD: "Housing Preservation & Development",
  NYPD: "Police Department",
  OTI: "Office of Technology & Innovation",
  TLC: "Taxi & Limousine Commission",
};

function quote(value) {
  return /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

const {rows} = readRequestsWithSkipped(readFileSync(source, "utf8"));

// Every 16th sample row, kept only when its borough and agency the rules already understand,
// so the renamed file can be checked against the original rows department by department.
const picked = rows
  .filter((_, index) => index % 16 === 0)
  .filter(row => KNOWN_AGENCY_CODES.has(row.agency) && BOROUGHS.has(row.borough.toUpperCase()));

const lines = [COLUMN_ORDER.map(field => HEADERS[field]).join(",")];
picked.forEach((row, index) => {
  const borough = row.borough.toUpperCase();
  const spellings = BOROUGH_SPELLINGS[borough];
  const boroughText = spellings ? spellings[index % spellings.length] : row.borough;

  const agencyText = index % 3 === 0 ? AGENCY_FULL_NAMES[row.agency] : row.agency;

  let statusText = row.status;
  if (row.status === "Closed") statusText = index % 2 === 0 ? "Closed - Resolved" : "Closed";
  if (row.status === "Open" && index % 5 === 0) statusText = "In Progress";

  const values = {
    borough: boroughText,
    id: row.id,
    problem: row.problem,
    status: statusText,
    agency: agencyText,
    closed: row.closed,
    created: row.created,
  };
  lines.push(COLUMN_ORDER.map(field => quote(values[field])).join(","));
});

mkdirSync(dirname(target), {recursive: true});
writeFileSync(target, lines.join("\n") + "\n", "utf8");
console.log(`Wrote ${picked.length} rows to ${target}`);
