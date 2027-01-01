import type { CustomValues } from "@/lib/directory/custom-fields"
import { looksLikeEmail } from "@/lib/directory/submission-fields"

/**
 * What a job holds and how each part reads (task jobs/01, Parts 1, 3 and 11).
 * One list, read by the dashboard, the owner's window, the public page and the
 * server, so none of them can word or check a job differently. Browser-safe on
 * purpose: nothing that reaches the database may live here.
 */

export const JOB_TITLE_MAX = 200
export const JOB_DESCRIPTION_MAX = 8000
export const JOB_PLACE_NAME_MAX = 200
export const JOB_PLACE_ADDRESS_MAX = 300
export const JOB_EMAIL_MAX = 255
export const JOB_URL_MAX = 2000
export const JOB_QUESTION_MAX = 200
export const JOB_REVIEW_NOTE_MAX = 500
export const JOB_EXPERIENCE_YEARS_MAX = 40

/** Tyler, 21 Dec 2026: "30 days". */
export const JOB_OPEN_DAYS = 30

/** /jobs/pay is kept for the typical pay page (Part 39), so no job may use it. */
export const RESERVED_JOB_SLUGS: readonly string[] = ["pay"]

const JOB_STATUSES = ["draft", "waiting", "unpaid", "open", "closed", "refused"] as const
export type JobStatus = (typeof JOB_STATUSES)[number]

export const JOB_STATUS_LABELS: Record<JobStatus, string> = {
  draft: "Draft",
  waiting: "Waiting",
  unpaid: "Waiting for payment",
  open: "Open",
  closed: "Closed",
  refused: "Not approved",
}

const JOB_CLOSE_REASONS = ["filled", "expired", "admin"] as const
export type JobCloseReason = (typeof JOB_CLOSE_REASONS)[number]

export const JOB_CLOSE_REASON_LABELS: Record<JobCloseReason, string> = {
  filled: "Filled",
  expired: "Its last day passed",
  admin: "Closed by an admin",
}

export const PAY_PERS = ["hour", "day", "year"] as const
export type PayPer = (typeof PAY_PERS)[number]
export const PAY_PER_LABELS: Record<PayPer, string> = { hour: "An hour", day: "A day", year: "A year" }

export const JOB_HOURS = ["full", "part", "seasonal", "casual"] as const
export type JobHours = (typeof JOB_HOURS)[number]
export const JOB_HOURS_LABELS: Record<JobHours, string> = {
  full: "Full time",
  part: "Part time",
  seasonal: "Seasonal",
  casual: "Casual",
}

export const JOB_SHIFTS = ["days", "evenings", "nights", "weekends"] as const
export type JobShift = (typeof JOB_SHIFTS)[number]
export const JOB_SHIFT_LABELS: Record<JobShift, string> = {
  days: "Days",
  evenings: "Evenings",
  nights: "Nights",
  weekends: "Weekends",
}

export const JOB_EXPERIENCE = ["none", "some", "years"] as const
export type JobExperience = (typeof JOB_EXPERIENCE)[number]

export const APPLY_BY = ["form", "link"] as const
export type ApplyBy = (typeof APPLY_BY)[number]
export const APPLY_BY_LABELS: Record<ApplyBy, string> = { form: "On this site", link: "On their site" }

export type JobPay = {
  payFromCents: number | null
  payToCents: number | null
  payPer: PayPer
  payTips: boolean
}

/** Everything about a job that its form asks for, apart from where it is. */
export type JobDetails = JobPay & {
  title: string
  description: string
  kindId: string | null
  hours: JobHours | null
  shifts: JobShift[]
  experience: JobExperience | null
  experienceYears: number | null
  startsAsap: boolean
  startDate: string | null
  openNow: boolean
  usesAi: boolean
  applyBy: ApplyBy
  applyEmail: string
  applyUrl: string
  question: string
  questionRequired: boolean
  /** Answers to the site's own job fields. */
  customValues: CustomValues
}

/** The names of `JobDetails`, in the order the page and the change window show them. */
export const JOB_DETAIL_KEYS = [
  "title",
  "description",
  "kindId",
  "payFromCents",
  "payToCents",
  "payPer",
  "payTips",
  "hours",
  "shifts",
  "experience",
  "experienceYears",
  "startsAsap",
  "startDate",
  "openNow",
  "usesAi",
  "applyBy",
  "applyEmail",
  "applyUrl",
  "question",
  "questionRequired",
  "customValues",
] as const satisfies readonly (keyof JobDetails)[]

