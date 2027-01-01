import { and, asc, desc, eq, sql } from "drizzle-orm"

import type { PeopleListSection } from "@/lib/directory-people/people-dashboard-search"
import { personName, type PersonGap } from "@/lib/directory-people/person-fields"
import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { readDashboardPage } from "@/server/directory/dashboard-pages"
import { listedPeopleOnSite } from "@/server/directory-people/access"
import { peopleNeedingYou } from "@/server/directory-people/needs"
import { BY_NAME, gapsOf, hasGap, peopleStatusCounts, readPeople } from "@/server/directory-people/people"
import { listPeopleRoles } from "@/server/directory-people/roles"
import { directoryPeople } from "@/server/directory-people/schema"
import { peopleTabCounts } from "@/server/directory-people/tab-counts"
import { personViewTotals, weekOfPeopleViews } from "@/server/directory-people/views"
import type { WeekOfViews } from "@/server/directory/page-views"
import { directoryCustomSections } from "@/server/directory/schema"

/**
 * The People dashboard's own records (task people/01, Part 1): the site's left
 * page, its Dashboards block's rows and Overview's layout, every count, and
 * Overview's figures. The same shape as the Jobs dashboard's
 * (`server/jobs/jobs-dashboard.ts`). Admin only, and every read and write is
 * the site's own.
 */

const total = sql<number>`count(*)::int`

/** Each row's number: everybody on the site whatever their status, and every section of fields. */
export type PeopleSectionCounts = Record<PeopleListSection, number>

/** Everything the left page and the tabs draw that a change to a person can move. */
export async function peopleCounts(workspaceId: string, database: CustomShellDb = db) {
  const [tabs, statuses, [fields], roles] = await Promise.all([
    peopleTabCounts(workspaceId, database),
    peopleStatusCounts(workspaceId, {}, database),
    database
      .select({ total })
      .from(directoryCustomSections)
      .where(and(eq(directoryCustomSections.workspaceId, workspaceId), eq(directoryCustomSections.kind, "person"))),
    listPeopleRoles(workspaceId, database),
  ])
  const counts: PeopleSectionCounts = {
    people: statuses.published + statuses.draft + statuses.left,
    roles: roles.length,
    fields: fields?.total ?? 0,
  }
  return { counts, tabs }
}

/** The left page, its rows and everything it counts, in one read. */
export async function getPeoplePage(workspaceId: string, database: CustomShellDb = db) {
  const [kept, counted] = await Promise.all([readDashboardPage("people", workspaceId, database), peopleCounts(workspaceId, database)])
  return { ...kept, ...counted }
}

const LIST_SHOWN = 5

/** Overview's figures and lists. */
export type PeopleOverview = WeekOfViews & {
  waiting: number
  /** When the one that has waited longest arrived. */
  oldestWaiting: Date | null
  published: number
  drafts: number
  mostViewed: { id: string; name: string; role: string; views: number }[]
  needsWork: { total: number; people: { id: string; name: string; gaps: PersonGap[] }[] }
}

export async function peopleOverview(
  workspaceId: string,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<PeopleOverview> {
  const listed = listedPeopleOnSite(workspaceId)
  const month = personViewTotals(workspaceId, 30, database, at)
  const [needs, statuses, views, most, short, [lacking]] = await Promise.all([
    peopleNeedingYou(workspaceId, database),
    peopleStatusCounts(workspaceId, {}, database),
    weekOfPeopleViews(workspaceId, database, at),
    database
      .select({ id: directoryPeople.id, views: sql<number>`${month.views}::int`.mapWith(Number) })
      .from(directoryPeople)
      .innerJoin(month, eq(month.slug, directoryPeople.slug))
      .where(listed)
      .orderBy(desc(month.views), ...BY_NAME, asc(directoryPeople.id))
      .limit(LIST_SHOWN),
    readPeople(and(listed, hasGap("any")), database, { limit: LIST_SHOWN }),
    database
      .select({ total })
      .from(directoryPeople)
      .where(and(listed, hasGap("any"))),
  ])
  const viewed = new Map(
    (most.length
      ? await readPeople(and(listed, sql`${directoryPeople.id} in (${sql.join(most.map((row) => sql`${row.id}`), sql`, `)})`), database)
      : []
    ).map((person) => [person.id, person])
  )
  return {
    waiting: needs.length,
    oldestWaiting: needs.reduce<Date | null>((oldest, need) => (!oldest || need.waitingSince < oldest ? need.waitingSince : oldest), null),
    published: statuses.published,
    drafts: statuses.draft,
    ...views,
    mostViewed: most.flatMap((row) => {
      const person = viewed.get(row.id)
      return person ? [{ id: row.id, name: personName(person), role: person.roles[0]?.name ?? "", views: row.views }] : []
    }),
    needsWork: {
      total: lacking?.total ?? 0,
      people: short.map((person) => ({ id: person.id, name: personName(person), gaps: gapsOf(person) })),
    },
  }
}
