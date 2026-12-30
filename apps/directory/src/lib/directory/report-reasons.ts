import { looksLikeEmail } from "@/lib/directory/submission-fields"

/**
 * What a visitor can say is wrong with a listing or an event, and what a
 * report's status is called.
 *
 * One file because three places need the same lists and must never disagree:
 * the picker on the public form, the server that checks what arrived, and the
 * admin queue that labels the row. A reason not on this list is refused rather
 * than stored, and the database carries the same list as a check constraint —
 * so a reason that got past the form still cannot get into the table.
 *
 * Browser-safe on purpose. The public form imports this, so nothing that
 * reaches the database may live here.
 */

export const LISTING_REPORT_REASONS = [
  "wrong_hours",
  "wrong_contact",
  "closed",
  "other",
] as const

export type ListingReportReason = (typeof LISTING_REPORT_REASONS)[number]

/**
 * Short enough for a table cell and plain enough for the picker, so there is
 * one wording rather than two that drift apart.
 */
export const LISTING_REPORT_REASON_LABELS: Record<
  ListingReportReason,
  string
> = {
  wrong_hours: "Wrong opening hours",
  wrong_contact: "Wrong phone or address",
  closed: "Closed for good",
  other: "Something else",
}

/**
 * An event has its own list, because "wrong opening hours" means nothing on a
 * one-night gig and "cancelled" means nothing on a shop. "other" is on both.
 */
export const EVENT_REPORT_REASONS = [
  "wrong_time",
  "cancelled",
  "wrong_place",
  "other",
] as const

export type EventReportReason = (typeof EVENT_REPORT_REASONS)[number]

export const EVENT_REPORT_REASON_LABELS: Record<EventReportReason, string> = {
  wrong_time: "Wrong date or time",
  cancelled: "Cancelled",
  wrong_place: "Wrong place",
  other: "Something else",
}

/**
 * A deal has its own list too: what goes wrong with a deal is at the counter,
 * not in the opening hours. "other" is on every list.
 */
export const PROMOTION_REPORT_REASONS = [
  "not_honoured",
  "ended",
  "wrong_details",
  "other",
] as const

export type PromotionReportReason = (typeof PROMOTION_REPORT_REASONS)[number]

export const PROMOTION_REPORT_REASON_LABELS: Record<
  PromotionReportReason,
  string
> = {
  not_honoured: "The deal wasn't honoured",
  ended: "It has ended",
  wrong_details: "Wrong details",
  other: "Something else",
}

/** A job's reasons (task jobs/01, Part 17). "Looks fake" is there because of Ontario's rules on fake job ads. */
export const JOB_REPORT_REASONS = ["filled", "wrong_details", "fake", "other"] as const

export type JobReportReason = (typeof JOB_REPORT_REASONS)[number]

export const JOB_REPORT_REASON_LABELS: Record<JobReportReason, string> = {
  filled: "Already filled",
  wrong_details: "Wrong details",
  fake: "Looks fake",
  other: "Something else",
}

/**
 * A property's reasons (task real-estate/01, Part 31). "Looks fake" and
 * "Unfair wording" are the two an admin is shown at once, in Needs you on the
 * Real estate dashboard: a fake ad takes somebody's deposit, and Ontario's
 * Human Rights Code covers the wording of an ad for a home.
 */
export const PROPERTY_REPORT_REASONS = ["gone", "wrong_details", "fake", "unfair_wording", "other"] as const

export type PropertyReportReason = (typeof PROPERTY_REPORT_REASONS)[number]

export const PROPERTY_REPORT_REASON_LABELS: Record<PropertyReportReason, string> = {
  gone: "Already sold or rented",
  wrong_details: "Wrong details",
  fake: "Looks fake",
  unfair_wording: "Unfair wording",
  other: "Something else",
}

/** The property reasons that cannot wait for somebody to open the Reports row. */
export const URGENT_PROPERTY_REPORT_REASONS = ["fake", "unfair_wording"] as const satisfies readonly PropertyReportReason[]

