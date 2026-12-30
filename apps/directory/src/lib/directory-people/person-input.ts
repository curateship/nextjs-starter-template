import { z } from "zod"

import type { CustomValues } from "@/lib/directory/custom-fields"
import {
  MAIN_BUTTONS,
  PERSON_GALLERY_MAX,
  PERSON_LINK_MAX,
  PERSON_NAME_AFTER_MAX,
  PERSON_NAME_BEFORE_MAX,
  PERSON_NAME_MAX,
  PERSON_OTHER_NAMES_MAX,
  PERSON_PHONE_MAX,
  PERSON_PLACE_ADDRESS_MAX,
  PERSON_PLACE_NAME_MAX,
  PERSON_PLACES_MAX,
  PERSON_SOCIAL_MAX,
  PERSON_TAGLINE_MAX,
} from "@/lib/directory-people/person-fields"
import type { WrittenPageNode } from "@/lib/pages/written-page-body"

/**
 * A person's fields as a door takes them. It checks shapes and lengths; the
 * server's own cleaning decides what is kept.
 */
export const personDetailsShape = {
  firstName: z.string().max(PERSON_NAME_MAX),
  lastName: z.string().max(PERSON_NAME_MAX),
  nameBefore: z.string().max(PERSON_NAME_BEFORE_MAX),
  nameAfter: z.string().max(PERSON_NAME_AFTER_MAX),
  otherNames: z.array(z.object({ name: z.string().max(PERSON_NAME_MAX), shown: z.boolean() })).max(PERSON_OTHER_NAMES_MAX),
  tagline: z.string().max(PERSON_TAGLINE_MAX),
  body: z.custom<WrittenPageNode>((value) => typeof value === "object" && value !== null && !Array.isArray(value)),
  photo: z.string().max(600),
  photoFocus: z.object({ x: z.number().min(0).max(100), y: z.number().min(0).max(100) }).nullable(),
  gallery: z.array(z.string().max(2000)).max(PERSON_GALLERY_MAX),
  phone: z.string().max(PERSON_PHONE_MAX),
  website: z.string().max(PERSON_LINK_MAX),
  socialLinks: z
    .array(z.object({ id: z.string().max(60), platform: z.string().max(100), url: z.string().max(PERSON_LINK_MAX) }))
    .max(PERSON_SOCIAL_MAX),
  mainButton: z.enum(MAIN_BUTTONS),
  bookUrl: z.string().max(PERSON_LINK_MAX),
  customValues: z.custom<CustomValues>((value) => typeof value === "object" && value !== null && !Array.isArray(value)),
}

export const personPlaceInput = z.object({
  listingId: z.string().min(1).max(36).nullable(),
  name: z.string().max(PERSON_PLACE_NAME_MAX).optional(),
  address: z.string().max(PERSON_PLACE_ADDRESS_MAX).optional(),
})

export const personPlacesInput = z.array(personPlaceInput).max(PERSON_PLACES_MAX)
