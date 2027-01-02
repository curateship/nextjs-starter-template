import { and, asc, count, eq } from "drizzle-orm"

import {
  alertWords,
  REAL_ESTATE_ALERTS_MOST,
  type RealEstateAlert,
  type RealEstateAlertSearch,
} from "@/lib/real-estate/real-estate-alerts"
import { readDeal } from "@/lib/real-estate/real-estate-fields"
import { now, uuid } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { categories } from "@/server/directory/schema"
import { isUniqueClash } from "@/server/directory/unique-clash"
import { siteForJobs } from "@/server/jobs/site"
import { listRealEstateKinds } from "@/server/real-estate/kinds"
import { siteNeighbourhoods } from "@/server/real-estate/neighbourhoods"
import { realEstateAlerts, realEstateKinds, realEstateMailReaders } from "@/server/real-estate/schema"

/**
 * "Email me new ones" and "Email me when a saved property changes" (task
 * real-estate/01, Parts 40 and 41): what one account asked one site to email
 * it about. `alert-mail.ts` sends the email, one a day at most.
 *
 * An account that asks for either gets one row in `real_estate_mail_readers`,
 * which is where the day's one email is counted. Saved-property emails are on
 * from that row's first moment (Tyler, 22 Dec 2026: "On to start with").
 */

export type RealEstateMailChoices = {
  alerts: RealEstateAlert[]
  /** "Email me when a saved property changes". True for somebody who has never been asked. */
  savedChanges: boolean
}

/**
 * The account's row for this site, made the first time it saves a property or
 * asks for an alert. Nothing that happened before the row is ever emailed.
 */
