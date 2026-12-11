import {afterEach, beforeEach, describe, expect, it} from "vitest";
import {setSqlForTests, type SqlRow, type SqlTag} from "../api/_lib/db";
import {generatePin, hashPin, PIN_ALPHABET, verifyPin} from "../api/_lib/pin";
import {resetRateLimitsForTests} from "../api/_lib/rateLimit";
import {CreateComplaintSchema, LookupQuerySchema} from "../api/_lib/schemas";
import complaintsIndexHandler from "../api/complaints/index";
import complaintByRefHandler from "../api/complaints/[ref]";
import analystListHandler from "../api/analyst/complaints/index";
import analystStatusHandler from "../api/analyst/complaints/[ref]/status";

interface StoredComplaint extends SqlRow {
  id: string;
  ref: string;
  pin_hash: string;
  complaint_type: string;
  agency: string;
  borough: string;
  location_text: string | null;
  description: string | null;
  occurred_at: string | null;
  status: string;
  created_at: string;
  closed_at: string | null;
  contact_name: string | null;
  contact: string | null;
  anonymous: boolean;
}

interface StoredEvent extends SqlRow {
  id: number;
  complaint_id: string;
  status: string;
  note: string | null;
  at: string;
}

function createMockSql() {
  const complaints: StoredComplaint[] = [];
  const events: StoredEvent[] = [];
  let seq = 0;

  const mockSql: SqlTag = async (strings, ...values) => {
    const query = strings.join("?").replace(/\s+/g, " ").trim();

    if (query.startsWith("SELECT ref FROM complaints WHERE complaint_type =")) {
      const [complaintType, borough, locationText, description] = values as string[];
      return complaints
        .filter(
          c =>
            c.complaint_type === complaintType &&
            c.borough === borough &&
            (c.location_text ?? "") === locationText &&
            (c.description ?? "") === description,
        )
        .slice(0, 1)
        .map(c => ({ref: c.ref}));
    }

    if (query.startsWith("INSERT INTO complaints")) {
      seq += 1;
      const ref = `C-2026-${String(seq).padStart(4, "0")}`;
      const id = `00000000-0000-4000-8000-${String(seq).padStart(12, "0")}`;
      const [
        pinHash,
        complaintType,
        agency,
        borough,
        locationText,
        description,
        occurredAt,
        contactName,
        contact,
        anonymous,
      ] = values;
      const row: StoredComplaint = {
        id,
        ref,
        pin_hash: String(pinHash),
        complaint_type: String(complaintType),
        agency: String(agency),
        borough: String(borough),
        location_text: locationText != null ? String(locationText) : null,
        description: description != null ? String(description) : null,
        occurred_at: occurredAt != null ? String(occurredAt) : null,
        status: "received",
        created_at: new Date(Date.UTC(2026, 11, 11, 10, seq, 0)).toISOString(),
        closed_at: null,
        contact_name: contactName != null ? String(contactName) : null,
        contact: contact != null ? String(contact) : null,
        anonymous: Boolean(anonymous),
      };
      complaints.push(row);
      return [{id: row.id, ref: row.ref, status: row.status, created_at: row.created_at}];
    }

    if (query.startsWith("INSERT INTO complaint_events")) {
      const complaintId = String(values[0]);
      const status = values.length >= 2 ? String(values[1]) : "received";
      const note =
        values.length >= 3 && values[2] != null
          ? String(values[2])
          : "Complaint logged with City 311 citizen desk.";
      events.push({
        id: events.length + 1,
        complaint_id: complaintId,
        status,
        note,
        at: new Date(Date.UTC(2026, 11, 11, 10, events.length + 1, 0)).toISOString(),
      });
      return [];
    }

    if (query.includes("FROM complaints WHERE ref =") && !query.startsWith("UPDATE")) {
      const ref = String(values[0]);
      const found = complaints.find(c => c.ref === ref);
      if (!found) return [];
      // Mirror explicit column projection (no contact_name, contact, anonymous)
      return [
        {
          id: found.id,
          ref: found.ref,
          pin_hash: found.pin_hash,
          complaint_type: found.complaint_type,
          agency: found.agency,
          borough: found.borough,
          location_text: found.location_text,
          description: found.description,
          occurred_at: found.occurred_at,
          status: found.status,
          created_at: found.created_at,
          closed_at: found.closed_at,
        },
      ];
    }

    if (query.includes("FROM complaint_events WHERE complaint_id =")) {
      const complaintId = String(values[0]);
      return events
        .filter(e => e.complaint_id === complaintId)
        .map(e => ({status: e.status, note: e.note, at: e.at}));
    }

    if (query.includes("FROM complaints") && query.includes("ORDER BY created_at DESC")) {
      const hasSince = query.includes("WHERE created_at >=");
      const sinceMs = hasSince ? Date.parse(String(values[0])) : null;
      return [...complaints]
        .filter(c => (sinceMs === null ? true : Date.parse(c.created_at) >= sinceMs))
        .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
        .map(c => ({
          ref: c.ref,
          complaint_type: c.complaint_type,
          agency: c.agency,
          borough: c.borough,
          location_text: c.location_text,
          description: c.description,
          occurred_at: c.occurred_at,
          status: c.status,
          created_at: c.created_at,
          closed_at: c.closed_at,
        }));
    }

    if (query.startsWith("UPDATE complaints SET")) {
      const [status, _statusCheck, ref] = values as [string, string, string];
      const found = complaints.find(c => c.ref === ref);
      if (!found) return [];
      found.status = status;
      found.closed_at =
        status === "closed" ? (found.closed_at ?? "2026-12-11T12:00:00.000Z") : null;
      return [
        {
          id: found.id,
          ref: found.ref,
          complaint_type: found.complaint_type,
          agency: found.agency,
          borough: found.borough,
          location_text: found.location_text,
          description: found.description,
          occurred_at: found.occurred_at,
          status: found.status,
          created_at: found.created_at,
          closed_at: found.closed_at,
        },
      ];
    }

    throw new Error(`Unhandled mock SQL query: ${query}`);
  };

  return {mockSql, complaints, events};
}

