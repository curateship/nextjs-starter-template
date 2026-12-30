import { and, eq } from "drizzle-orm"
import sharp from "sharp"

import { LISTING_SHARE_IMAGE_HEIGHT } from "@/lib/directory/listing-share-image"
import { personFullName, personInitials } from "@/lib/directory-people/person-fields"
import { PHOTO_FOCUS_START } from "@/lib/directory-people/person-photo"
import { PERSON_SHARE_PHOTO_WIDTH, personShareImagePath, renderPersonShareImage } from "@/lib/directory-people/person-share-image"
import type { enforceRateLimit } from "@/server/auth/rate-limit"
import { db, type CustomShellDb } from "@/server/db"
import type { VisitorSite } from "@/server/directory/public"
import { publicShareImageResponse } from "@/server/directory/share-image"
import { peoplePagesOnSite, publicPeopleView } from "@/server/directory-people/access"
import { visiblePlacesOf } from "@/server/directory-people/cards"
import { readPeople, type SitePerson } from "@/server/directory-people/people"
import { personShareVersion } from "@/server/directory-people/public"
import { directoryPeople } from "@/server/directory-people/schema"
import { storagePathForUrl } from "@/server/media/library"
import { getFromR2 } from "@/server/media/storage"

/** A photo bigger than this is not read into memory for a card. */
const MAX_PHOTO_BYTES = 25_000_000
const MAX_PHOTO_PIXELS = 50_000_000

/** Reads one of this app's own stored files. Any other address answers null, so this can never fetch for somebody. */
export async function readStoredPhoto(url: string): Promise<Uint8Array | null> {
  const path = await storagePathForUrl(url)
  if (!path) return null
  const object = await getFromR2(path)
  if (!object.Body || (object.ContentLength ?? 0) > MAX_PHOTO_BYTES) return null
  return new Uint8Array(await object.Body.transformToByteArray())
}

/** The photo cut to the card's shape around the spot the admin picked, as a data address. */
export async function photoForShareImage(data: Uint8Array, focus: SitePerson["photoFocus"]): Promise<string> {
  const upright = await sharp(data, { failOn: "error", limitInputPixels: MAX_PHOTO_PIXELS }).rotate().toBuffer({ resolveWithObject: true })
  const { width, height } = upright.info
  const scale = Math.max(PERSON_SHARE_PHOTO_WIDTH / width, LISTING_SHARE_IMAGE_HEIGHT / height)
  const wide = Math.max(PERSON_SHARE_PHOTO_WIDTH, Math.round(width * scale))
  const tall = Math.max(LISTING_SHARE_IMAGE_HEIGHT, Math.round(height * scale))
  const { x, y } = focus ?? PHOTO_FOCUS_START
  const cut = await sharp(upright.data, { limitInputPixels: MAX_PHOTO_PIXELS })
    .resize(wide, tall, { fit: "fill" })
    .extract({
      // The same sum a browser does for `object-position`.
      left: Math.round(((wide - PERSON_SHARE_PHOTO_WIDTH) * x) / 100),
      top: Math.round(((tall - LISTING_SHARE_IMAGE_HEIGHT) * y) / 100),
      width: PERSON_SHARE_PHOTO_WIDTH,
      height: LISTING_SHARE_IMAGE_HEIGHT,
    })
    .flatten({ background: "#ffffff" })
    .jpeg({ quality: 82 })
    .toBuffer()
  return `data:image/jpeg;base64,${cut.toString("base64")}`
}

/**
 * The drawn picture for sharing a person, at /people/share-image/<address>
 * (task people/01, Part 33). Drawn only while the People page is open to
 * everyone. A photo that can't be read gives way to the initials.
 */
export function personShareImageResponse(input: {
  request: Request
  site: VisitorSite | null
  slug: string
  requestAddress: string
  database?: CustomShellDb
  limit?: typeof enforceRateLimit
  readPhoto?: typeof readStoredPhoto
}): Promise<Response> {
  const readPhoto = input.readPhoto ?? readStoredPhoto
  return publicShareImageResponse({
    ...input,
    kind: "person",
    path: personShareImagePath,
    read: async (site, slug, database = db) => {
      const view = await publicPeopleView(site.id, database)
      if (!view) return null
      const [person] = await readPeople(and(peoplePagesOnSite(site.id), eq(directoryPeople.slug, slug)), database, { limit: 1 })
      if (!person) return null
      const photo = person.photo
        ? await readPhoto(person.photo)
            .then((data) => (data ? photoForShareImage(data, person.photoFocus) : null))
            .catch(() => null)
        : null
      const [main] = person.roles
      return {
        svg: renderPersonShareImage({
          name: personFullName(person),
          role: main?.name ?? "",
          place: visiblePlacesOf(person, view)[0]?.name ?? "",
          initials: personInitials(person),
          color: main?.color ?? "slate",
          siteName: site.name,
          accentColor: site.accentColor ?? "",
          photo,
        }),
        version: personShareVersion(site, person, view),
      }
    },
  })
}