/**
 * Details the clean-up settles together: no years without "A number of
 * years", no start day beside "As soon as possible", nothing required without
 * a question. A save that sends one half always sends the other, so the
 * server judges the pair as the person sees it, never against a stored half.
 */
export const PAIRED_JOB_DETAILS: readonly (readonly (keyof JobDetails)[])[] = [
  ["experience", "experienceYears"],
  ["startsAsap", "startDate"],
  ["question", "questionRequired"],
]

/** A job's details alone, picked out of a fuller record: for a form, a copy, or the same job posted again. */
export function copyOfDetails(job: JobDetails): JobDetails {
  return Object.fromEntries(JOB_DETAIL_KEYS.map((key) => [key, job[key]])) as unknown as JobDetails
}

export function emptyJobDetails(): JobDetails {
  return {
    title: "",
    description: "",
    kindId: null,
    payFromCents: null,
    payToCents: null,
    payPer: "hour",
    payTips: false,
    hours: null,
    shifts: [],
    experience: null,
    experienceYears: null,
    startsAsap: false,
    startDate: null,
    openNow: true,
    usesAi: false,
    applyBy: "form",
    applyEmail: "",
    applyUrl: "",
    question: "",
    questionRequired: false,
    customValues: {},
  }
}

function known<T extends string>(value: unknown, list: readonly T[]): T | null {
  return list.find((item) => item === value) ?? null
}

export function readJobStatus(value: string): JobStatus {
  const status = known(value, JOB_STATUSES)
  if (!status) throw new Error(`A job has a status this app does not know: ${value}.`)
  return status
}

export const readJobHours = (value: unknown) => known(value, JOB_HOURS)
export const readPayPer = (value: unknown): PayPer => known(value, PAY_PERS) ?? "hour"
export const readApplyBy = (value: unknown): ApplyBy => known(value, APPLY_BY) ?? "form"
export const readJobExperience = (value: unknown) => known(value, JOB_EXPERIENCE)
export const readJobCloseReason = (value: unknown) => known(value, JOB_CLOSE_REASONS)

/** The ticked shifts in their own order, without repeats or anything unknown. */
export function readJobShifts(value: readonly unknown[]): JobShift[] {
  return JOB_SHIFTS.filter((shift) => value.includes(shift))
}

// ---------------------------------------------------------------------------
// Pay
// ---------------------------------------------------------------------------

/** Ten million dollars, which is far past any real pay and well inside the column. */
export const PAY_MAX_CENTS = 1_000_000_000

/**
 * A typed amount as cents: "18", "18.50" and "$52,000" all work. Null for an
 * empty box, and a refusal in words for anything that is not an amount.
 */
export function readPayAmount(typed: string): number | null {
  const text = typed.replace(/[$,\s]/g, "")
  if (!text) return null
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(text)) throw new Error("Pay is an amount in dollars, like 18 or 18.50.")
  const cents = Math.round(Number(text) * 100)
  if (cents < 1 || cents > PAY_MAX_CENTS) throw new Error("Pay is an amount in dollars, like 18 or 18.50.")
  return cents
}

/** Cents as they are typed back into a box: "18", "18.50". */
export function payAmountText(cents: number | null): string {
  if (cents === null) return ""
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2)
}

/** "$18", "$18.50", "$52,000". */
export function dollars(cents: number): string {
  const whole = cents % 100 === 0
  return `$${(cents / 100).toLocaleString("en-CA", {
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  })}`
}

const PER_WORDS: Record<PayPer, string> = { hour: "an hour", day: "a day", year: "a year" }

/** "$18 to $22 an hour, plus tips", or empty when no pay is set. */
export function payText(pay: JobPay, options: { tips?: boolean } = {}): string {
  if (pay.payFromCents === null) return ""
  const amount =
    pay.payToCents === null ? dollars(pay.payFromCents) : `${dollars(pay.payFromCents)} to ${dollars(pay.payToCents)}`
  return `${amount} ${PER_WORDS[pay.payPer]}${pay.payTips && options.tips !== false ? ", plus tips" : ""}`
}

/** Why this pay cannot be kept, or null. The database holds the same rule. */
export function payProblem(pay: Pick<JobPay, "payFromCents" | "payToCents">): string | null {
  if (pay.payToCents === null) return null
  if (pay.payFromCents === null) return "Put the lower amount in From. One amount alone goes in From."
  if (pay.payToCents <= pay.payFromCents) return "The second amount has to be more than the first."
  return null
}

/** What a year of it comes to, at 40 hours a week or five days a week. */
const PER_YEAR: Record<PayPer, number> = { hour: 2080, day: 260, year: 1 }

