/** Demo sign-in and history, kept on this phone only.
 *  History is keyed by phone number; each entry keeps the ref and tracking PIN,
 *  so the timeline is read from the server the same way the tracking page does. */

export interface Session {
  phone: string;
  area: string;
}

export interface MyComplaint {
  ref: string;
  pin: string;
  type: string;
  label: string;
  agency: string;
  agencyName: string;
  areaName: string;
  borough: string;
  createdAt: string;
}

const SESSION_KEY = "city311.report.session.v1";
const HISTORY_KEY = "city311.report.byPhone.v1";

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // private mode or full storage: the app still works for this visit
  }
}

export function loadSession(): Session | null {
  const s = read<Session | null>(SESSION_KEY, null);
  return s && typeof s.phone === "string" && typeof s.area === "string" ? s : null;
}

export function saveSession(s: Session | null) {
  if (s) write(SESSION_KEY, s);
  else {
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch {
      /* ignore */
    }
  }
}

export function loadHistory(phone: string): MyComplaint[] {
  const all = read<Record<string, MyComplaint[]>>(HISTORY_KEY, {});
  const list = all[phone];
  return Array.isArray(list) ? list.filter(c => c && typeof c.ref === "string" && typeof c.pin === "string") : [];
}

export function addToHistory(phone: string, item: MyComplaint): MyComplaint[] {
  const all = read<Record<string, MyComplaint[]>>(HISTORY_KEY, {});
  const next = [item, ...(all[phone] ?? []).filter(c => c.ref !== item.ref)];
  all[phone] = next;
  write(HISTORY_KEY, all);
  return next;
}

export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.length <= 4 ? digits : `${"•".repeat(Math.min(6, digits.length - 4))}${digits.slice(-4)}`;
}
