import type { ListingTypeColor } from "@/lib/directory/listing-types"
import type { PersonCardStyle } from "@/lib/directory-people/person-fields"

export const PERSON_ROLE_NAME_MAX = 60
export const PERSON_ROLE_INTRO_MAX = 600

/** A role's page is offered to search engines from this many listed people, the first or second role alike (Part 28). */
export const ROLE_PAGE_LISTED_FROM = 3

/** One of a site's roles, with how many people hold it, whatever their status. */
export type PeopleRole = {
  id: string
  name: string
  pluralName: string
  slug: string
  color: ListingTypeColor
  intro: string
  cardStyle: PersonCardStyle
  peopleCount: number
}

/** A first guess at the name for many, for the box to start on: "Dentist" to "Dentists", "Bakery" to "Bakeries". */
export function pluralGuess(name: string): string {
  const word = name.trim()
  if (!word) return ""
  if (/[^aeiou]y$/i.test(word)) return `${word.slice(0, -1)}ies`
  if (/(s|x|z|ch|sh)$/i.test(word)) return `${word}es`
  return `${word}s`
}
