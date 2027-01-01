import type { ListingTypeColor } from "@/lib/directory/listing-types"
import { cleanListingGallery, isSafeMediaUrl, MAX_LISTING_GALLERY_IMAGES } from "@/lib/directory/listing-details"
import type { SocialLink } from "@/lib/directory/contact-links"
import type { CustomValues } from "@/lib/directory/custom-fields"
import type { WrittenPageNode } from "@/lib/pages/written-page-body"

/**
 * What a person holds (task people/01, Parts 2 to 6), and the words for it.
 * Browser-safe: the dashboard, the public pages and the server all read it.
 */

export const PERSON_NAME_MAX = 100
export const PERSON_NAME_BEFORE_MAX = 30
export const PERSON_NAME_AFTER_MAX = 60
export const PERSON_OTHER_NAMES_MAX = 10
export const PERSON_TAGLINE_MAX = 200
export const PERSON_PHONE_MAX = 60
export const PERSON_LINK_MAX = 2000
export const PERSON_EMAIL_MAX = 255
export const PERSON_ROLES_MAX = 5
export const PERSON_PLACES_MAX = 10
export const PERSON_PLACE_NAME_MAX = 200
export const PERSON_PLACE_ADDRESS_MAX = 300
export const PERSON_GALLERY_MAX = MAX_LISTING_GALLERY_IMAGES
export const PERSON_SOCIAL_MAX = 10
export const PERSON_AREAS_MAX = 30
/** The people one event may show (Part 43). */
export const EVENT_PEOPLE_MAX = 20

/** Addresses under /people the site keeps for itself. */
export const RESERVED_PERSON_SLUGS: readonly string[] = ["role", "share-image", "contact-card"]

export const PERSON_STATUSES = ["draft", "published", "left"] as const
export type PersonStatus = (typeof PERSON_STATUSES)[number]

export const PERSON_STATUS_LABELS: Record<PersonStatus, string> = {
  draft: "Draft",
  published: "Published",
  left: "Off the lists",
}

export function readPersonStatus(value: unknown): PersonStatus {
  return PERSON_STATUSES.find((status) => status === value) ?? "draft"
}

/** Why somebody is off the lists (Part 16). Their page stays up and says it. */
export const LEFT_REASONS = ["retired", "moved", "passed", "none"] as const
export type LeftReason = (typeof LEFT_REASONS)[number]

export const LEFT_REASON_LABELS: Record<LeftReason, string> = {
  retired: "Retired",
  moved: "Moved away",
  passed: "Passed away",
  none: "No reason given",
}

/** What the person's page says. "In memory of" goes above the name, the others under it. */
export const LEFT_REASON_PAGE_WORDS: Record<LeftReason, string> = {
  retired: "Retired",
  moved: "No longer in the area",
  passed: "In memory of",
  none: "No longer listed",
}

export function readLeftReason(value: unknown): LeftReason | null {
  return LEFT_REASONS.find((reason) => reason === value) ?? null
}

/** How a role's people are drawn in a list (Part 20). */
export const PERSON_CARD_STYLES = ["portrait", "square", "list"] as const
export type PersonCardStyle = (typeof PERSON_CARD_STYLES)[number]

export const PERSON_CARD_STYLE_LABELS: Record<PersonCardStyle, string> = {
  portrait: "Tall portraits",
  square: "Squares",
  list: "Compact list",
}

export function readPersonCardStyle(value: unknown): PersonCardStyle {
  return PERSON_CARD_STYLES.find((style) => style === value) ?? "square"
}

/** The one button at the top of a person's page (Part 30). */
export const MAIN_BUTTONS = ["none", "book", "call", "website"] as const
export type MainButton = (typeof MAIN_BUTTONS)[number]

export const MAIN_BUTTON_LABELS: Record<MainButton, string> = {
  none: "None",
  book: "Book",
  call: "Call",
  website: "Website",
}

export function readMainButton(value: unknown): MainButton {
  return MAIN_BUTTONS.find((button) => button === value) ?? "none"
}

/** Why the main button shows nothing, for Admin. Null when it works or is None. */
export function mainButtonProblem(
  person: Pick<PersonDetails, "mainButton" | "bookUrl" | "phone" | "website">
): string | null {
  if (person.mainButton === "book" && !person.bookUrl.trim()) return "Add a booking link, or visitors see no button."
  if (person.mainButton === "call" && !person.phone.trim()) return "Add a phone number, or visitors see no button."
  if (person.mainButton === "website" && !person.website.trim()) return "Add a website, or visitors see no button."
  return null
}

