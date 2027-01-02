import type { EditRequestStatus, OwnerEditableField } from "@/lib/directory/review-status"

/**
 * What has reached an owner and what they sent, for the business dashboard
 * (task directory/52, Stage 4). Browser-safe: the server fills these shapes
 * and the pages draw them.
 */

export const INBOX_KIND_LABELS = {
  message: "Message",
  applicant: "Job application",
  signUp: "Event sign-up",
  enquiry: "Property enquiry",
  viewing: "Viewing",
  application: "Rental application",
} as const
export type InboxKind = keyof typeof INBOX_KIND_LABELS

/** Somebody who wrote, applied, signed up or booked. */
export type InboxItem = {
  /** Its kind and its row, so two kinds never share one. */
  id: string
  kind: InboxKind
  /** The listing it reached, or null for a message about somebody's own page. */
  listingId: string | null
  /** The job, event, property or page it is about. */
  about: string
  /** The job or property whose window shows all of it. Null where this row is all there is. */
  opens: { search: "applicants" | "enquiries" | "viewings" | "applications"; id: string } | null
  name: string
  email: string
  text: string
  at: Date
  /** Still to be dealt with: a message not marked as answered, or an applicant still at New. */
  open: boolean
  /** The message's own id, for Mark as answered, and whether the email about it never arrived. Null on every other kind. */
  message: { id: string; emailFailed: boolean } | null
}

/** Only these two reach an owner. "Closed" and "other" stay with the admin. */
export const OWNER_REPORT_REASONS = ["wrong_hours", "wrong_contact"] as const
export type OwnerReportReason = (typeof OWNER_REPORT_REASONS)[number]

/** A visitor's report that an owner can put right. It never carries the visitor's email. */
export type OwnerReport = { id: string; listingId: string; reason: OwnerReportReason; note: string; at: Date }

/** A change an owner sent, and what came of it. */
export type PastChange = {
  id: string
  listingId: string
  /** What it asked to change, in the order of the form. */
  fields: OwnerEditableField[]
  status: EditRequestStatus
  /** The admin's note, or empty. */
  note: string
  sentAt: Date
  answeredAt: Date | null
}

export type OwnerQuestion = {
  id: string
  listingId: string
  question: string
  askedAt: Date
  /** Null while it waits for the admin. */
  answer: { text: string; at: Date } | null
}

/** A paid featured spot that runs out soon and will not renew by itself. */
export type EndingSpot = { id: string; listingId: string; title: string; endsAt: Date }

/** A count over the last 30 days beside the 30 before them. */
export type MonthCount = { now: number; before: number }

export type ListingNumbers = {
  /** How many people saved it, and how many follow it. Never who. */
  saved: number
  followers: number
  codes: MonthCount
  signUps: MonthCount
}

export const NO_NUMBERS: ListingNumbers = { saved: 0, followers: 0, codes: { now: 0, before: 0 }, signUps: { now: 0, before: 0 } }

/** The most characters a question to the admin, or the answer, can have. */
export const OWNER_QUESTION_MAX = 1000
