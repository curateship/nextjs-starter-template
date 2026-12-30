import { eq } from "drizzle-orm"

import { db, type CustomShellDb } from "@/server/db"
import type { TripCopies } from "@/lib/travel/place-copies"
import { readMapsLink } from "@/server/travel/maps-link"
import { tripCopiesOf } from "@/server/travel/place-copies"
import {
  checkRoomToSave,
  createSavedPlace,
  refuseAlreadySaved,
  requireSavedPlace,
  toSavedPlace,
  type SavedPlace,
} from "@/server/travel/saved-places"
import { travelSavedPlaces } from "@/server/travel/schema"
import { checkTypeId } from "@/server/travel/types"

/**
 * A Google Maps link as a saved place, with no trip needed (Travel features
 * 7, parts 1 and 3). The link is read the way a card's is
 * (`maps-link.ts`), less its opening hours, which a saved place doesn't keep.
 */

/** What a link couldn't give a saved place. */
const missingFrom = (missing: readonly string[]) => missing.filter((each) => each !== "opening hours")

/**
 * A new saved place from a Maps link, from New place. A name typed and a type
 * picked win over the link's. A place already in Places, or a link that
 * can't be read, makes nothing and says why. The limit and the type are
 * checked first, so a refusal spends no Google lookup.
 */
export async function createSavedPlaceFromLink(
  userId: string,
  input: { link: string; title: string; typeId: string | null },
  database: CustomShellDb = db
) {
  await checkRoomToSave(userId, database)
  await checkTypeId(userId, input.typeId, database)
  const read = await readMapsLink(
    userId,
    input.link,
    {
      refuseSame: (place) => refuseAlreadySaved(userId, place, null, database),
      wantsType: !input.typeId,
      wantsPicture: true,
    },
    database
  )
  const { id } = await createSavedPlace(
    userId,
    {
      title: input.title || read.title,
      typeId: input.typeId ?? read.typeId,
      place: read.place,
      city: read.city,
      website: read.website,
      phone: read.phone,
      photoUrl: read.photoUrl,
    },
    database
  )
  return { id, missing: missingFrom(read.missing) }
}

/**
 * Fills a saved place from a Maps link: its name, type and whole place, and
 * its website and phone when the link has them. The picture is filled only
 * when it has none, so an uploaded one stays. Answers with the place as saved,
 * and with the trips it is on, as `updateSavedPlace` does.
 */
export async function fillSavedPlaceFromLink(
  userId: string,
  input: { savedPlaceId: string; link: string },
  database: CustomShellDb = db
): Promise<{ place: SavedPlace; missing: string[]; onTrips: TripCopies | null }> {
  const saved = await requireSavedPlace(userId, input.savedPlaceId, database)
  const read = await readMapsLink(
    userId,
    input.link,
    {
      refuseSame: (place) => refuseAlreadySaved(userId, place, saved.id, database),
      wantsType: true,
      wantsPicture: !saved.photoUrl,
    },
    database
  )
  const values = {
    title: read.title,
    ...(read.typeId ? { typeId: read.typeId } : {}),
    place: read.place,
    // A city typed by hand stays.
    ...(saved.cityByHand ? {} : read.city),
    ...(read.website ? { website: read.website } : {}),
    ...(read.phone ? { phone: read.phone } : {}),
    ...(read.photoUrl ? { photoUrl: read.photoUrl, photoCredit: null } : {}),
  }
  const onTrips = await tripCopiesOf(userId, saved, { ...saved, ...values }, database)
  const [filled] = await database
    .update(travelSavedPlaces)
    .set(values)
    .where(eq(travelSavedPlaces.id, saved.id))
    .returning()
  return { place: toSavedPlace(filled), missing: missingFrom(read.missing), onTrips }
}
