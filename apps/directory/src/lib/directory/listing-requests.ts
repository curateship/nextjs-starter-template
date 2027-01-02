import { LISTING_REPORT_STATUS_LABELS, LISTING_REPORT_STATUSES, type ReportKind, type ReportReason } from "@/lib/directory/report-reasons"
import {
  EDIT_REQUEST_STATUS_LABELS,
  EDIT_REQUEST_STATUSES,
  QUESTION_STATUS_LABELS,
  QUESTION_STATUSES,
  REVIEW_STATUS_LABELS,
} from "@/lib/directory/review-status"

/**
 * What somebody can send that waits for an admin on the Listings dashboard's
 * Needs you tab. Each kind is also a list of its own there, under this name in
 * the address. Browser-safe.
 */
export const LISTING_REQUEST_KINDS = ["submissions", "claims", "changes", "dealRequests", "reports", "questions"] as const

export type ListingRequestKind = (typeof LISTING_REQUEST_KINDS)[number]

/** One row of Needs you. */
export type ListingNeed = {
  id: string
  kind: ListingRequestKind
  name: string
  /** The listing's photo, or the picture of what a report is about. Empty for none. */
  image: string
  /** Who sent it: a name or an email. Empty on a report, and for a deleted account. */
  from: string
  /** On a report. */
  report: { about: ReportKind; reason: ReportReason } | null
  /** On a deal from an owner: a change to one that is live. */
  change: boolean
  waitingSince: Date
}

const REVIEWED = [
  { value: "pending_review", label: REVIEW_STATUS_LABELS.pending_review },
  { value: "approved", label: REVIEW_STATUS_LABELS.approved },
  { value: "rejected", label: REVIEW_STATUS_LABELS.rejected },
]
const DECIDED = EDIT_REQUEST_STATUSES.map((value) => ({ value, label: EDIT_REQUEST_STATUS_LABELS[value] }))

/** What each kind's Filter offers, the one that waits first. */
export const REQUEST_STATUSES: Record<ListingRequestKind, { value: string; label: string }[]> = {
  submissions: REVIEWED,
  claims: REVIEWED,
  changes: DECIDED,
  dealRequests: DECIDED,
  reports: LISTING_REPORT_STATUSES.map((value) => ({ value, label: LISTING_REPORT_STATUS_LABELS[value] })),
  questions: QUESTION_STATUSES.map((value) => ({ value, label: QUESTION_STATUS_LABELS[value] })),
}

/**
 * Which requests an address asks for. `picked` is what Filter holds, none for
 * the waiting ones, and `asked` is the status to read, none for all of them.
 */
export function requestStatus(kind: ListingRequestKind, status: string | undefined) {
  const [waiting, ...rest] = REQUEST_STATUSES[kind]
  const picked = status === "all" ? status : rest.find((each) => each.value === status)?.value
  return { picked, waiting: waiting!.value, asked: picked === "all" ? undefined : (picked ?? waiting!.value) }
}
