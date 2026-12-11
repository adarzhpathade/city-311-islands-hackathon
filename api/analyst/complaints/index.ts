import {getSql} from "../../_lib/db.js";
import {
  defineVercelHandler,
  jsonResponse,
  validationErrorResponse,
  verifyAnalystKey,
} from "../../_lib/http.js";
import {AnalystListQuerySchema} from "../../_lib/schemas.js";
import {mapPublicComplaintRow} from "../../_lib/serialize.js";

export default defineVercelHandler(async req => {
  if (req.method !== "GET") {
    return jsonResponse(405, {error: "Method not allowed. Use GET /api/analyst/complaints."});
  }

  const authError = verifyAnalystKey(req);
  if (authError) return authError;

  const url = new URL(req.url, "http://localhost");
  const validated = AnalystListQuerySchema.safeParse({
    since: url.searchParams.get("since"),
  });
  if (!validated.success) {
    return validationErrorResponse(validated.error);
  }

  const sql = getSql();
  const {since} = validated.data;

  const rows = since
    ? await sql`
        SELECT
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
        FROM complaints
        WHERE created_at >= ${since}
        ORDER BY created_at DESC
        LIMIT 100
      `
    : await sql`
        SELECT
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
        FROM complaints
        ORDER BY created_at DESC
        LIMIT 100
      `;

  return jsonResponse(200, {
    complaints: rows.map(mapPublicComplaintRow),
  });
});
