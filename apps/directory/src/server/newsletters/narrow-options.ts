import { TRACKER_STATUS_LABELS, TRACKER_STATUSES } from "@/lib/city-tracker/tracker-fields"
import { categoryTreeOrder } from "@/lib/directory/category-tree"
import type { NarrowOptions } from "@/lib/newsletters/narrow-options"
import { DEAL_LABELS, DEALS } from "@/lib/real-estate/real-estate-fields"
import { listTrackerKinds } from "@/server/city-tracker/kinds"
import { listPeopleRoles } from "@/server/directory-people/roles"
import { listCategories } from "@/server/directory/categories"
import { listListingTypes } from "@/server/directory/listing-types"
import { listJobKinds } from "@/server/jobs/kinds"
import type { SourceContext } from "@/server/newsletters/sources/shared"
import { listPostKinds } from "@/server/posts/kinds"
import { listRealEstateKinds } from "@/server/real-estate/kinds"

const named = (rows: { id: string; name: string }[]) => rows.map(({ id, name }) => ({ id, name }))

export async function readNarrowOptions({ site, database, neighbourhoodCategoryId }: SourceContext): Promise<NarrowOptions> {
  const [all, types, posts, jobs, properties, roles, places] = await Promise.all([
    listCategories(site.id, database),
    listListingTypes(site.id, database),
    listPostKinds(site.id, database),
    listJobKinds(site.id, database),
    listRealEstateKinds(site.id, database),
    listPeopleRoles(site.id, database),
    listTrackerKinds(site.id, database),
  ])
  const ordered = categoryTreeOrder(all).map((row) => row.category)
  const isArea = (row: (typeof all)[number]) => Boolean(neighbourhoodCategoryId) && row.parentId === neighbourhoodCategoryId
  const neighbourhood = named(ordered.filter(isArea))
  const category = named(ordered.filter((row) => !isArea(row) && row.id !== neighbourhoodCategoryId))
  return {
    listings: { category, neighbourhood, type: named(types) },
    events: { category },
    deals: { category },
    posts: { category, kind: named(posts) },
    "real-estate": {
      deal: DEALS.map((id) => ({ id, name: DEAL_LABELS[id] })),
      kind: named(properties),
      neighbourhood,
    },
    jobs: { kind: named(jobs) },
    people: { role: named(roles), neighbourhood },
    tracker: { status: TRACKER_STATUSES.map((id) => ({ id, name: TRACKER_STATUS_LABELS[id] })), kind: named(places), neighbourhood },
    voting: {},
    winners: {},
    festival: {},
  }
}
