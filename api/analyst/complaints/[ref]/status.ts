import {getSql} from "../../../_lib/db.js";
import {
  defineVercelHandler,
  jsonResponse,
  parseJsonBody,
  validationErrorResponse,
  verifyAnalystKey,
} from "../../../_lib/http.js";
import {AnalystRefSchema, UpdateStatusSchema} from "../../../_lib/schemas.js";
import {mapComplaintEventRow, mapPublicComplaintRow} from "../../../_lib/serialize.js";

function extractRef(url: URL): string {
  const match = /^\/api\/analyst\/complaints\/([^/]+)\/status\/?$/.exec(url.pathname);
  return match ? decodeURIComponent(match[1]) : "";
}

export default defineVercelHandler(async req => {
  if (req.method !== "POST") {
    return jsonResponse(405, {
      error: "Method not allowed. Use POST /api/analyst/complaints/:ref/status.",
    });
  }

  const authError = verifyAnalystKey(req);
  if (authError) return authError;

  const url = new URL(req.url, "http://localhost");
  const refParsed = AnalystRefSchema.safeParse(extractRef(url));
  if (!refParsed.success) {
    return validationErrorResponse(refParsed.error);
  }

  const parsedBody = await parseJsonBody(req);
  if (!parsedBody.ok) return parsedBody.response;

  const bodyParsed = UpdateStatusSchema.safeParse(parsedBody.data);
  if (!bodyParsed.success) {
    return validationErrorResponse(bodyParsed.error);
  }

  const ref = refParsed.data;
  const {status, note} = bodyParsed.data;
  const sql = getSql();

  const updated = await sql`
    UPDATE complaints
    SET
      status = ${status},
      closed_at = CASE
        WHEN ${status} = 'closed' THEN COALESCE(closed_at, now())
        ELSE NULL
      END
    WHERE ref = ${ref}
    RETURNING
      id,
      ref,
      complaint_type,
      agency,
      borough,
      location_text,
      description,
      occurred_at,
      status,
      created_at,
      closed_at
  `;

  const row = updated[0];
  if (!row) {
    return jsonResponse(404, {error: `No complaint found with reference ${ref}.`});
  }

  const eventNote =
    note ??
    (status === "closed"
      ? "Department recorded closure for this request."
      : status === "with_department"
        ? "Assigned to department review queue."
        : "Complaint logged with City 311 citizen desk.");

  await sql`
    INSERT INTO complaint_events (complaint_id, status, note)
    VALUES (${row.id}, ${status}, ${eventNote})
  `;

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
