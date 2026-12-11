import {getSql} from "../_lib/db.js";
import {defineVercelHandler, jsonResponse, parseJsonBody, validationErrorResponse} from "../_lib/http.js";
import {generatePin, hashPin} from "../_lib/pin.js";
import {
  checkAndRecordDuplicate,
  checkSubmissionRateLimit,
  clientKeyFromRequest,
  computeSubmissionFingerprint,
} from "../_lib/rateLimit.js";
import {CreateComplaintSchema} from "../_lib/schemas.js";

export default defineVercelHandler(async req => {
  if (req.method !== "POST") {
    return jsonResponse(405, {error: "Method not allowed. Use POST /api/complaints."});
  }

  const clientKey = clientKeyFromRequest(req);
  const rateError = checkSubmissionRateLimit(clientKey);
  if (rateError) {
    return jsonResponse(429, {error: rateError});
  }

  const parsedBody = await parseJsonBody(req);
  if (!parsedBody.ok) return parsedBody.response;

  const validated = CreateComplaintSchema.safeParse(parsedBody.data);
  if (!validated.success) {
    return validationErrorResponse(validated.error);
  }

  const data = validated.data;
  const fingerprint = computeSubmissionFingerprint(clientKey, data);
  const dupError = checkAndRecordDuplicate(fingerprint);
  if (dupError) {
    return jsonResponse(429, {error: dupError});
  }

  const sql = getSql();

  // Secondary DB-level duplicate guard across serverless instances within 30s
  const recentRows = await sql`
    SELECT ref
    FROM complaints
    WHERE complaint_type = ${data.complaintType}
      AND borough = ${data.borough}
      AND COALESCE(location_text, '') = ${data.locationText ?? ""}
      AND COALESCE(description, '') = ${data.description ?? ""}
      AND created_at >= now() - interval '30 seconds'
    LIMIT 1
  `;
  if (recentRows.length > 0) {
    return jsonResponse(429, {error: "This exact report was already received moments ago."});
  }

  const pin = generatePin();
  const pinHash = hashPin(pin);

  const inserted = await sql`
    INSERT INTO complaints (
      pin_hash,
      complaint_type,
      agency,
      borough,
      location_text,
      description,
      occurred_at,
      status,
      contact_name,
      contact,
      anonymous
    )
    VALUES (
      ${pinHash},
      ${data.complaintType},
      ${data.agency},
      ${data.borough},
      ${data.locationText},
      ${data.description},
      ${data.occurredAt},
      'received',
      ${data.contactName},
      ${data.contact},
      ${data.anonymous}
    )
    RETURNING id, ref, status, created_at
  `;

  const created = inserted[0];
  if (!created) {
    return jsonResponse(500, {error: "Could not save complaint."});
  }

  await sql`
    INSERT INTO complaint_events (complaint_id, status, note)
    VALUES (${created.id}, 'received', 'Complaint logged with City 311 citizen desk.')
  `;

  return jsonResponse(201, {
    ref: String(created.ref),
    pin,
    status: "received",
    createdAt:
      created.created_at instanceof Date
        ? created.created_at.toISOString()
        : String(created.created_at),
  });
});
