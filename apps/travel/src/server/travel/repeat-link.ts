import type { CreateRepeatInput, RepeatPatch } from "@/lib/travel/repeat-schemas"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { db, type CustomShellDb } from "@/server/db"
import { readMapsLink, type LinkRead } from "@/server/travel/maps-link"
import { savedGooglePhoto, takesPhoto } from "@/server/travel/place-photo"
import { createRepeat, requireRepeat, setRepeatPhotos, updateRepeat } from "@/server/travel/repeats"

/**
 * A repeat's place from a Google Maps link or from the place search, read the
 * way a card's is (Travel features 9, part 11). A repeat may share its place
 * with a card: a gym visited once and gone to every day are both real.
 */

const anyPlace = async () => undefined

/** What a link gives a repeat, less what was typed or picked. */
function patchOf(read: LinkRead, { title, type }: { title: boolean; type: boolean }): RepeatPatch {
  return {
    ...(title ? {} : { title: read.title }),
    ...(read.typeId && !type ? { typeId: read.typeId } : {}),
    place: read.place,
    ...(read.openingHours !== undefined ? { openingHours: read.openingHours } : {}),
    ...(read.website ? { website: read.website } : {}),
    ...(read.phone ? { phone: read.phone } : {}),
  }
}

/** Fills an open repeat, its picture only when it has none. */
export async function fillRepeatFromLink(
  userId: string,
  input: { repeatId: string; fromDay: number | null; link: string },
  database: CustomShellDb = db,
  kept = { title: false, type: false }
) {
  const { repeat } = await requireRepeat(userId, input.repeatId, database)
  const read = await readMapsLink(userId, input.link, { refuseSame: anyPlace, wantsType: !kept.type, wantsPicture: !repeat.photoUrl }, database)
  await updateRepeat(userId, { repeatId: repeat.id, fromDay: input.fromDay, patch: patchOf(read, kept) }, database)
  if (read.photoUrl) await setRepeatPhotos(userId, { repeatId: repeat.id, photos: [{ url: read.photoUrl, credit: null }] }, database)
  return { missing: read.missing }
}

/**
 * New activity with a Maps link and Repeat set. It is made first, named as
 * typed, so a link that can't be read leaves it to fill by hand, and `failed`
 * says why, as it does for a card.
 */
export async function createRepeatFromLink(
  userId: string,
  { link, ...input }: CreateRepeatInput & { link: string },
  database: CustomShellDb = db
): Promise<{ id: string; missing: string[]; failed?: string }> {
  const { id } = await createRepeat(userId, { ...input, title: input.title || "New place" }, database)
  try {
    const kept = { title: input.title !== "", type: Boolean(input.typeId) }
    return { id, ...(await fillRepeatFromLink(userId, { repeatId: id, fromDay: null, link }, database, kept)) }
  } catch (error) {
    return { id, missing: [], failed: getTravelErrorMessage(error) }
  }
}

/** The picked place's Google photo, when the repeat has no picture. */
export async function fillRepeatPhoto(userId: string, input: { repeatId: string; photoName: string }, database: CustomShellDb = db) {
  const { repeat } = await requireRepeat(userId, input.repeatId, database)
  if (!takesPhoto(repeat, input.photoName)) return { photo: false }
  const url = await savedGooglePhoto(userId, input.photoName, repeat.title, database)
  if (!url) return { photo: false }
  await setRepeatPhotos(userId, { repeatId: repeat.id, photos: [{ url, credit: null }] }, database)
  return { photo: true }
}
