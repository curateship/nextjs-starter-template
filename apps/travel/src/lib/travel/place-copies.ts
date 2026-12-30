import type { Place } from "@/lib/travel/rules"

/**
 * A place can be kept twice: on a trip, and in Places. These are the details a
 * change to one is offered to the other for (Travel features 11, part 29).
 * Notes, the photo, stars, Must do and times never go across.
 */
export const COPIED_FIELDS = ["title", "typeId", "place", "website", "menuUrl", "phone"] as const
export type CopiedField = (typeof COPIED_FIELDS)[number]

type Copy = { title: string; typeId: string | null; place: Place | null; website: string | null; menuUrl: string | null; phone: string | null }

/** After a change on a trip's activity: the saved place that still says otherwise. No fields means it says the same again. */
export type SavedCopy = { savedPlaceId: string; fields: CopiedField[] }
/** After a change in Places: the activities that still say otherwise, on trips that aren't over. */
export type TripCopies = { copies: { activityId: string; tripId: string; tripName: string }[]; fields: CopiedField[] }

/** A place's stars and price on Google change by themselves, so only what a person sees as the address counts. */
const valueOf = (copy: Copy, field: CopiedField) =>
  field === "place" ? JSON.stringify(copy.place && [copy.place.name, copy.place.address, copy.place.placeId ?? null]) : copy[field]

const differs = (a: Copy, b: Copy, field: CopiedField) => valueOf(a, field) !== valueOf(b, field)

export const changedFields = (before: Copy, after: Copy) => COPIED_FIELDS.filter((field) => differs(before, after, field))
/** Of the fields that changed, the ones the other copy hasn't got. */
export const fieldsToCarry = (changed: readonly CopiedField[], after: Copy, other: Copy) => changed.filter((field) => differs(after, other, field))

const FIELD_NAMES: Record<CopiedField, string> = { title: "Name", typeId: "Type", place: "Address", website: "Website", menuUrl: "Menu", phone: "Phone" }

/** "Phone", or "Address" for a place picked on Google, which brings its website and phone along. */
export const changedName = (fields: readonly CopiedField[]) => FIELD_NAMES[fields.includes("place") ? "place" : fields[0]]

/** "Change it on Japan, 6 days too?", or "Change it on 2 trips too?" */
export function onTripsQuestion({ copies }: TripCopies) {
  const trips = new Set(copies.map((copy) => copy.tripId))
  return `Change it on ${trips.size === 1 ? copies[0].tripName : `${trips.size} trips`} too?`
}
