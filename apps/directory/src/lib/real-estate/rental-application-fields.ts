import { DAY_MS } from "@/lib/format/format-time"
import { cleanApplicantLine, cleanApplicantText } from "@/lib/jobs/application-fields"
import { ENQUIRY_EMAIL_MAX, ENQUIRY_NAME_MAX, isOneEmail } from "@/lib/real-estate/enquiry-fields"

/**
 * What "Apply to rent" asks for, the files it takes, and the stages whoever
 * reads an application moves it through (task real-estate/01, Part 37). Read
 * by the form, the dashboard, the agent's window and the server.
 *
 * The form never asks for a SIN, an age, who is in the family, where somebody
 * is from, or whether they get public assistance. A landlord may not choose a
 * tenant by those, so the site does not collect them.
 */

export const RENTAL_PHONE_MAX = 40
export const RENTAL_TEXT_MAX = 2000
export const RENTAL_INCOME_MAX = 120
const RENTAL_PEOPLE_MOST = 20

/** Tyler, 22 Dec 2026: "applications 30", counted from the day the property ends. */
export const RENTAL_APPLICATION_KEEP_DAYS = 30

/**
 * When an application to an ended rental is deleted: the moment the background
 * step's cutoff passes it (`forgetOldRentalApplications` in
 * `src/server/real-estate/rental-applications.ts`), said as a day on the
 * record's footer.
 */
export function rentalApplicationDeletedOn(propertyEndedAt: Date | string): Date {
  return new Date(new Date(propertyEndedAt).getTime() + RENTAL_APPLICATION_KEEP_DAYS * DAY_MS)
}

/** The hidden box a person never sees. A bot fills every box it finds. */
export const RENTAL_APPLY_TRAP = "homepage"

export const RENTAL_STAGES = ["new", "contacted", "accepted", "not_going_ahead"] as const
export type RentalStage = (typeof RENTAL_STAGES)[number]
export const RENTAL_STAGE_LABELS: Record<RentalStage, string> = {
  new: "New",
  contacted: "Contacted",
  accepted: "Accepted",
  not_going_ahead: "Not going ahead",
}

export function readRentalStage(value: unknown): RentalStage {
  return RENTAL_STAGES.find((stage) => stage === value) ?? "new"
}

export type RentalApplicationInput = {
  name: string
  email: string
  phone: string
  /** "2027-02-01", the day they want to move in. */
  moveIn: string
  /** How many people would live there, as typed. */
  people: string
  rentedBefore: string
  references: string
  creditCheckOk: boolean
  /** Optional. */
  income: string
}

export type RentalApplicationProblems = Partial<
  Record<"name" | "email" | "phone" | "moveIn" | "people" | "rentedBefore" | "references", string>
>

const DAY = /^\d{4}-\d{2}-\d{2}$/

/** How many people, from what was typed, or null when it is not a number from 1 to 20. */
function readPeople(typed: string): number | null {
  const text = typed.trim()
  if (!/^\d{1,2}$/.test(text)) return null
  const people = Number(text)
  return people >= 1 && people <= RENTAL_PEOPLE_MOST ? people : null
}

/**
 * Everything wrong with an application, by box in the order the form shows
 * them, so it can mark each one. The form draws each reason in the one line
 * between two boxes, so a longer one runs over the next box on a phone.
 */
export function rentalApplicationProblems(input: RentalApplicationInput): RentalApplicationProblems {
  const problems: RentalApplicationProblems = {}
  if (!cleanApplicantLine(input.name, ENQUIRY_NAME_MAX)) problems.name = "Add your name."
  if (!isOneEmail(input.email)) problems.email = "Add an email they can reply to."
  if (cleanApplicantLine(input.phone, RENTAL_PHONE_MAX).replace(/\D/g, "").length < 7) {
    problems.phone = "Add a phone number they can call."
  }
  if (readPeople(input.people) === null) problems.people = `Say how many people, from 1 to ${RENTAL_PEOPLE_MOST}.`
  if (!DAY.test(input.moveIn) || Number.isNaN(Date.parse(`${input.moveIn}T00:00:00Z`))) {
    problems.moveIn = "Pick the day you want to move in."
  }
  if (!cleanApplicantText(input.rentedBefore, RENTAL_TEXT_MAX)) {
    problems.rentedBefore = "Say where, or that this is your first."
  }
  if (!cleanApplicantText(input.references, RENTAL_TEXT_MAX)) {
    problems.references = "Name somebody, or say you have nobody."
  }
  return problems
}

