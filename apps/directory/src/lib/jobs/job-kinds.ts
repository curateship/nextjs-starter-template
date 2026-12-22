import type { ListingTypeColor } from "@/lib/directory/listing-types"

/**
 * A kind of job, such as Server or Cook (Tyler, 21 Dec 2026: "Their own
 * list"). Each site keeps its own on the Kinds row of the Jobs dashboard. The
 * colours are the listing types' nine.
 */
export const JOB_KIND_NAME_MAX = 60

/** One of a site's kinds, with how many jobs have it, whatever their status. */
export type JobKind = {
  id: string
  name: string
  color: ListingTypeColor
  jobCount: number
}
