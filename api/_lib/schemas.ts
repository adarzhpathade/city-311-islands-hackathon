import {z} from "zod";
import {AGENCY_NAMES} from "../../src/contract.js";

export const KNOWN_AGENCIES = Object.keys(AGENCY_NAMES);

export const KNOWN_BOROUGHS = [
  "BRONX",
  "BROOKLYN",
  "MANHATTAN",
  "QUEENS",
  "STATEN ISLAND",
  "UNSPECIFIED",
] as const;

export const COMPLAINT_STATUSES = ["received", "with_department", "closed"] as const;
export type ComplaintStatus = (typeof COMPLAINT_STATUSES)[number];

export const REF_REGEX = /^C-\d{4}-\d{4,}$/i;
export const PIN_REGEX = /^[A-Z0-9]{6}$/i;

function normalizeOptionalText(maxLen: number) {
  return z
    .string()
    .trim()
    .max(maxLen, `Must be ${maxLen} characters or fewer.`)
    .optional()
    .nullable()
    .transform(value => (value && value.length > 0 ? value : null));
}

export const CreateComplaintSchema = z
  .object({
    complaintType: z
      .string()
      .trim()
      .min(2, "Please choose what is wrong.")
      .max(120, "Problem type must be 120 characters or fewer."),
    agency: z
      .string()
      .trim()
      .toUpperCase()
      .refine(value => value in AGENCY_NAMES, "Unknown city department."),
    borough: z
      .string()
      .trim()
      .toUpperCase()
      .transform(value => (value === "NOT SURE" || value === "" ? "UNSPECIFIED" : value))
      .pipe(z.enum(KNOWN_BOROUGHS)),
    locationText: normalizeOptionalText(200),
    description: normalizeOptionalText(500),
    occurredAt: z
      .string()
      .trim()
      .optional()
      .nullable()
      .transform(value => (value && value.length > 0 ? value : null))
      .refine(value => {
        if (value === null) return true;
        const parsed = Date.parse(value);
        if (Number.isNaN(parsed)) return false;
        // Allow up to 24 hours ahead for timezone differences on date-only selections
        return parsed <= Date.now() + 86_400_000;
      }, "Please enter a valid date that is not in the future.")
      .transform(value => (value === null ? null : new Date(Date.parse(value)).toISOString())),
    anonymous: z.boolean().default(true),
    contactName: normalizeOptionalText(120),
    contact: normalizeOptionalText(160),
  })
  .transform(data => ({
    ...data,
    contactName: data.anonymous ? null : data.contactName,
    contact: data.anonymous ? null : data.contact,
  }));

export type ParsedCreateComplaint = z.infer<typeof CreateComplaintSchema>;

export const LookupQuerySchema = z.object({
  ref: z
    .string()
    .trim()
    .toUpperCase()
    .regex(REF_REGEX, "Reference must look like C-2026-0001."),
  pin: z
    .string()
    .trim()
    .toUpperCase()
    .regex(PIN_REGEX, "Tracking PIN must be 6 characters."),
});

export const AnalystRefSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(REF_REGEX, "Reference must look like C-2026-0001.");

export const AnalystListQuerySchema = z.object({
  since: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform(value => (value && value.length > 0 ? value : null))
    .refine(value => value === null || !Number.isNaN(Date.parse(value)), "Invalid 'since' timestamp.")
    .transform(value => (value === null ? null : new Date(Date.parse(value)).toISOString())),
});

export const UpdateStatusSchema = z.object({
  status: z.enum(COMPLAINT_STATUSES),
  note: normalizeOptionalText(280),
});