/** The application as it is kept. */
export function cleanRentalApplication(input: RentalApplicationInput) {
  return {
    name: cleanApplicantLine(input.name, ENQUIRY_NAME_MAX),
    email: input.email.trim().toLowerCase().slice(0, ENQUIRY_EMAIL_MAX),
    phone: cleanApplicantLine(input.phone, RENTAL_PHONE_MAX),
    moveIn: input.moveIn,
    people: readPeople(input.people) ?? 1,
    rentedBefore: cleanApplicantText(input.rentedBefore, RENTAL_TEXT_MAX),
    references: cleanApplicantText(input.references, RENTAL_TEXT_MAX),
    creditCheckOk: input.creditCheckOk,
    income: cleanApplicantLine(input.income, RENTAL_INCOME_MAX),
  }
}

// ---------------------------------------------------------------------------
// Files
// ---------------------------------------------------------------------------

export const RENTAL_FILES_MOST = 3
const RENTAL_FILE_MAX_BYTES = 10 * 1024 * 1024

/** For the file picker. */
export const RENTAL_FILE_ACCEPT = ".pdf,.jpg,.jpeg,.png,.webp"

/** The words in the files box. */
export const RENTAL_FILES_HINT = "Such as a reference letter. Don't send ID or your SIN."

const KINDS = [
  { endings: [".pdf"], type: "application/pdf", starts: [0x25, 0x50, 0x44, 0x46] },
  { endings: [".jpg", ".jpeg"], type: "image/jpeg", starts: [0xff, 0xd8, 0xff] },
  { endings: [".png"], type: "image/png", starts: [0x89, 0x50, 0x4e, 0x47] },
  // "RIFF", four bytes of length, then "WEBP". The length is skipped.
  { endings: [".webp"], type: "image/webp", starts: [0x52, 0x49, 0x46, 0x46] },
] as const

function kindOf(name: string) {
  const lower = name.trim().toLowerCase()
  return KINDS.find((kind) => kind.endings.some((ending) => lower.endsWith(ending))) ?? null
}

/** Why this file cannot be sent, by its name, or null. */
export function rentalFileProblem(file: { name: string; size: number }): string | null {
  if (!kindOf(file.name)) return `${file.name} is not a PDF or a picture.`
  if (file.size === 0) return `${file.name} is empty.`
  if (file.size > RENTAL_FILE_MAX_BYTES) return `${file.name} is over 10MB. Pick a smaller one.`
  return null
}

/** The type its own first bytes agree with, or null when the file is not what its name says. */
export function rentalFileTypeOf(name: string, bytes: Uint8Array): string | null {
  const kind = kindOf(name)
  return kind && kind.starts.every((byte, index) => bytes[index] === byte) ? kind.type : null
}

/** Where one of an application's files is downloaded. Only an admin and the property's poster get it. */
export function rentalFileHref(fileId: string) {
  return `/api/v1/real-estate/application-files/${fileId}`
}

/** The line under the form: who sees the details, why, and when they are deleted. */
export const RENTAL_PRIVACY_LINE = `Your answers and files go to whoever posted this rental and to this site's admins, so they can choose a tenant. They are deleted ${RENTAL_APPLICATION_KEEP_DAYS} days after the rental comes off the site.`

export const RENTAL_APPLY_CLOSED = "This rental is not taking applications any more."

/** The whole "Not going ahead" email, fixed. */
export function notGoingAheadWords(property: { title: string }): string {
  return `Thank you for applying to rent ${property.title}. Your application will not be going ahead this time.`
}

/** One application as the dashboard and the agent's window show it. */
export type RentalApplication = {
  id: string
  propertyId: string
  propertyTitle: string
  propertySlug: string
  propertyEnded: boolean
  propertyEndedAt: Date | null
  name: string
  email: string
  phone: string
  moveIn: string
  people: number
  rentedBefore: string
  references: string
  creditCheckOk: boolean
  income: string
  files: { id: string; name: string; size: number }[]
  stage: RentalStage
  refusalSentAt: Date | null
  createdAt: Date
}

/** `mailed`: the applicant was emailed that it arrived. */
export type RentalApplyResult =
  | { sent: true; mailed: boolean }
  | { sent: false; problem?: string; problems?: RentalApplicationProblems }

/** What an applicant is shown for a fault. A refusal comes back as words of its own. */
export function getRentalApplyErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : ""
  return message.includes("HUMAN_CHECK_FAILED")
    ? "We could not confirm you are a person. Please try again."
    : "Your application could not be sent. Please try again."
}
