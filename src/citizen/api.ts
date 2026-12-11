export type ComplaintStatus = "received" | "with_department" | "closed";

export interface CreateComplaintInput {
  complaintType: string;
  agency: string;
  borough: string;
  locationText?: string | null;
  description?: string | null;
  occurredAt?: string | null;
  anonymous: boolean;
  contactName?: string | null;
  contact?: string | null;
}

export interface CreateComplaintResponse {
  ref: string;
  pin: string;
  status: ComplaintStatus;
  createdAt: string;
}

export interface ComplaintEventItem {
  status: ComplaintStatus;
  note: string | null;
  at: string;
}

export interface PublicComplaintTimeline {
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
  events: ComplaintEventItem[];
}

export interface AnalystComplaintItem {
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

export class CitizenApiError extends Error {
  status: number;
  issues?: Array<{path: string; message: string}>;

  constructor(
    message: string,
    status: number,
    issues?: Array<{path: string; message: string}>,
  ) {
    super(message);
    this.name = "CitizenApiError";
    this.status = status;
    this.issues = issues;
  }
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const text = await response.text();
  let parsed: Record<string, unknown> = {};
  if (text) {
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      parsed = {};
    }
  }
  if (!response.ok) {
    const message =
      typeof parsed.error === "string"
        ? parsed.error
        : `Request failed with status ${response.status}.`;
    const issues = Array.isArray(parsed.issues)
      ? (parsed.issues as Array<{path: string; message: string}>)
      : undefined;
    throw new CitizenApiError(message, response.status, issues);
  }
  return parsed as unknown as T;
}

export async function createComplaint(
  input: CreateComplaintInput,
): Promise<CreateComplaintResponse> {
  return requestJson<CreateComplaintResponse>("/api/complaints", {
    method: "POST",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify(input),
  });
}

export async function getComplaintTimeline(
  ref: string,
  pin: string,
): Promise<PublicComplaintTimeline> {
  const cleanRef = encodeURIComponent(ref.trim().toUpperCase());
  const cleanPin = encodeURIComponent(pin.trim().toUpperCase());
  return requestJson<PublicComplaintTimeline>(`/api/complaints/${cleanRef}?pin=${cleanPin}`);
}

export async function listRecentComplaints(
  since?: string,
  analystKey?: string,
): Promise<AnalystComplaintItem[]> {
  const qs = since ? `?since=${encodeURIComponent(since)}` : "";
  const headers: Record<string, string> = {};
  if (analystKey) headers["x-analyst-key"] = analystKey;
  const payload = await requestJson<{complaints: AnalystComplaintItem[]}>(
    `/api/analyst/complaints${qs}`,
    {headers},
  );
  return payload.complaints;
}

export async function setComplaintStatus(
  ref: string,
  status: ComplaintStatus,
  note?: string,
  analystKey?: string,
): Promise<PublicComplaintTimeline> {
  const cleanRef = encodeURIComponent(ref.trim().toUpperCase());
  const headers: Record<string, string> = {"Content-Type": "application/json"};
  if (analystKey) headers["x-analyst-key"] = analystKey;
  return requestJson<PublicComplaintTimeline>(`/api/analyst/complaints/${cleanRef}/status`, {
    method: "POST",
    headers,
    body: JSON.stringify({status, note: note ?? null}),
  });
}