describe("citizen PIN and validation helpers", () => {
  it("generates 6-char unambiguous PINs and verifies scrypt hashes", () => {
    const pin = generatePin();
    expect(pin).toHaveLength(6);
    for (const ch of pin) {
      expect(PIN_ALPHABET).toContain(ch);
    }

    const hash = hashPin(pin);
    expect(hash.startsWith("scrypt$")).toBe(true);
    expect(hash).not.toContain(pin);
    expect(verifyPin(pin.toLowerCase(), hash)).toBe(true);
    expect(verifyPin("WRONG1", hash)).toBe(false);
  });

  it("validates complaint payload, strips contact when anonymous, and rejects invalid inputs", () => {
    const anonParsed = CreateComplaintSchema.parse({
      complaintType: "Overgrown Tree/Branches",
      agency: "dpr",
      borough: "Not sure",
      description: "Branches blocking street sign",
      anonymous: true,
      contactName: "Resident Name",
      contact: "resident@example.com",
    });
    expect(anonParsed.agency).toBe("DPR");
    expect(anonParsed.borough).toBe("UNSPECIFIED");
    expect(anonParsed.contactName).toBeNull();
    expect(anonParsed.contact).toBeNull();

    const tooLong = CreateComplaintSchema.safeParse({
      complaintType: "Noise",
      agency: "NYPD",
      borough: "QUEENS",
      description: "x".repeat(501),
      anonymous: true,
    });
    expect(tooLong.success).toBe(false);

    const badAgency = CreateComplaintSchema.safeParse({
      complaintType: "Noise",
      agency: "FAKE_DEPT",
      borough: "QUEENS",
      anonymous: true,
    });
    expect(badAgency.success).toBe(false);

    expect(LookupQuerySchema.safeParse({ref: "c-2026-0001", pin: "k7m4p9"}).success).toBe(true);
    expect(LookupQuerySchema.safeParse({ref: "BAD-1", pin: "K7M4P9"}).success).toBe(false);
  });
});

