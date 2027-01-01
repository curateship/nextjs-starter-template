import type { PostViews, PostViewSpan, ViewedRecord } from "@/lib/posts/post-views"
import { findTrackerPlace } from "@/server/city-tracker/places"
import { readPlaceViews } from "@/server/city-tracker/views"
import { db, type CustomShellDb } from "@/server/db"
import { findPerson } from "@/server/directory-people/people"
import { readPersonViews } from "@/server/directory-people/views"
import { findListing } from "@/server/directory/listings"
import { readPageViews } from "@/server/directory/page-views"
import { LISTING_PATH_PREFIX } from "@/server/directory/views"
import { findEvent } from "@/server/events/events"
import { EVENT_PATH_PREFIX } from "@/server/events/views"
import { findJob, JOB_PATH_PREFIX } from "@/server/jobs/jobs"
import { readPostViews } from "@/server/posts/addresses"
import { findRealEstate } from "@/server/real-estate/real-estate"
import { REAL_ESTATE_PATH_PREFIX } from "@/server/real-estate/views"

type Read = (workspaceId: string, id: string, days: PostViewSpan, database: CustomShellDb) => Promise<PostViews>

const NONE = { daily: [], total: 0, previousTotal: 0 }

/** A record whose page is one address: it is found in its own site, and that address's views are read. */
const under =
  (
    find: (workspaceId: string, id: string, database: CustomShellDb) => Promise<{ slug: string } | null>,
    read: (workspaceId: string, slug: string, days: PostViewSpan, database: CustomShellDb) => Promise<PostViews>
  ): Read =>
  async (workspaceId, id, days, database) => {
    const record = await find(workspaceId, id, database)
    return record ? read(workspaceId, record.slug, days, database) : { days, ...NONE }
  }
const path =
  (prefix: string) => (workspaceId: string, slug: string, days: PostViewSpan, database: CustomShellDb) =>
    readPageViews(prefix, workspaceId, slug, days, database)

const READS: Record<ViewedRecord, Read> = {
  listing: under(findListing, path(LISTING_PATH_PREFIX)),
  event: under(findEvent, path(EVENT_PATH_PREFIX)),
  job: under(findJob, path(JOB_PATH_PREFIX)),
  property: under(findRealEstate, path(REAL_ESTATE_PATH_PREFIX)),
  person: under(findPerson, readPersonViews),
  place: under(findTrackerPlace, readPlaceViews),
  // A post keeps the views of the addresses it had before.
  post: readPostViews,
}

/** How often one record's page was opened, by day. One that is another site's, or gone, has none. */
export const readRecordViews = (workspaceId: string, kind: ViewedRecord, id: string, days: PostViewSpan, database: CustomShellDb = db) =>
  READS[kind](workspaceId, id, days, database)