export async function ensureMailReader(
  workspaceId: string,
  userId: string,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<void> {
  await database
    .insert(realEstateMailReaders)
    .values({ id: uuid(), workspaceId, userId, savedChangesSince: at, toldThrough: at, createdAt: at })
    .onConflictDoNothing()
}

const readersRow = (workspaceId: string, userId: string) =>
  and(eq(realEstateMailReaders.workspaceId, workspaceId), eq(realEstateMailReaders.userId, userId))

/** Whether this account hears about its saved properties here. Somebody with no row yet will, from their first save. */
export async function savedChangesMailOn(workspaceId: string, userId: string, database: CustomShellDb = db): Promise<boolean> {
  const [row] = await database
    .select({ since: realEstateMailReaders.savedChangesSince })
    .from(realEstateMailReaders)
    .where(readersRow(workspaceId, userId))
    .limit(1)
  return row ? row.since !== null : true
}

/** Switches "Email me when a saved property changes". Switched back on, it starts from now. */
export async function setSavedChangesMail(
  workspaceId: string,
  userId: string,
  on: boolean,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<void> {
  await ensureMailReader(workspaceId, userId, database, at)
  const [row] = await database
    .select({ since: realEstateMailReaders.savedChangesSince })
    .from(realEstateMailReaders)
    .where(readersRow(workspaceId, userId))
    .limit(1)
  if (Boolean(row?.since) === on) return
  await database
    .update(realEstateMailReaders)
    .set({ savedChangesSince: on ? at : null })
    .where(readersRow(workspaceId, userId))
}

/** This account's alerts on this site, oldest first, in words, with whether saved-property emails are on. */
export async function realEstateMailChoices(
  workspaceId: string,
  userId: string,
  database: CustomShellDb = db
): Promise<RealEstateMailChoices> {
  const [rows, savedChanges] = await Promise.all([
    database
      .select({
        id: realEstateAlerts.id,
        deal: realEstateAlerts.deal,
        kindId: realEstateAlerts.kindId,
        kindName: realEstateKinds.name,
        neighbourhoodName: categories.name,
        neighbourhoodSlug: categories.slug,
        minCents: realEstateAlerts.minCents,
        maxCents: realEstateAlerts.maxCents,
        beds: realEstateAlerts.beds,
      })
      .from(realEstateAlerts)
      .leftJoin(realEstateKinds, eq(realEstateKinds.id, realEstateAlerts.kindId))
      .leftJoin(categories, eq(categories.id, realEstateAlerts.neighbourhoodId))
      .where(and(eq(realEstateAlerts.workspaceId, workspaceId), eq(realEstateAlerts.userId, userId)))
      .orderBy(asc(realEstateAlerts.createdAt), asc(realEstateAlerts.id)),
    savedChangesMailOn(workspaceId, userId, database),
  ])
  return {
    alerts: rows.map((row) => {
      const deal = readDeal(row.deal)
      return {
        id: row.id,
        words: alertWords({ ...row, deal }),
        search: {
          tab: deal === "rent" ? "rent" : undefined,
          kind: row.kindId ?? undefined,
          area: row.neighbourhoodSlug ?? undefined,
          min: row.minCents === null ? undefined : row.minCents / 100,
          max: row.maxCents === null ? undefined : row.maxCents / 100,
          beds: row.beds ?? undefined,
        },
      }
    }),
    savedChanges,
  }
}

/** One site's real estate emails for an account, as its saved page shows them. */
export type SiteRealEstateMail = RealEstateMailChoices & {
  siteId: string
  siteName: string
  siteUrl: string
  /** The site's neighbourhoods, for changing an alert's. */
  areas: { name: string; slug: string }[]
}

/**
 * Every site this account has asked for real estate emails from, by name:
 * each one's alerts and whether saved-property emails are on. A site is here
 * from the account's first alert or first saved property on it.
 */
export async function realEstateMailForUser(userId: string, database: CustomShellDb = db): Promise<SiteRealEstateMail[]> {
  const readers = await database
    .select({ siteId: realEstateMailReaders.workspaceId })
    .from(realEstateMailReaders)
    .where(eq(realEstateMailReaders.userId, userId))
  const sites = await Promise.all(
    readers.map(async ({ siteId }) => {
      const [site, choices, areas] = await Promise.all([
        siteForJobs(siteId, database),
        realEstateMailChoices(siteId, userId, database),
        siteNeighbourhoods(siteId, database),
      ])
      return {
        siteId,
        siteName: site.name,
        siteUrl: site.url,
        areas: areas.map(({ name, slug }) => ({ name, slug })),
        ...choices,
      }
    })
  )
  return sites.sort((a, b) => a.siteName.localeCompare(b.siteName))
}

/**
 * Keeps the tab and filters in view as an alert. A kind or a neighbourhood the
 * site does not have is dropped, as the page itself drops it, so the alert
 * matches what the visitor was looking at. The same tab and filters twice is
 * one alert.
 */
export async function createRealEstateAlert(
  workspaceId: string,
  userId: string,
  search: RealEstateAlertSearch,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<RealEstateMailChoices> {
  const [kinds, neighbourhoods, [held]] = await Promise.all([
    search.kind ? listRealEstateKinds(workspaceId, database) : [],
    search.area ? siteNeighbourhoods(workspaceId, database) : [],
    database
      .select({ total: count() })
      .from(realEstateAlerts)
      .where(and(eq(realEstateAlerts.workspaceId, workspaceId), eq(realEstateAlerts.userId, userId))),
  ])
  if ((held?.total ?? 0) >= REAL_ESTATE_ALERTS_MOST) {
    throw new Error(`You have ${REAL_ESTATE_ALERTS_MOST} alerts here already. Delete one on your saved page first.`)
  }
  await ensureMailReader(workspaceId, userId, database, at)
  await database
    .insert(realEstateAlerts)
    .values({
      id: uuid(),
      workspaceId,
      userId,
      deal: search.tab === "rent" ? "rent" : "sale",
      kindId: kinds.find((each) => each.id === search.kind)?.id ?? null,
      neighbourhoodId: neighbourhoods.find((each) => each.slug === search.area)?.id ?? null,
      minCents: search.min === undefined ? null : search.min * 100,
      maxCents: search.max === undefined ? null : search.max * 100,
      beds: search.beds ?? null,
      createdAt: at,
    })
    .onConflictDoNothing()
  return realEstateMailChoices(workspaceId, userId, database)
}

/** What Change on an alert can set. The rest of it, its tab and its kind, stays. */
export type RealEstateAlertChange = Pick<RealEstateAlertSearch, "area" | "min" | "max" | "beds">

/**
 * Changes one of this account's own alerts (task directory/52, Part 47). It
 * starts again from now: a changed alert must not email properties that were
 * already up, which is what `createdAt` decides in `alert-mail.ts`.
 */
export async function changeRealEstateAlert(
  workspaceId: string,
  userId: string,
  alertId: string,
  change: RealEstateAlertChange,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<RealEstateMailChoices> {
  const areas = change.area ? await siteNeighbourhoods(workspaceId, database) : []
  const neighbourhoodId = areas.find((each) => each.slug === change.area)?.id ?? null
  if (change.area && !neighbourhoodId) throw new Error("That neighbourhood is not on this site any more. Pick another.")
  if (change.min !== undefined && change.max !== undefined && change.min > change.max) {
    throw new Error("The lowest price is above the highest one.")
  }
  try {
    const [changed] = await database
      .update(realEstateAlerts)
      .set({
        neighbourhoodId,
        minCents: change.min === undefined ? null : change.min * 100,
        maxCents: change.max === undefined ? null : change.max * 100,
        beds: change.beds ?? null,
        createdAt: at,
      })
      .where(
        and(eq(realEstateAlerts.id, alertId), eq(realEstateAlerts.workspaceId, workspaceId), eq(realEstateAlerts.userId, userId))
      )
      .returning({ id: realEstateAlerts.id })
    if (!changed) throw new Error("That alert is not here any more.")
  } catch (error) {
    if (isUniqueClash(error, "ux_real_estate_alerts_same")) throw new Error("You already have an alert for exactly that.")
    throw error
  }
  return realEstateMailChoices(workspaceId, userId, database)
}

/** Deletes one of this account's own alerts. One that is already gone is no error. */
export async function deleteRealEstateAlert(
  workspaceId: string,
  userId: string,
  alertId: string,
  database: CustomShellDb = db
): Promise<RealEstateMailChoices> {
  await database
    .delete(realEstateAlerts)
    .where(
      and(eq(realEstateAlerts.id, alertId), eq(realEstateAlerts.workspaceId, workspaceId), eq(realEstateAlerts.userId, userId))
    )
  return realEstateMailChoices(workspaceId, userId, database)
}
