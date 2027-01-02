import type { OwnedListing } from "@/lib/api/directory/claims"
import type { FeaturedOnSale } from "@/lib/api/directory/featured"
import type { MyPersonPages } from "@/lib/api/directory-people/claims"
import type { OwnerEvents } from "@/lib/api/events/submissions"
import type { OwnerJobs } from "@/lib/api/jobs/owner"
import type { OwnerDeals } from "@/lib/api/promotions/owner"
import type { OwnerProperties } from "@/lib/api/real-estate/owner"
import type { OwnerDesk } from "@/lib/api/my-dashboard/owner"

import { ALL_LISTINGS, type BusinessEntry, type BusinessSearch } from "./entries"

/** Everything the business dashboard's pages draw from, read once for all of them. */
export type BusinessData = {
  listings: OwnedListing[]
  /** What this account sent or posted for its listings, and what the site allows, each by listing. */
  events: OwnerEvents
  deals: OwnerDeals
  jobs: OwnerJobs
  properties: OwnerProperties
  /** The people whose pages this account looks after, and who at its listings it can say "This is me" about. */
  people: MyPersonPages
  /** Where a featured spot is on sale. A Feature button shows nowhere else. */
  onSale: FeaturedOnSale
  /** Messages, reports, questions, past changes and numbers, for every listing at once. */
  desk: OwnerDesk
  /** This address has a directory to look in. */
  directoryOn: boolean
}

/**
 * The listing the dashboard is about: the one picked, else the one a link's
 * job or property is at, else the first. The emails about an applicant or an
 * enquiry name only the record, so an owner of two listings still lands on the
 * right one.
 *
 * None while All listings is picked, which only an owner of two or more can
 * pick (`showsAll`).
 */
export function pickedListing(data: Pick<BusinessData, "listings" | "jobs" | "properties">, search: BusinessSearch): OwnedListing | null {
  if (showsAll(data, search)) return null
  const propertyId = search.enquiries ?? search.viewings ?? search.applications
  const holds = (listingId: string) =>
    (search.applicants !== undefined && (data.jobs.jobs[listingId] ?? []).some((job) => job.id === search.applicants)) ||
    (propertyId !== undefined && (data.properties.properties[listingId] ?? []).some((property) => property.id === propertyId))
  return (
    data.listings.find((listing) => listing.listingId === search.listing) ??
    data.listings.find((listing) => holds(listing.listingId)) ??
    data.listings[0] ??
    null
  )
}

/** All listings is picked, and there are several to show. */
export const showsAll = (data: Pick<BusinessData, "listings">, search: BusinessSearch) =>
  search.listing === ALL_LISTINGS && data.listings.length > 1

/**
 * The left list for one listing. With All listings picked it is the pages that
 * are about every listing. An entry whose page the site has switched off
 * shows only while this listing still has something in it. Somebody with a page
 * about themselves and no listing has People and the messages to it.
 */
export function businessEntries(data: BusinessData, listing: OwnedListing | null): BusinessEntry[] {
  const hasPeople = data.people.pages.length + data.people.claimable.length > 0
  const help = data.desk.help ? (["help"] as const) : []
  if (!listing) return data.listings.length ? ["overview", ...(hasPeople ? (["people"] as const) : []), "messages", ...help] : ["people", "messages", ...help]
  const { listingId, siteId } = listing
  const shown: Record<BusinessEntry, boolean> = {
    overview: true,
    listing: true,
    deals: Boolean(data.deals.sites[siteId]?.dealsOn || data.deals.deals[listingId]?.length),
    events: Boolean(data.events.sites[siteId]?.eventsOn || data.events.events[listingId]?.length),
    jobs: Boolean(data.jobs.sites[siteId]?.jobsOn || data.jobs.jobs[listingId]?.length),
    properties: data.properties.mayPost.includes(listingId) || Boolean(data.properties.properties[listingId]?.length),
    people: hasPeople,
    messages: true,
    promote: true,
    help: data.desk.help,
  }
  return (Object.keys(shown) as BusinessEntry[]).filter((entry) => shown[entry])
}
