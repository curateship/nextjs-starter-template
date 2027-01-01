import { looksLikeEmail } from "@/lib/directory/submission-fields"
import { DAY_MS } from "@/lib/format/format-time"
import { cleanApplicantLine, cleanApplicantText } from "@/lib/jobs/application-fields"

/**
 * What "Ask about this property" asks for, and the stages whoever answers
 * moves an enquiry through (task real-estate/01, Parts 32 and 33). Read by the
 * form, the dashboard, the agent's window and the server.
 */

export const ENQUIRY_NAME_MAX = 120
export const ENQUIRY_EMAIL_MAX = 255
export const ENQUIRY_MESSAGE_MAX = 3000

/** Tyler, 22 Dec 2026: "Enquiries 90 days", counted from the day the property ends. */
export const ENQUIRY_KEEP_DAYS = 90

/**
 * When an enquiry or a viewing booking on an ended property is deleted: the
 * moment the background step's cutoff passes it (`forgetOldEnquiries` in
 * `src/server/real-estate/enquiries.ts`), said as a day on the record's
 * footer.
 */
export function enquiryDeletedOn(propertyEndedAt: Date | string): Date {
  return new Date(new Date(propertyEndedAt).getTime() + ENQUIRY_KEEP_DAYS * DAY_MS)
}

export const ENQUIRY_STAGES = ["new", "replied", "viewing_booked", "done"] as const
export type EnquiryStage = (typeof ENQUIRY_STAGES)[number]
export const ENQUIRY_STAGE_LABELS: Record<EnquiryStage, string> = {
  new: "New",
  replied: "Contacted",
  viewing_booked: "Viewing booked",
  done: "Done",
}

export function readEnquiryStage(value: unknown): EnquiryStage {
  return ENQUIRY_STAGES.find((stage) => stage === value) ?? "new"
}

export type EnquiryInput = {
  name: string
  email: string
  message: string
  wantsViewing: boolean
  /** The unit of a building the visitor picked. The server keeps it only when the building has a free unit of that name. */
  unitName?: string
}

export type EnquiryProblems = Partial<Record<"name" | "email" | "message", string>>

/**
 * One address and nothing else. It becomes the reply-to of the poster's email,
 * where a comma or a bracket could name a second person.
 */
export function isOneEmail(typed: string): boolean {
  const email = typed.trim()
  return looksLikeEmail(email) && !/[\s,;<>"]/.test(email)
}

/** Everything wrong with an enquiry, by box, so the form can mark each one. */
export function enquiryProblems(input: EnquiryInput): EnquiryProblems {
  const problems: EnquiryProblems = {}
  if (!cleanApplicantLine(input.name, ENQUIRY_NAME_MAX)) problems.name = "Add your name."
  if (!isOneEmail(input.email)) problems.email = "Add an email they can reply to."
  if (!cleanApplicantText(input.message, ENQUIRY_MESSAGE_MAX)) problems.message = "Write your message."
  return problems
}

/** The enquiry as it is kept: one-line name, lower-case email, the message with its line breaks. */
export function cleanEnquiry(input: EnquiryInput): EnquiryInput {
  return {
    name: cleanApplicantLine(input.name, ENQUIRY_NAME_MAX),
    email: input.email.trim().toLowerCase().slice(0, ENQUIRY_EMAIL_MAX),
    message: cleanApplicantText(input.message, ENQUIRY_MESSAGE_MAX),
    wantsViewing: input.wantsViewing,
    unitName: (input.unitName ?? "").trim(),
  }
}

/** The line under the form: who sees the details, why, and when they are deleted. */
export const ENQUIRY_PRIVACY_LINE = `Your name, email and message go to whoever posted this property and to this site's admins, so they can answer you. They are deleted ${ENQUIRY_KEEP_DAYS} days after the property comes off the site.`

export const ENQUIRIES_CLOSED = "This property is not taking enquiries any more."
export const ENQUIRY_PERSON_BUSY = "You have sent a lot of enquiries in the last hour. Please try again in an hour."
export const ENQUIRY_PROPERTY_BUSY = "This property has had a lot of enquiries in the last hour. Please try again later."
const ENQUIRY_FAILED = "Your message could not be sent. Please try again later."

/** "Queen West Lofts, unit 310", or the title alone for a property with no units. */
export function askedAboutText(enquiry: { propertyTitle: string; unitName: string }): string {
  return enquiry.unitName ? `${enquiry.propertyTitle}, unit ${enquiry.unitName}` : enquiry.propertyTitle
}

/** One enquiry as the dashboard and the agent's window show it. */
export type RealEstateEnquiry = {
  id: string
  propertyId: string
  propertyTitle: string
  propertySlug: string
  /** Whether the property has come off the site, and when. */
  propertyEnded: boolean
  propertyEndedAt: Date | null
  name: string
  email: string
  message: string
  /** The unit of a building they asked about, or "". */
  unitName: string
  wantsViewing: boolean
  stage: EnquiryStage
  createdAt: Date
}

/** One line of My enquiries. It never carries the stage. */
export type MyEnquiry = {
  id: string
  propertyTitle: string
  propertySlug: string
  /** Whether the property is still up. */
  up: boolean
  /** "Sold", "Rented" or "No longer available" once it is not. */
  endedWords: string
  askedAt: Date
}

/** What the visitor is shown for a fault. A refusal comes back as words of its own. */
export function getEnquiryErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : ""
  return message.includes("HUMAN_CHECK_FAILED") ? "We could not confirm you are a person. Please try again." : ENQUIRY_FAILED
}