/** A nickname, a maiden name or another spelling (Part 4). Every search reads it, shown or not. */
export type OtherName = { name: string; shown: boolean }

/** The spot every crop of the photo keeps in view, in percent. Null until somebody moves it. */
export type PhotoFocus = { x: number; y: number } | null

/** A role as a person carries it. */
export type PersonRole = {
  id: string
  name: string
  pluralName: string
  slug: string
  color: ListingTypeColor
  cardStyle: PersonCardStyle
}

/** What an admin, or the person themselves, writes. Roles, places and areas are kept beside it. */
export type PersonDetails = {
  firstName: string
  lastName: string
  nameBefore: string
  nameAfter: string
  otherNames: OtherName[]
  tagline: string
  body: WrittenPageNode
  photo: string
  photoFocus: PhotoFocus
  gallery: string[]
  phone: string
  website: string
  socialLinks: SocialLink[]
  mainButton: MainButton
  bookUrl: string
  customValues: CustomValues
}

const oneLine = (value: string) => value.replace(/\s+/g, " ").trim()

/** "Anna Lee", with either half allowed to be empty. */
export function personName(person: { firstName: string; lastName: string }): string {
  return oneLine(`${person.firstName} ${person.lastName}`)
}

/** "Dr. Anna Lee, DDS". */
export function personFullName(
  person: Pick<PersonDetails, "firstName" | "lastName" | "nameBefore" | "nameAfter">
): string {
  const name = oneLine(`${person.nameBefore} ${person.firstName} ${person.lastName}`)
  return person.nameAfter.trim() ? `${name}, ${person.nameAfter.trim()}` : name
}

/** "AL". One name gives one letter. */
export function personInitials(person: { firstName: string; lastName: string }): string {
  const first = (value: string) => Array.from(value.trim().replace(/^[^\p{L}\p{N}]+/u, ""))[0] ?? ""
  return `${first(person.firstName)}${first(person.lastName)}`.toUpperCase()
}

/** Everything a search looks in: the names both ways round and every other name. */
export function personSearchText(person: Pick<PersonDetails, "firstName" | "lastName" | "otherNames">): string {
  return [personName(person), ...person.otherNames.map((other) => other.name)].map((name) => name.toLowerCase()).join("\n")
}

export function cleanOtherNames(value: unknown): OtherName[] {
  if (!Array.isArray(value)) return []
  const names: OtherName[] = []
  const seen = new Set<string>()
  for (const raw of value) {
    if (!raw || typeof raw !== "object") continue
    const { name, shown } = raw as Record<string, unknown>
    const words = typeof name === "string" ? oneLine(name).slice(0, PERSON_NAME_MAX) : ""
    if (!words || seen.has(words.toLowerCase())) continue
    seen.add(words.toLowerCase())
    names.push({ name: words, shown: shown === true })
    if (names.length === PERSON_OTHER_NAMES_MAX) break
  }
  return names
}

export function cleanPhotoFocus(value: unknown): PhotoFocus {
  if (!value || typeof value !== "object") return null
  const { x, y } = value as Record<string, unknown>
  const percent = (raw: unknown) => (typeof raw === "number" && Number.isFinite(raw) ? Math.min(100, Math.max(0, Math.round(raw))) : null)
  const [left, top] = [percent(x), percent(y)]
  return left === null || top === null ? null : { x: left, y: top }
}

export function cleanPersonPhoto(value: unknown): string {
  const url = typeof value === "string" ? value.trim().slice(0, 600) : ""
  return isSafeMediaUrl(url) ? url : ""
}

export function cleanPersonGallery(value: unknown): string[] {
  return cleanListingGallery(value, PERSON_GALLERY_MAX)
}

/** Why this person can't be published yet, or null. A photo is never needed (Part 19 draws initials). */
export function personPublishProblem(person: { firstName: string; lastName: string; roles: readonly unknown[] }): string | null {
  if (!personName(person)) return "Add a name first."
  if (!person.roles.length) return "Add a role first."
  return null
}

/** What a published person still lacks (Part 14). Having no place at all is not a gap: the link is optional. */
export const PERSON_GAPS = ["photo", "writeUp", "role", "closed"] as const
export type PersonGap = (typeof PERSON_GAPS)[number]

export const PERSON_GAP_LABELS: Record<PersonGap, string> = {
  photo: "No photo",
  writeUp: "No description",
  role: "No role",
  closed: "Every place is closed",
}
