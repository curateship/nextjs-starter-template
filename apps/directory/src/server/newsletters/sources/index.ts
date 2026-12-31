import { PLACE_BLOCKS, type PlaceBlock } from "@/lib/newsletters/block-types"
import { readPageVisibility } from "@/server/content/pages"
import type { CustomShellDb } from "@/server/db"
import { votingSource, winnersSource } from "@/server/newsletters/sources/awards"
import { dealsSource } from "@/server/newsletters/sources/deals"
import { eventsSource, festivalSource } from "@/server/newsletters/sources/events"
import { jobsSource } from "@/server/newsletters/sources/jobs"
import { listingsSource } from "@/server/newsletters/sources/listings"
import { peopleSource } from "@/server/newsletters/sources/people"
import { postsSource } from "@/server/newsletters/sources/posts"
import { realEstateSource } from "@/server/newsletters/sources/real-estate"
import type { PlaceSource } from "@/server/newsletters/sources/shared"
import { trackerSource } from "@/server/newsletters/sources/tracker"

/** What fills each block. A block with no filler fails the type check. */
export const PLACE_SOURCES: Record<PlaceBlock, PlaceSource> = {
  listings: listingsSource,
  events: eventsSource,
  deals: dealsSource,
  posts: postsSource,
  "real-estate": realEstateSource,
  jobs: jobsSource,
  people: peopleSource,
  tracker: trackerSource,
  voting: votingSource,
  winners: winnersSource,
  festival: festivalSource,
}

/**
 * The blocks this site can fill: every page a block reads from is open to
 * everyone. One kept for members counts as switched off, because an email is
 * read by anybody it is passed on to.
 */
export async function openBlocks(siteId: string, database: CustomShellDb): Promise<Set<PlaceBlock>> {
  const paths = [...new Set(PLACE_BLOCKS.flatMap((block) => PLACE_SOURCES[block].pages))]
  const open = new Set<string>()
  await Promise.all(
    paths.map(async (path) => {
      if ((await readPageVisibility(siteId, path, database)) === "everyone") open.add(path)
    })
  )
  return new Set(PLACE_BLOCKS.filter((block) => PLACE_SOURCES[block].pages.every((path) => open.has(path))))
}