describe("citizen and analyst API handlers (mocked sql)", () => {
  const originalAnalystKey = process.env.ANALYST_KEY;

  beforeEach(() => {
    process.env.ANALYST_KEY = "test-analyst-secret";
    resetRateLimitsForTests();
  });

  afterEach(() => {
    setSqlForTests(null);
    if (originalAnalystKey === undefined) delete process.env.ANALYST_KEY;
    else process.env.ANALYST_KEY = originalAnalystKey;
  });

  it("completes the full citizen-to-analyst-to-citizen lifecycle without exposing contact PII or pin_hash", async () => {
    const {mockSql, complaints} = createMockSql();
    setSqlForTests(mockSql);

    // 1. Citizen files a complaint with contact details
    const createReq = new Request("http://localhost/api/complaints", {
      method: "POST",
      headers: {"Content-Type": "application/json", "x-forwarded-for": "10.0.0.1"},
      body: JSON.stringify({
        complaintType: "Overgrown Tree/Branches",
        agency: "DPR",
        borough: "QUEENS",
        locationText: "30th Ave & Steinway St",
        description: "Low branch over crosswalk.",
        anonymous: false,
        contactName: "Private Citizen",
        contact: "555-0199",
      }),
    });
    const createRes = await complaintsIndexHandler(createReq);
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as {ref: string; pin: string; status: string};
    expect(created.ref).toBe("C-2026-0001");
    expect(created.pin).toHaveLength(6);
    expect(created.status).toBe("received");

    // Stored hash must not be plaintext PIN
    expect(complaints[0]?.pin_hash).not.toBe(created.pin);
    expect(complaints[0]?.pin_hash.startsWith("scrypt$")).toBe(true);

    // 2. Duplicate rapid submission is rejected
    const dupRes = await complaintsIndexHandler(
      new Request("http://localhost/api/complaints", {
        method: "POST",
        headers: {"Content-Type": "application/json", "x-forwarded-for": "10.0.0.1"},
        body: JSON.stringify({
          complaintType: "Overgrown Tree/Branches",
          agency: "DPR",
          borough: "QUEENS",
          locationText: "30th Ave & Steinway St",
          description: "Low branch over crosswalk.",
          anonymous: true,
        }),
      }),
    );
    expect(dupRes.status).toBe(429);

    // 3. Citizen lookup rejects wrong PIN and returns public timeline on right PIN
    const badPinRes = await complaintByRefHandler(
      new Request(`http://localhost/api/complaints/${created.ref}?pin=ZZZZZZ`),
    );
    expect(badPinRes.status).toBe(403);

    const lookupRes = await complaintByRefHandler(
      new Request(`http://localhost/api/complaints/${created.ref}?pin=${created.pin}`),
    );
    expect(lookupRes.status).toBe(200);
    const timeline = (await lookupRes.json()) as Record<string, unknown>;
    expect(timeline.ref).toBe("C-2026-0001");
    expect(timeline.status).toBe("received");
    expect(Array.isArray(timeline.events)).toBe(true);
    expect(timeline).not.toHaveProperty("contact");
    expect(timeline).not.toHaveProperty("contactName");
    expect(timeline).not.toHaveProperty("contact_name");
    expect(timeline).not.toHaveProperty("pin_hash");
    expect(JSON.stringify(timeline)).not.toContain("Private Citizen");
    expect(JSON.stringify(timeline)).not.toContain("555-0199");

    // 4. Analyst list rejects missing/wrong key and succeeds with valid key
    const unauthList = await analystListHandler(
      new Request("http://localhost/api/analyst/complaints"),
    );
    expect(unauthList.status).toBe(401);

    const authList = await analystListHandler(
      new Request("http://localhost/api/analyst/complaints", {
        headers: {"x-analyst-key": "test-analyst-secret"},
      }),
    );
    expect(authList.status).toBe(200);
    const listBody = (await authList.json()) as {complaints: Array<Record<string, unknown>>};
    expect(listBody.complaints).toHaveLength(1);
    expect(JSON.stringify(listBody)).not.toContain("Private Citizen");

    // 5. Analyst moves complaint to with_department, then closed
    const unauthStatus = await analystStatusHandler(
      new Request(`http://localhost/api/analyst/complaints/${created.ref}/status`, {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify({status: "closed"}),
      }),
    );
    expect(unauthStatus.status).toBe(401);

    const stepRes = await analystStatusHandler(
      new Request(`http://localhost/api/analyst/complaints/${created.ref}/status`, {
        method: "POST",
        headers: {"Content-Type": "application/json", "x-analyst-key": "test-analyst-secret"},
        body: JSON.stringify({status: "with_department", note: "Routed to Forestry"}),
      }),
    );
    expect(stepRes.status).toBe(200);

    const closeRes = await analystStatusHandler(
      new Request(`http://localhost/api/analyst/complaints/${created.ref}/status`, {
        method: "POST",
        headers: {"Content-Type": "application/json", "x-analyst-key": "test-analyst-secret"},
        body: JSON.stringify({status: "closed", note: "Branches trimmed"}),
      }),
    );
    expect(closeRes.status).toBe(200);

    // 6. Citizen tracks again and sees Closed with 3 events
    const afterCloseRes = await complaintByRefHandler(
      new Request(`http://localhost/api/complaints/${created.ref}?pin=${created.pin}`),
    );
    expect(afterCloseRes.status).toBe(200);
    const closedTimeline = (await afterCloseRes.json()) as {
      status: string;
      closedAt: string | null;
      events: Array<{status: string; note: string | null}>;
    };
    expect(closedTimeline.status).toBe("closed");
    expect(closedTimeline.closedAt).toBeTruthy();
    expect(closedTimeline.events.map(e => e.status)).toEqual([
      "received",
      "with_department",
      "closed",
    ]);
  });

  it("rejects oversized JSON payloads and invalid query parameters with 413 / 400", async () => {
    const {mockSql} = createMockSql();
    setSqlForTests(mockSql);

    const huge = await complaintsIndexHandler(
      new Request("http://localhost/api/complaints", {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify({description: "a".repeat(17_000)}),
      }),
    );
    expect(huge.status).toBe(413);

    const badSince = await analystListHandler(
      new Request("http://localhost/api/analyst/complaints?since=not-a-date", {
        headers: {"x-analyst-key": "test-analyst-secret"},
      }),
    );
    expect(badSince.status).toBe(400);

    const missingPin = await complaintByRefHandler(
      new Request("http://localhost/api/complaints/C-2026-0001"),
    );
    expect(missingPin.status).toBe(400);
  });
});
