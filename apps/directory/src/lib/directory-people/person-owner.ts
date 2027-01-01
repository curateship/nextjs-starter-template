import { cleanCustomValues, formCustomValues, type CustomSection } from "@/lib/directory/custom-fields"
import type { ListingStatus } from "@/lib/directory/listing-status"
import { cleanOtherNames, type PersonDetails } from "@/lib/directory-people/person-fields"
import type { ReviewStatus } from "@/lib/directory/review-status"

/**
 * What somebody may change about their own claimed page (task people/01, Part
 * 49), in the order the boxes stand. Their roles, their address and whether
 * the page is up stay the admin's. Browser-safe.
 */
export const PERSON_OWNER_FIELDS = [
  { key: "firstName", label: "First name" },
  { key: "lastName", label: "Last name" },
  { key: "nameBefore", label: "Before the name" },
  { key: "nameAfter", label: "After the name" },
  { key: "otherNames", label: "Other names" },
  { key: "tagline", label: "One line" },
  { key: "photo", label: "Main photo" },
  { key: "gallery", label: "More photos" },
  { key: "body", label: "Description" },
  { key: "phone", label: "Phone" },
  { key: "website", label: "Website" },
  { key: "socialLinks", label: "Social links" },
  { key: "mainButton", label: "Main button" },
  { key: "bookUrl", label: "Booking link" },
  { key: "places", label: "Places" },
  { key: "areaIds", label: "Areas they serve" },
  { key: "customValues", label: "Other details" },
] as const satisfies readonly { key: keyof PersonDetails | "places" | "areaIds"; label: string }[]

export type PersonOwnerField = (typeof PERSON_OWNER_FIELDS)[number]["key"]

/** A place as a change holds it: a listing's id alone, or a typed name and address. */
export type OwnerPlace = { listingId: string | null; name: string; address: string }

export type PersonOwnerDetails = Pick<PersonDetails, Exclude<PersonOwnerField, "places" | "areaIds">> & {
  places: OwnerPlace[]
  areaIds: string[]
}
export type PersonOwnerChanges = Partial<PersonOwnerDetails>

/** What a site offers in somebody's boxes: the fields of their roles, and its neighbourhoods. */
export type OwnerChoices = { fields: CustomSection[]; neighbourhoods: { id: string; name: string }[] }

export function ownerPlace(place: OwnerPlace): OwnerPlace {
  return place.listingId
    ? { listingId: place.listingId, name: "", address: "" }
    : { listingId: null, name: place.name, address: place.address }
}

/** The site's own fields as the boxes hold them: only those of their roles, each filled in or blank. */
export function ownerAnswers(choices: OwnerChoices, values: unknown): PersonDetails["customValues"] {
  return formCustomValues(choices.fields, cleanCustomValues(choices.fields, values))
}

/** Areas in the site's own order, so ticking one off and on again is no change. */
export function ownerAreas(choices: OwnerChoices, ids: readonly string[]): string[] {
  return choices.neighbourhoods.filter((area) => ids.includes(area.id)).map((area) => area.id)
}

/** A place on a listing that isn't published. Visitors don't see it, so its holder isn't told of it either. */
export const isHiddenPlace = (place: { listingStatus: ListingStatus | null }) => place.listingStatus === "draft"

/** Only what somebody may change themselves, out of a whole person. */
export function ownerDetailsOf(
  person: PersonDetails & { places: (OwnerPlace & { listingStatus: ListingStatus | null })[]; areas: { id: string }[] },
  choices: OwnerChoices
): PersonOwnerDetails {
  return {
    firstName: person.firstName,
    lastName: person.lastName,
    nameBefore: person.nameBefore,
    nameAfter: person.nameAfter,
    otherNames: cleanOtherNames(person.otherNames),
    tagline: person.tagline,
    photo: person.photo,
    gallery: person.gallery,
    body: person.body,
    phone: person.phone,
    website: person.website,
    socialLinks: person.socialLinks,
    mainButton: person.mainButton,
    bookUrl: person.bookUrl,
    places: person.places.filter((place) => !isHiddenPlace(place)).map(ownerPlace),
    areaIds: ownerAreas(choices, person.areas.map((area) => area.id)),
    customValues: ownerAnswers(choices, person.customValues),
  }
}

/** The fields where `next` says something else than `now`. Each is compared as text, so both have to be cleaned. */
export function ownerChangesBetween(now: PersonOwnerDetails, next: PersonOwnerDetails): PersonOwnerChanges {
  return Object.fromEntries(
    PERSON_OWNER_FIELDS.filter(({ key }) => JSON.stringify(now[key]) !== JSON.stringify(next[key])).map(({ key }) => [key, next[key]])
  ) as PersonOwnerChanges
}

/** Where a visitor stands with one person's page, for "Is this you?" on it. */
export type PersonClaimDoor = {
  /** Somebody looks after the page already. Never says who. */
  claimed: boolean
  /** Where this visitor's own claim stands, if they made one. */
  mine: ReviewStatus | null
  signedIn: boolean
  /** A listing of theirs this person works at, so "This is me" needs no email (Part 51). */
  through: { id: string; title: string } | null
}