/**
 * A person's reasons (task people/01, Part 9). "This is me" asks for an email,
 * because an admin has to be able to answer, and the page stays up until they
 * decide (Tyler, 29 Dec 2026: "Stays up until you decide").
 */
export const PERSON_REPORT_REASONS = ["wrong_details", "not_here", "take_down", "other"] as const

export type PersonReportReason = (typeof PERSON_REPORT_REASONS)[number]

export const PERSON_REPORT_REASON_LABELS: Record<PersonReportReason, string> = {
  wrong_details: "Wrong details",
  not_here: "No longer works here",
  take_down: "This is me and I want it taken down",
  other: "Something else",
}

/**
 * A City tracker place's reasons (task city-tracker/01, Part 8). "It hasn't
 * closed" asks for an email, because an admin has to be able to answer, and it
 * goes to the top of Needs you on the City tracker dashboard: a page saying a
 * business has closed can hurt it.
 */
export const TRACKER_REPORT_REASONS = ["wrong_details", "has_opened", "not_closed", "other"] as const

export type TrackerReportReason = (typeof TRACKER_REPORT_REASONS)[number]

export const TRACKER_REPORT_REASON_LABELS: Record<TrackerReportReason, string> = {
  wrong_details: "Wrong details",
  has_opened: "It has opened",
  not_closed: "It hasn't closed",
  other: "Something else",
}

/**
 * What a report is about. The queue shows every kind in one list. A deal is
 * stored as "promotion", its name in Admin; visitors and the queue say "Deal".
 */
export const REPORT_KINDS = ["listing", "event", "promotion", "job", "property", "person", "tracker"] as const

export type ReportKind = (typeof REPORT_KINDS)[number]

export const REPORT_KIND_LABELS: Record<ReportKind, string> = {
  listing: "Listing",
  event: "Event",
  promotion: "Deal",
  job: "Job",
  property: "Property",
  person: "Person",
  tracker: "Place",
}

export type ReportReason =
  | ListingReportReason
  | EventReportReason
  | PromotionReportReason
  | JobReportReason
  | PropertyReportReason
  | PersonReportReason
  | TrackerReportReason

/** Any stored reason's label, for the queue that shows every kind. */
export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  ...LISTING_REPORT_REASON_LABELS,
  ...EVENT_REPORT_REASON_LABELS,
  ...PROMOTION_REPORT_REASON_LABELS,
  ...JOB_REPORT_REASON_LABELS,
  ...PROPERTY_REPORT_REASON_LABELS,
  ...PERSON_REPORT_REASON_LABELS,
  ...TRACKER_REPORT_REASON_LABELS,
}

/**
 * What is wrong with each box of a report, checked by the window and by the
 * server. "Something else" with nothing said gives the admin nothing to act
 * on, and an email is optional but has to be one. Asking for your own page to
 * come down, or saying a place hasn't closed, needs one, so somebody can answer.
 */
export function reportProblems(input: { reason: string; note: string; email: string }): { note?: string; email?: string } {
  const problems: { note?: string; email?: string } = {}
  if (input.reason === "other" && !input.note.trim()) problems.note = "Tell us in a line or two what is wrong."
  if ((input.reason === "take_down" || input.reason === "not_closed") && !input.email.trim()) problems.email = "Add your email, so the site can answer you."
  if (input.email.trim() && !looksLikeEmail(input.email)) problems.email = "That does not look like an email address."
  return problems
}

export const LISTING_REPORT_STATUSES = ["open", "fixed", "dismissed"] as const

export type ListingReportStatus = (typeof LISTING_REPORT_STATUSES)[number]

/**
 * "Waiting" rather than "open": the admin's question is whether anything is
 * left to do, and that word answers it without them learning a new one.
 */
export const LISTING_REPORT_STATUS_LABELS: Record<
  ListingReportStatus,
  string
> = {
  open: "Waiting",
  fixed: "Fixed",
  dismissed: "Dismissed",
}
