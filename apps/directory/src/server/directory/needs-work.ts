import { or, sql, type SQL } from "drizzle-orm"

import { NEEDS_WORK_GAPS, type NeedsWorkGap } from "@/lib/directory/needs-work"
import { categoryRelationships, directoryListings } from "@/server/directory/schema"

/**
 * Needs work in the Filter of Listings: listings missing a photo, opening
 * hours, a description or a category (Tyler's pick, 24 Nov 2026).
 * `lib/directory/needs-work.ts` says the same four things of one listing in
 * hand, and `needs-work.test.ts` holds the two together.
 */
const MISSING: Record<NeedsWorkGap, SQL> = {
  photo: sql`btrim(${directoryListings.featuredImage}) = ''`,
  hours: sql`not exists (
    select 1 from jsonb_each(case when jsonb_typeof(${directoryListings.hours}) = 'object' then ${directoryListings.hours} else '{}'::jsonb end) as day
    where jsonb_typeof(day.value) = 'object'
      and coalesce(day.value->>'open', '') <> ''
      and coalesce(day.value->>'close', '') <> ''
  )`,
  // The editor only writes a text node that holds letters.
  writeUp: sql`not jsonb_path_exists(${directoryListings.body}, '$.** ? (@.type == "text")')`,
  category: sql`not exists (
    select 1 from ${categoryRelationships}
    where ${categoryRelationships.workspaceId} = ${directoryListings.workspaceId}
      and ${categoryRelationships.contentType} = 'directory_listing'
      and ${categoryRelationships.contentId} = ${directoryListings.id}
  )`,
}

/** True of a listing missing this, or missing any of them. */
export const listingMisses = (gap: NeedsWorkGap | "any") => (gap === "any" ? or(...NEEDS_WORK_GAPS.map((each) => MISSING[each])) : MISSING[gap])
