import { and, desc, eq, inArray, isNotNull, sql } from "drizzle-orm"

import {
  cleanPeopleRowSettings,
  cleanSpotlightRowSettings,
  type PeopleRowOrder,
} from "@/lib/directory/front-page-kinds"
import type { PeopleRowData, RolesRowData, SpotlightRowData } from "@/lib/directory/front-page-row-data"
import { lowerFirst, startOfWords } from "@/lib/directory-people/person-card"
import { wallClockAt } from "@/lib/events/event-time"
import { writtenPageText } from "@/lib/pages/written-page-body"
import { findCurrentUser } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { cachedPublicDirectoryRead } from "@/server/directory/public-cache"
import { siteTimeZone } from "@/server/directory/settings"
import { listedPeopleOnSite, peopleViewFor } from "@/server/directory-people/access"
import { peopleCards, peopleCardsByIds, publicRoles } from "@/server/directory-people/cards"
import { hasGap, readPeople } from "@/server/directory-people/people"
import { peopleMatching, pickPeople, type PeopleOrder } from "@/server/directory-people/public-filters"
import { directoryPeople, directoryPeopleSpotlights, directoryPersonRoles } from "@/server/directory-people/schema"
import { readPeopleSettings } from "@/server/directory-people/settings"
import { personViewTotals } from "@/server/directory-people/views"

/**
 * What fills the home page's three rows about people (task people/01, Parts 46
 * to 48). Every card leads to a page behind the People page's switch, so a
 * visitor who may not open that page gets none of the three.
 */

const isSignedIn = async () => Boolean(await findCurrentUser().catch(() => null))

const ORDERS: Record<PeopleRowOrder, PeopleOrder> = { newest: "newest", "most-viewed": "week", name: "name" }

/** A row of people, one role or every role. Somebody featured gets no better place here: the row's order is its own. */
export async function readPeopleRow(
  workspaceId: string,
  settings: Record<string, unknown>,
  database: CustomShellDb = db,
  signedIn: () => Promise<boolean> = isSignedIn
): Promise<PeopleRowData | null> {
  const row = cleanPeopleRowSettings(settings)
  const view = await peopleViewFor(workspaceId, signedIn, database)
  if (!view) return null
  const found = await cachedPublicDirectoryRead(
    workspaceId,
    "front-page-people-row",
    { roleId: row.roleId, order: row.order, count: row.count, ...view },
    async () => {
      const [roles, site] = await Promise.all([publicRoles(workspaceId, database), readPeopleSettings(workspaceId, database)])
      const role = roles.find((each) => each.id === row.roleId) ?? null
      // A role deleted since, or one with nobody in it, leaves the row off rather than filling it with everybody.
      if (row.roleId && !role?.people) return null
      const picks = await pickPeople(
        workspaceId,
        peopleMatching(workspaceId, { roleId: role?.id }, view),
        { order: ORDERS[row.order], view, featuredFirst: false, limit: row.count },
        database
      )
      return {
        people: await peopleCards(workspaceId, picks, view, database),
        style: role?.cardStyle ?? site.cardStyle,
        showRole: !role,
        role: role && { slug: role.slug, pluralName: role.pluralName },
      }
    },
    () => true
  )
  if (!found?.people.length) return null
  const { role, ...rest } = found
  return {
    action: role
      ? { label: `Browse ${lowerFirst(role.pluralName)}`, href: `/people/role/${role.slug}` }
      : { label: "Browse people", href: "/people" },
    ...rest,
  }
}

const DAY_MS = 24 * 60 * 60 * 1000

/** The Monday of the week a day is in. Both are "2026-12-28" on the site's own calendar. */
export function mondayOf(day: string): string {
  const at = new Date(`${day}T00:00:00Z`)
  return new Date(at.getTime() - ((at.getUTCDay() + 6) % 7) * DAY_MS).toISOString().slice(0, 10)
}

/**
 * This week's person when nobody was picked: written down the first time the
 * week is asked for, so somebody added on Wednesday doesn't change it. It is
 * whoever had their turn longest ago, those who never had one first, so nobody
 * comes back while there is another choice. Only people with a photo and a
 * write-up take part. If the week's person leaves the lists, another takes
 * over for the rest of it.
 */
