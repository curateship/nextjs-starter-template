import type { PeopleTabSection } from "@/lib/directory-people/people-dashboard-search"
import type { PersonNeed } from "@/lib/directory-people/person-needs"
import type { PeopleTab } from "@/lib/directory-people/person-sort"
import { db, type CustomShellDb } from "@/server/db"
import { countFeaturedPeople } from "@/server/directory-people/featured-people"
import { countInvitations } from "@/server/directory-people/invitations"
import { peopleNeedingYou } from "@/server/directory-people/needs"
import { peopleStatusCounts } from "@/server/directory-people/people"

/** A suggestion or a page change, which Waiting lists again apart from the claims and take-downs. */
export const isWaitingNeed = (need: PersonNeed) => need.kind === "suggestion" || need.kind === "change"

/** The number on every tab of the People row, and on the three lists its ⋮ holds. */
export type PeopleTabCounts = Record<PeopleTab | PeopleTabSection, number>

export async function peopleTabCounts(workspaceId: string, database: CustomShellDb = db): Promise<PeopleTabCounts> {
  const [needs, statuses, invitations, featured] = await Promise.all([
    peopleNeedingYou(workspaceId, database),
    peopleStatusCounts(workspaceId, {}, database),
    countInvitations(workspaceId, database),
    countFeaturedPeople(workspaceId, database),
  ])
  return {
    ...statuses,
    needs: needs.length,
    waiting: needs.filter(isWaitingNeed).length,
    claims: needs.filter((need) => need.kind === "claim").length,
    invitations,
    featured,
  }
}
