import { z } from "zod"

import type { CustomValues } from "@/lib/directory/custom-fields"
import {
  cleanListingGallery,
  isSafeMediaUrl,
  MAX_REAL_ESTATE_FLOOR_PLANS,
  MAX_REAL_ESTATE_GALLERY_IMAGES,
} from "@/lib/directory/listing-details"
import { looksLikeEmail } from "@/lib/directory/submission-fields"
import { isValidDateString } from "@/lib/events/calendar-grid"
import { readVideoLink, videoLinkProblem } from "@/lib/notes/video-links"
import {
  AGENT_TITLES,
  DEALS,
  emptyRentalDetails,
  PRICE_MAX_CENTS,
  readRentIncludes,
  REAL_ESTATE_ADDRESS_MAX,
  REAL_ESTATE_BEDS_MAX,
  REAL_ESTATE_BROKERAGE_MAX,
  REAL_ESTATE_EMAIL_MAX,
  REAL_ESTATE_LEASE_MONTHS_MAX,
  REAL_ESTATE_SIZE_MAX,
  REAL_ESTATE_TITLE_MAX,
  REAL_ESTATE_UNIT_MAX,
  REAL_ESTATE_UNIT_NAME_MAX,
  REAL_ESTATE_UNITS_MAX,
  REAL_ESTATE_VIDEO_MAX,
  REAL_ESTATE_WRITE_UP_MAX,
  RENT_INCLUDES,
  type RealEstateDetails,
  type RealEstateUnit,
} from "@/lib/real-estate/real-estate-fields"

/** What the dashboard and a poster's window may send for a property, checked before anything is saved. */

const cents = z.number().int().min(1).max(PRICE_MAX_CENTS)
const beds = z.number().int().min(0).max(REAL_ESTATE_BEDS_MAX).nullable()
/** Halves count, such as 2.5, and nothing finer. */
const baths = z
  .number()
  .min(0)
  .max(REAL_ESTATE_BEDS_MAX)
  .refine((value) => Number.isInteger(value * 2), "Bathrooms count in halves, like 2 or 2.5.")
  .nullable()
const size = z.number().int().min(1).max(REAL_ESTATE_SIZE_MAX).nullable()
const day = z.string().refine(isValidDateString, "Pick the day from the calendar.").nullable()
const pictures = (max: number) => z.array(z.string().max(600)).max(max)

export const realEstateDetailsShape = {
  deal: z.enum(DEALS),
  title: z.string().trim().min(1, "Give the property a title first.").max(REAL_ESTATE_TITLE_MAX),
  description: z.string().max(REAL_ESTATE_WRITE_UP_MAX),
  kindId: z.string().min(1).max(36).nullable(),
  priceCents: cents.nullable(),
  beds,
  baths,
  sizeSqft: size,
  address: z.string().max(REAL_ESTATE_ADDRESS_MAX),
  unit: z.string().max(REAL_ESTATE_UNIT_MAX),
  // The server checks it is one of this site's neighbourhoods.
  neighbourhoodId: z.string().min(1).max(36).nullable(),
  hideAddress: z.boolean(),
  featuredImage: z.string().max(600),
  gallery: pictures(MAX_REAL_ESTATE_GALLERY_IMAGES),
  floorPlans: pictures(MAX_REAL_ESTATE_FLOOR_PLANS),
  videoUrl: z.string().max(REAL_ESTATE_VIDEO_MAX),
  enquiryEmail: z.string().max(REAL_ESTATE_EMAIL_MAX),
  brokerageName: z.string().max(REAL_ESTATE_BROKERAGE_MAX),
  agentTitle: z.enum(AGENT_TITLES).nullable(),
  freeFrom: day,
  leaseMonths: z.number().int().min(1).max(REAL_ESTATE_LEASE_MONTHS_MAX).nullable(),
  leaseMonthly: z.boolean(),
  furnished: z.boolean().nullable(),
  pets: z.boolean().nullable(),
  includes: z.array(z.enum(RENT_INCLUDES)).max(RENT_INCLUDES.length),
  applicationsOn: z.boolean(),
  // The server drops anything that is not one of the site's own fields.
  customValues: z.custom<CustomValues>((value) => typeof value === "object" && value !== null && !Array.isArray(value)),
} as const

export const realEstateDetailsSchema = z.object(realEstateDetailsShape)

/** One unit as it is sent. A unit with no id is new. */
const realEstateUnitSchema = z.object({
  id: z.string().min(1).max(36).optional(),
  name: z.string().trim().min(1, "Give each unit a name or a number.").max(REAL_ESTATE_UNIT_NAME_MAX),
  rentCents: cents,
  beds,
  baths,
  sizeSqft: size,
  freeFrom: day,
  rented: z.boolean(),
})

export const realEstateUnitsSchema = z.array(realEstateUnitSchema).max(REAL_ESTATE_UNITS_MAX)

export type RealEstateUnitInput = Omit<RealEstateUnit, "id"> & { id?: string }

const oneLine = (text: string, max: number) => text.replace(/\s+/g, " ").trim().slice(0, max)

/** The video link as it is kept: the plain address of the one video it names, or empty. */
export function cleanVideoUrl(typed: string): string {
  const text = typed.trim()
  if (!text) return ""
  const video = readVideoLink(text)
  if (!video) throw new Error(videoLinkProblem(text))
  return video.url
}

/**
 * The details as they are kept: trimmed, with parts that cannot be true
 * together put right, and a refusal in words for the ones a person has to fix.
 * Custom fields are cleaned by the server, which knows the site's own.
 */
export function cleanRealEstateDetails(input: RealEstateDetails): RealEstateDetails {
  const title = oneLine(input.title, REAL_ESTATE_TITLE_MAX)
  if (!title) throw new Error("Give the property a title first.")
  const enquiryEmail = input.enquiryEmail.trim().toLowerCase()
  if (enquiryEmail && !looksLikeEmail(enquiryEmail)) {
    throw new Error("That is not an email address. Check where enquiries go.")
  }
  const featuredImage = input.featuredImage.trim()
  // A property for sale has no rental answers, so none can show on its page.
  const rental =
    input.deal === "rent"
      ? {
          freeFrom: input.freeFrom,
          // "Month to month" and a number of months cannot both be true.
          leaseMonths: input.leaseMonthly ? null : input.leaseMonths,
          leaseMonthly: input.leaseMonthly,
          furnished: input.furnished,
          pets: input.pets,
          includes: readRentIncludes(input.includes),
          applicationsOn: input.applicationsOn,
        }
      : emptyRentalDetails()
  return {
    ...input,
    ...rental,
    title,
    description: input.description.replace(/\r\n?/g, "\n").trim().slice(0, REAL_ESTATE_WRITE_UP_MAX),
    address: oneLine(input.address, REAL_ESTATE_ADDRESS_MAX),
    unit: oneLine(input.unit, REAL_ESTATE_UNIT_MAX),
    featuredImage: isSafeMediaUrl(featuredImage) ? featuredImage : "",
    gallery: cleanListingGallery(input.gallery, MAX_REAL_ESTATE_GALLERY_IMAGES),
    floorPlans: cleanListingGallery(input.floorPlans, MAX_REAL_ESTATE_FLOOR_PLANS),
    videoUrl: cleanVideoUrl(input.videoUrl),
    enquiryEmail,
    brokerageName: oneLine(input.brokerageName, REAL_ESTATE_BROKERAGE_MAX),
  }
}
