import {getSql} from "../_lib/db.js";
import {defineVercelHandler, jsonResponse, validationErrorResponse} from "../_lib/http.js";
import {verifyPin} from "../_lib/pin.js";
import {LookupQuerySchema} from "../_lib/schemas.js";
import {mapComplaintEventRow, mapPublicComplaintRow} from "../_lib/serialize.js";

function extractRef(url: URL): string {
  const fromQuery = url.searchParams.get("ref");
  if (fromQuery) return fromQuery;
  const match = /^\/api\/complaints\/([^/]+)\/?$/.exec(url.pathname);
  return match ? decodeURIComponent(match[1]) : "";
}

export default defineVercelHandler(async req => {
  if (req.method !== "GET") {
    return jsonResponse(405, {error: "Method not allowed. Use GET /api/complaints/:ref."});
  }

  const url = new URL(req.url, "http://localhost");
  const validated = LookupQuerySchema.safeParse({
    ref: extractRef(url),
    pin: url.searchParams.get("pin") ?? "",
  });
  if (!validated.success) {
    return validationErrorResponse(validated.error);
  }

  const {ref, pin} = validated.data;
  const sql = getSql();

  // Explicitly select only public columns + pin_hash for verification (never contact PII).
  const rows = await sql`
    SELECT
      id,
      ref,
      pin_hash,
      complaint_type,
      agency,
      borough,
      location_text,
      description,
      occurred_at,
      status,
      created_at,
      closed_at
    FROM complaints
    WHERE ref = ${ref}
    LIMIT 1
  `;

  const row = rows[0];
  if (!row) {
    return jsonResponse(404, {error: `No complaint found with reference ${ref}.`});
  }

  if (!verifyPin(pin, String(row.pin_hash))) {
    return jsonResponse(403, {error: "Invalid reference number or tracking PIN."});
  }

  const eventRows = await sql`
    SELECT status, note, at
    FROM complaint_events
    WHERE complaint_id = ${row.id}
    ORDER BY at ASC, id ASC
  `;

  return jsonResponse(200, {
    ...mapPublicComplaintRow(row),
    events: eventRows.map(mapComplaintEventRow),
  });
});