export const WIDE_PAY_WORDS =
  "This range is wider than $50,000 a year. Ontario does not allow that for employers with 25 or more people."

/**
 * Whether a range is wider than Ontario allows an employer with 25 or more
 * people: $50,000 a year. It leaves out jobs above $200,000. A warning and
 * never a refusal, because small employers are not covered.
 */
export function payRangeIsWide(pay: JobPay): boolean {
  if (pay.payFromCents === null || pay.payToCents === null) return false
  const year = PER_YEAR[pay.payPer]
  return (pay.payToCents - pay.payFromCents) * year > 50_000_00 && pay.payToCents * year <= 200_000_00
}

// ---------------------------------------------------------------------------
// Words
// ---------------------------------------------------------------------------

/** "Evenings and weekends", or empty. */
export function shiftsText(shifts: readonly JobShift[]): string {
  const words = readJobShifts(shifts).map((shift, index) =>
    index === 0 ? JOB_SHIFT_LABELS[shift] : JOB_SHIFT_LABELS[shift].toLowerCase()
  )
  return words.length < 2 ? (words[0] ?? "") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`
}

/** "None", "Some", "2 years", or empty when nobody has said. */
export function experienceText(job: Pick<JobDetails, "experience" | "experienceYears">): string {
  if (job.experience === "none") return "None"
  if (job.experience === "some") return "Some"
  if (job.experience === "years" && job.experienceYears) {
    return job.experienceYears === 1 ? "1 year" : `${job.experienceYears} years`
  }
  return ""
}

/** "2027-02-01" as "Feb 1, 2027", read as a day and never as a moment. */
export function startDateText(date: string): string {
  const [year, month, day] = date.split("-").map(Number)
  return new Date(Date.UTC(year!, month! - 1, day!)).toLocaleDateString("en-CA", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  })
}

/** "As soon as possible", "Feb 1, 2027", or empty when nobody has said. */
export function startText(job: Pick<JobDetails, "startsAsap" | "startDate">): string {
  if (job.startsAsap) return "As soon as possible"
  return job.startDate ? startDateText(job.startDate) : ""
}

// ---------------------------------------------------------------------------
// Checks
// ---------------------------------------------------------------------------

/**
 * The employer's page, or empty for none. Only `https://` addresses, the rule
 * an event's tickets link follows, so the button never opens a plain-text page
 * or a `javascript:` one. An address typed without its start gets it.
 */
export function cleanApplyUrl(raw: string): string {
  const typed = raw.trim()
  if (!typed) return ""
  const wrong = "The link has to be a full address starting https://."
  let url: URL
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(typed) ? typed : `https://${typed}`)
  } catch {
    throw new Error(wrong)
  }
  if (url.protocol !== "https:" || !url.hostname.includes(".") || url.username || url.password) throw new Error(wrong)
  const kept = url.toString()
  if (kept.length > JOB_URL_MAX) throw new Error("The link is too long.")
  return kept
}

/** The site the link goes to, for the line under the button: "harbourtable.ca". */
export function applyHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "")
  } catch {
    return ""
  }
}

export const PAY_MISSING = "Add the pay first. A job can't be published without it."

type PublishCheck = Pick<JobDetails, "title" | "payFromCents" | "applyBy" | "applyEmail" | "applyUrl"> & { placeName: string }

/**
 * Each box that still has to be filled in before visitors can see this job,
 * with what to say under it, so a form can put each reason by its own box.
 */
export function publishProblems(
  job: PublishCheck,
  options: { payRequired: boolean }
): Partial<Record<"title" | "pay" | "place" | "apply", string>> {
  const problems: Partial<Record<"title" | "pay" | "place" | "apply", string>> = {}
  if (!job.title.trim()) problems.title = "Give the job a title first."
  if (options.payRequired && job.payFromCents === null) problems.pay = PAY_MISSING
  if (!job.placeName.trim()) problems.place = "Add the employer's name first, so people know who the job is with."
  if (job.applyBy === "link" && !job.applyUrl) problems.apply = "Add the link people apply at first."
  if (job.applyBy === "form" && !looksLikeEmail(job.applyEmail)) problems.apply = "Add the email applications go to first."
  return problems
}

/**
 * The first thing that still has to be filled in before visitors can see
 * this job, or null. The server asks it on every send, publish and approval,
 * and on every save of a job that is already open.
 */
export function publishProblem(job: PublishCheck, options: { payRequired: boolean }): string | null {
  return Object.values(publishProblems(job, options))[0] ?? null
}
