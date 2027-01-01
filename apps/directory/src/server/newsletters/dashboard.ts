import { and, eq, gte, inArray, isNotNull, sql } from "drizzle-orm"

import { NEWSLETTER_AREA } from "@/lib/newsletters/block-types"
import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { readDashboardPage } from "@/server/directory/dashboard-pages"
import { siteTimeZone } from "@/server/directory/settings"
import { BROADCAST_STATUS_GROUPS, listWorkspaceTemplates } from "@/server/email/broadcasts"
import { broadcastDeliveryStats } from "@/server/email/deliveries"
import { newsletterSignUps } from "@/server/newsletter/schema"
import { monthSpend } from "@/server/newsletters/ai-spend"
import { newsletterNeeds } from "@/server/newsletters/needs"
import { countNewsletters } from "@/server/newsletters/newsletters"
import { newsletterDrafts } from "@/server/newsletters/schema"
import { readNewsletterSettings } from "@/server/newsletters/settings"
import { newslettersStarted } from "@/server/newsletters/start"
import { countSubscribers, signUpsByBox } from "@/server/newsletters/subscribers"
import { customShellBroadcasts } from "@/server/schema"

/**
 * The Newsletters dashboard's own records (task newsletters/01, Part 4): the
 * site's left page, its rows, every count, and Overview's figures. The same
 * shape as the City tracker dashboard's. Admin only, and always the site's own.
 */

/** Every number the left page and the tabs draw. */
export async function newsletterCounts(workspaceId: string, database: CustomShellDb = db) {
  const [newsletters, needs, templates, subscribers] = await Promise.all([
    countNewsletters(workspaceId, database),
    newsletterNeeds(workspaceId, database),
    listWorkspaceTemplates(workspaceId, database, NEWSLETTER_AREA),
    countSubscribers(workspaceId, database),
  ])
  return { newsletters, needs: needs.length, templates: templates.length, subscribers }
}

export type NewsletterCounts = Awaited<ReturnType<typeof newsletterCounts>>

/** The left page, its rows and everything it counts, in one read. */
export async function getNewsletterPage(workspaceId: string, database: CustomShellDb = db) {
  const [kept, counts, started] = await Promise.all([
    readDashboardPage("newsletters", workspaceId, database),
    newsletterCounts(workspaceId, database),
    newslettersStarted(workspaceId, database),
  ])
  return { ...kept, counts, started }
}

const MONTH_MS = 30 * 24 * 60 * 60 * 1000

export async function newsletterOverview(workspaceId: string, database: CustomShellDb = db, at: Date = now()) {
  const ofSite = and(eq(customShellBroadcasts.workspaceId, workspaceId), eq(customShellBroadcasts.appArea, NEWSLETTER_AREA))
  const [needs, [last], subscribers, [joined], signUps, spentCents, { cap }, timeZone] = await Promise.all([
    newsletterNeeds(workspaceId, database),
    database
      .select({ id: customShellBroadcasts.id, subject: customShellBroadcasts.subject, sentAt: customShellBroadcasts.sentAt })
      .from(customShellBroadcasts)
      .innerJoin(newsletterDrafts, eq(newsletterDrafts.broadcastId, customShellBroadcasts.id))
      .where(and(ofSite, inArray(customShellBroadcasts.status, [...BROADCAST_STATUS_GROUPS.sent]))).orderBy(sql`${customShellBroadcasts.sentAt} desc nulls last`).limit(1),
    countSubscribers(workspaceId, database),
    database
      .select({ total: sql<number>`count(distinct ${newsletterSignUps.email})::int` })
      .from(newsletterSignUps)
      .where(and(eq(newsletterSignUps.workspaceId, workspaceId), isNotNull(newsletterSignUps.confirmedAt), gte(newsletterSignUps.confirmedAt, new Date(at.getTime() - MONTH_MS)))),
    signUpsByBox(workspaceId, database, at),
    monthSpend(workspaceId, database, at),
    readNewsletterSettings(workspaceId, database),
    siteTimeZone(workspaceId, database),
  ])
  const stats = last ? await broadcastDeliveryStats(workspaceId, last.id, timeZone, database) : null
  return {
    waiting: needs.length,
    lastSent: last && stats ? { id: last.id, subject: last.subject, sentAt: last.sentAt, sent: stats.sent, opened: stats.opened, clicked: stats.clicked } : null,
    subscribers,
    joinedThisMonth: joined?.total ?? 0,
    signUps,
    spentCents,
    cap,
  }
}

export type NewsletterOverview = Awaited<ReturnType<typeof newsletterOverview>>