export async function spotlightOfWeek(workspaceId: string, week: string, database: CustomShellDb = db): Promise<string | null> {
  const thisWeek = and(eq(directoryPeopleSpotlights.workspaceId, workspaceId), eq(directoryPeopleSpotlights.week, week))
  const chosen = async () => {
    const [row] = await database
      .select({ id: directoryPeopleSpotlights.personId })
      .from(directoryPeopleSpotlights)
      .innerJoin(directoryPeople, eq(directoryPeople.id, directoryPeopleSpotlights.personId))
      .where(and(thisWeek, listedPeopleOnSite(workspaceId)))
    return row?.id ?? null
  }
  const already = await chosen()
  if (already) return already

  const lastTurn = sql`(
    select max(turn.week) from directory_people_spotlights turn
    where turn.workspace_id = ${workspaceId} and turn.person_id = ${directoryPeople.id}
  )`
  const [next] = await database
    .select({ id: directoryPeople.id })
    .from(directoryPeople)
    .where(and(listedPeopleOnSite(workspaceId), sql`not (${hasGap("photo")})`, sql`not (${hasGap("writeUp")})`))
    // Within the same turn the order is mixed, and the same however often it is asked.
    .orderBy(sql`${lastTurn} asc nulls first`, sql`md5(${directoryPeople.id} || ${week})`)
    .limit(1)
  if (!next) return null
  await database
    .insert(directoryPeopleSpotlights)
    .values({ workspaceId, week, personId: next.id })
    .onConflictDoUpdate({
      target: [directoryPeopleSpotlights.workspaceId, directoryPeopleSpotlights.week],
      set: { personId: next.id },
      // Two visitors at once choose the same person; one still on the lists is never replaced.
      setWhere: sql`not exists (
        select 1 from directory_people person
        where person.id = directory_people_spotlights.person_id and person.status = 'published'
      )`,
    })
  return chosen()
}

const SPOTLIGHT_WORDS = 320

/** One person, large: the one he picked, or the week's own while his pick is off the lists or nobody is picked. */
export async function readSpotlightRow(
  workspaceId: string,
  settings: Record<string, unknown>,
  database: CustomShellDb = db,
  at: Date = new Date(),
  signedIn: () => Promise<boolean> = isSignedIn
): Promise<SpotlightRowData | null> {
  const { personId } = cleanSpotlightRowSettings(settings)
  const view = await peopleViewFor(workspaceId, signedIn, database)
  if (!view) return null
  const week = mondayOf(wallClockAt(await siteTimeZone(workspaceId, database), at).slice(0, 10))
  return cachedPublicDirectoryRead(
    workspaceId,
    "front-page-spotlight-row",
    { personId, week, ...view },
    async () => {
      const read = async (id: string | null) => {
        if (!id) return null
        const [[card], [person]] = await Promise.all([
          peopleCardsByIds(workspaceId, [id], view, database, at),
          readPeople(and(listedPeopleOnSite(workspaceId), eq(directoryPeople.id, id)), database),
        ])
        if (!card || !person) return null
        const words = (person.body.content ?? []).map(writtenPageText).join(" ")
        return { person: card, tagline: person.tagline, words: startOfWords(words, SPOTLIGHT_WORDS) }
      }
      return (await read(personId)) ?? read(await spotlightOfWeek(workspaceId, week, database))
    },
    () => true
  )
}

/** A card for each role with somebody on the lists, in the Roles list's order, with its most viewed person's photo. */
export async function readRolesRow(
  workspaceId: string,
  database: CustomShellDb = db,
  signedIn: () => Promise<boolean> = isSignedIn
): Promise<RolesRowData | null> {
  if (!(await peopleViewFor(workspaceId, signedIn, database))) return null
  const found = await cachedPublicDirectoryRead(
    workspaceId,
    "front-page-roles-row",
    {},
    async () => {
      const roles = (await publicRoles(workspaceId, database)).filter((role) => role.people)
      if (!roles.length) return null
      const totals = personViewTotals(workspaceId, 30, database)
      const faces = await database
        .selectDistinctOn([directoryPersonRoles.roleId], {
          roleId: directoryPersonRoles.roleId,
          photo: directoryPeople.photo,
          x: directoryPeople.photoFocusX,
          y: directoryPeople.photoFocusY,
        })
        .from(directoryPersonRoles)
        .innerJoin(directoryPeople, eq(directoryPeople.id, directoryPersonRoles.personId))
        .leftJoin(totals, eq(totals.slug, directoryPeople.slug))
        .where(
          and(
            listedPeopleOnSite(workspaceId),
            isNotNull(directoryPeople.photo),
            sql`${directoryPeople.photo} <> ''`,
            inArray(directoryPersonRoles.roleId, roles.map((role) => role.id))
          )
        )
        .orderBy(directoryPersonRoles.roleId, desc(sql`coalesce(${totals.views}, 0)`), directoryPeople.id)
      const faceOf = new Map(faces.map((face) => [face.roleId, face]))
      return {
        roles: roles.map(({ id, name, pluralName, slug, color, people }) => {
          const face = faceOf.get(id)
          return {
            id,
            name,
            pluralName,
            slug,
            color,
            people,
            photo: face?.photo ?? "",
            photoFocus: face && face.x !== null && face.y !== null ? { x: face.x, y: face.y } : null,
          }
        }),
      }
    },
    () => true
  )
  return found && { action: { label: "Browse people", href: "/people" }, ...found }
}
