import { looksLikeEmail } from "@/lib/directory/submission-fields"
import { readRealEstateDraft, type RealEstateDraft, type RealEstateDraftField } from "@/lib/real-estate/real-estate-draft"
import {
  AGENT_CONSENT_MISSING,
  AGENT_TITLE_MISSING,
  BROKERAGE_MISSING,
  emptyRentalDetails,
  OWNER_TICK_MISSING,
  PRICE_MISSING,
} from "@/lib/real-estate/real-estate-fields"

/**
 * What stops a poster's form from being sent, by box (task real-estate/01,
 * Parts 10 and 13). The words show under each box, and a refused Send puts
 * the cursor on the first one, so both read the same answer.
 *
 * A box is named by the end of its id: `price` is `#owner-property-price` in
 * the agent's window and `#post-property-price` on the Post a property page.
 */

/** The property's own boxes that can stop a Send, in the order both forms show them. */
const PROPERTY_BOXES = ["title", "price", "lease", "beds", "baths", "size", "address", "video"] as const
const AGENT_BOXES = [...PROPERTY_BOXES, "brokerage", "agent-title", "enquiry-email", "consent"] as const
const OWNER_BOXES = [...PROPERTY_BOXES, "name", "email", "owns"] as const

type Problems<Box extends string> = Partial<Record<Box, string>>
export type PropertyProblems = Problems<(typeof PROPERTY_BOXES)[number]>

/** A building's rent and rooms are its units', so these boxes are not on its form. */
const UNIT_FIELDS: readonly RealEstateDraftField[] = ["price", "beds", "baths", "size"]

/**
 * The draft as details, or why it cannot be read. What was left in a box a
 * building does not show is dropped: nobody could get to it to fix it.
 */
export function readPosterDraft(draft: RealEstateDraft, building: boolean): ReturnType<typeof readRealEstateDraft> {
  // A sale has no rental answers. The form keeps the ones typed before For
  // sale was picked, and a hidden one must never stop the sale.
  const read = readRealEstateDraft(draft.deal === "sale" ? { ...draft, ...emptyRentalDetails(), lease: "" } : draft)
  return building && read.problem !== null && UNIT_FIELDS.includes(read.field)
    ? readPosterDraft({ ...draft, [read.field]: "" }, building)
    : read
}

/** What is wrong with the property itself. An empty box is only wrong once Send was clicked. */
function propertyProblems(draft: RealEstateDraft, building: boolean, tried: boolean): PropertyProblems {
  const read = readPosterDraft(draft, building)
  return {
    ...(tried && !draft.title.trim() ? { title: "Give the property a title." } : {}),
    ...(tried && !building && !draft.price.trim() ? { price: PRICE_MISSING } : {}),
    ...(tried && !draft.address.trim() ? { address: "Add the street address, so people know where it is." } : {}),
    // The enquiry email is on the agent's own card, which marks it itself.
    ...(read.problem !== null && read.field !== "email" ? { [read.field]: read.problem } : {}),
  }
}

/** Everything wrong in an agent's window. */
export function agentFormProblems(
  draft: RealEstateDraft,
  { building, consent, tried }: { building: boolean; consent: boolean; tried: boolean }
): Problems<(typeof AGENT_BOXES)[number]> {
  const email = draft.enquiryEmail.trim()
  return {
    ...propertyProblems(draft, building, tried),
    ...(tried && !draft.brokerageName.trim() ? { brokerage: BROKERAGE_MISSING } : {}),
    ...(tried && !draft.agentTitle ? { "agent-title": AGENT_TITLE_MISSING } : {}),
    ...(email && !looksLikeEmail(email)
      ? { "enquiry-email": "That is not an email address." }
      : tried && !email
        ? { "enquiry-email": "Add the email enquiries go to." }
        : {}),
    ...(tried && !consent ? { consent: AGENT_CONSENT_MISSING } : {}),
  }
}

/** Everything wrong on the Post a property page. */
export function ownerFormProblems(
  draft: RealEstateDraft,
  { name, email, owns, tried }: { name: string; email: string; owns: boolean; tried: boolean }
): Problems<(typeof OWNER_BOXES)[number]> {
  return {
    ...propertyProblems(draft, false, tried),
    ...(tried && !name.trim() ? { name: "Add your name." } : {}),
    ...(tried && !looksLikeEmail(email) ? { email: "Add your email." } : {}),
    ...(tried && !owns ? { owns: OWNER_TICK_MISSING } : {}),
  }
}

/** The first box with a problem, from the top of the form down, or null when it can be sent. */
export const firstAgentBox = (problems: ReturnType<typeof agentFormProblems>) =>
  AGENT_BOXES.find((box) => problems[box]) ?? null
export const firstOwnerBox = (problems: ReturnType<typeof ownerFormProblems>) =>
  OWNER_BOXES.find((box) => problems[box]) ?? null
