export interface SavedComplaint {
  ref: string;
  pin: string;
  complaintType: string;
  agency: string;
  borough: string;
  createdAt: string;
}

export const STORAGE_KEY = "city311.myComplaints.v1";

export function loadSavedComplaints(): SavedComplaint[] {
  try {
    if (typeof localStorage === "undefined") return [];
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedComplaint =>
        Boolean(item) &&
        typeof item.ref === "string" &&
        typeof item.pin === "string" &&
        typeof item.complaintType === "string" &&
        typeof item.agency === "string" &&
        typeof item.borough === "string" &&
        typeof item.createdAt === "string",
    );
  } catch {
    return [];
  }
}

export function saveComplaintLocally(item: SavedComplaint): SavedComplaint[] {
  const existing = loadSavedComplaints().filter(c => c.ref !== item.ref);
  const next = [item, ...existing];
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore storage quota / private mode failures
  }
  return next;
}

export function removeSavedComplaint(ref: string): SavedComplaint[] {
  const next = loadSavedComplaints().filter(c => c.ref !== ref);
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore storage errors
  }
  return next;
}

export function isComplaintSaved(ref: string): boolean {
  return loadSavedComplaints().some(c => c.ref === ref);
}
