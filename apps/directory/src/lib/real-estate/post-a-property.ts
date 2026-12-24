/**
 * The limits of Post a property (task real-estate/01, Part 13), read by the
 * form and by the server so both stop at the same place.
 */

/** How many photos the form takes. Somebody with no account cannot open the media library, so they come with the form. */
export const POST_PHOTOS_MAX = 10
export const POST_PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"]
const POST_PHOTO_MAX_BYTES = 5 * 1024 * 1024
/** Properties one visitor may send in an hour, and as many again to one email address. */
export const POSTS_PER_HOUR = 5
/** Properties a site takes through the form in an hour, from everybody together. */
export const SITE_POSTS_PER_HOUR = 30
/** How many times an hour one address can have its "confirm your email" link sent again. */
export const CONFIRM_RESENDS_PER_HOUR = 3
/** How long the "confirm your email" link works, in days. */
export const CONFIRM_DAYS = 3

/** The hidden box a person never sees. A bot fills every box it finds. */
export const POST_TRAP = "homepage"

/** A photo that cannot be taken, in words, or null when it is fine. */
export function postPhotoProblem(file: { name?: string; type: string; size: number }): string | null {
  const name = file.name?.trim() || "A photo"
  if (!POST_PHOTO_TYPES.includes(file.type)) return `${name} has to be a JPG, PNG or WebP picture.`
  if (file.size > POST_PHOTO_MAX_BYTES) return `${name} is bigger than 5 MB. Try a smaller one.`
  if (file.size === 0) return `${name} is empty.`
  return null
}
