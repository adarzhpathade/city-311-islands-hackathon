import type {SqlRow} from "./db.js";
import type {ComplaintStatus} from "./schemas.js";

export interface PublicComplaintRecord {
  ref: string;
  complaintType: string;
  agency: string;
  borough: string;
  locationText: string | null;
  description: string | null;
  occurredAt: string | null;
  status: ComplaintStatus;
  createdAt: string;
  closedAt: string | null;
}

export interface ComplaintEventRecord {
  status: ComplaintStatus;
  note: string | null;
  at: string;
}

export interface PublicComplaintTimeline extends PublicComplaintRecord {
  events: ComplaintEventRecord[];
}

function toIsoOrNull(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (value instanceof Date) return value.toISOString();
  const parsed = Date.parse(String(value));
  return Number.isNaN(parsed) ? String(value) : new Date(parsed).toISOString();
}

export function mapPublicComplaintRow(row: SqlRow): PublicComplaintRecord {
  return {
    ref: String(row.ref),
    complaintType: String(row.complaint_type),
    agency: String(row.agency),
    borough: String(row.borough),
    locationText: row.location_text != null ? String(row.location_text) : null,
    description: row.description != null ? String(row.description) : null,
    occurredAt: toIsoOrNull(row.occurred_at),
    status: String(row.status) as ComplaintStatus,
    createdAt: toIsoOrNull(row.created_at) ?? new Date().toISOString(),
    closedAt: toIsoOrNull(row.closed_at),
  };
}

export function mapComplaintEventRow(row: SqlRow): ComplaintEventRecord {
  return {
    status: String(row.status) as ComplaintStatus,
    note: row.note != null ? String(row.note) : null,
    at: toIsoOrNull(row.at) ?? new Date().toISOString(),
  };
}
