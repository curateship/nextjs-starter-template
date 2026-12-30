import type { ListingTypeColor } from "@/lib/directory/listing-types"
import type { PhotoFocus } from "@/lib/directory-people/person-fields"

/**
 * What a visitor is sent about a person wherever a card, a row or a face shows
 * one (task people/01, Parts 19 to 22). It holds only what is drawn: never the
 * private email, a draft's name, or an answer their role doesn't have.
 */
export type PublicPersonCard = {
  id: string
  slug: string
  /** "Dr. Anna Lee, DDS". */
  name: string
  /** For the initials when there is no photo. */
  firstName: string
  lastName: string
  photo: string
  photoFocus: PhotoFocus
  /** The main role. Null for somebody whose role was deleted. */
  role: { name: string; slug: string; color: ListingTypeColor } | null
  /** The first place a visitor may be told about, and how many more there are. With none, "Serves Fernhill". */
  place: string
  morePlaces: number
  /** The one short answer their role shows on a card, such as "Takes new patients". */
  fact: string
  isNew: boolean
  featured: boolean
  /** Their page is claimed, so it carries the Confirmed tick (Part 50). */
  confirmed: boolean
  /** "1.2 km away" while the visitor measures from a place. */
  distance: string
}

/** The New tag stays off until the site has had people for this long, or everybody would be new (Part 22). */
export const NEW_TAG_QUIET_DAYS = 30

/** "24 dentists", or "1 dentist". A role's names are written with a capital, which reads wrong inside a sentence. */
export function peopleCountText(total: number, role?: { name: string; pluralName: string } | null): string {
  const one = role ? lowerFirst(role.name) : "person"
  const many = role ? lowerFirst(role.pluralName) : "people"
  return `${total} ${total === 1 ? one : many}`
}

/** "dentists" from "Dentists", but "DJs" stays as it is. */
export function lowerFirst(words: string): string {
  return /^\p{Lu}\p{Ll}/u.test(words) ? words.charAt(0).toLowerCase() + words.slice(1) : words
}

/** The start of some words, cut between two of them: "Anna fixes teeth…". */
export function startOfWords(words: string, most: number): string {
  const text = words.replace(/\s+/g, " ").trim()
  if (text.length <= most) return text
  const cut = text.slice(0, most)
  const space = cut.lastIndexOf(" ")
  return `${(space > most / 2 ? cut.slice(0, space) : cut).replace(/[\s,.;:]+$/, "")}…`
}
