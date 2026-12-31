import { and, desc, eq, gte, inArray, isNotNull, isNull, sql } from "drizzle-orm"

import { cleanWidgetLayout, type WidgetLayout } from "@/lib/admin-dashboard/overview-widgets"
import { NEWSLETTER_AREA } from "@/lib/newsletters/block-types"
import { DEFAULT_NEWSLETTER_WIDGETS, defaultNewsletterPage, NEWSLETTER_PAGE_BLOCK_TYPES, NEWSLETTER_PAGE_ERRORS, NEWSLETTER_WIDGET_IDS, withNewsletterSectionsBlock } from "@/lib/newsletters/dashboard-page"
import { NEWSLETTER_LIST_SECTIONS, type NewsletterListSection } from "@/lib/newsletters/dashboard-search"
import { PAGE_MAX_LENGTH, storedPageBody, type StoredPage } from "@/lib/notes/page-body"
import { readCoverImages } from "@/lib/notes/page-cover"
import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { siteTimeZone } from "@/server/directory/settings"
import { BROADCAST_STATUS_GROUPS, listWorkspaceTemplates } from "@/server/email/broadcasts"
import { broadcastDeliveryStats } from "@/server/email/deliveries"
import { newsletterSignUps } from "@/server/newsletter/schema"
import { monthSpend } from "@/server/newsletters/ai-spend"
import { newsletterNeeds, type NewsletterNeed } from "@/server/newsletters/needs"
import { countNewsletters } from "@/server/newsletters/newsletters"
import { newsletterDrafts, newsletterPages } from "@/server/newsletters/schema"
import { readNewsletterSettings } from "@/server/newsletters/settings"
import { newslettersStarted } from "@/server/newsletters/start"
import { countSubscribers, signUpsByBox } from "@/server/newsletters/subscribers"
import { customShellBroadcasts } from "@/server/schema"

/**
 * The Newsletters dashboard's own records (task newsletters/01, Part 4): the
 * site's left page, its rows, every count, and Overview's figures. The same
 * shape as the City tracker dashboard's. Admin only, and always the site's own.
 */

const EMPTY_PAGE = JSON.stringify({ type: "doc", content: [{ type: "paragraph" }] })

const cleanPage = (text: string) => JSON.stringify(withNewsletterSectionsBlock(JSON.parse(storedPageBody(text, NEWSLETTER_PAGE_BLOCK_TYPES) || EMPTY_PAGE)))

async function pageRow(workspaceId: string, database: Pick<CustomShellDb, "select">) {
  const [row] = await database.select().from(newsletterPages).where(eq(newsletterPages.workspaceId, workspaceId)).limit(1)
  return row
}

const pageOf = (row: Awaited<ReturnType<typeof pageRow>>): StoredPage => ({
  body: row?.body ? cleanPage(row.body) : JSON.stringify(defaultNewsletterPage()),
  locked: row?.locked ?? false,
  coverUrl: row?.coverUrl ?? null,
  coverImages: readCoverImages(row?.coverImages),
})

/** The Dashboards block's rows left out, and their dragged order. Overview is never in either. */
export type NewsletterSections = { hidden: NewsletterListSection[]; order: NewsletterListSection[] }

type PageValues = Partial<{ body: string; locked: boolean; coverUrl: string | null; coverImages: string[]; widgets: WidgetLayout; sections: NewsletterSections }>

async function upsertPage(workspaceId: string, values: PageValues, database: CustomShellDb) {
  const at = now()
  await database
    .insert(newsletterPages)
    .values({ workspaceId, body: "", locked: false, coverUrl: null, coverImages: [], sections: {}, ...values, updatedAt: at })
    .onConflictDoUpdate({ target: newsletterPages.workspaceId, set: { ...values, updatedAt: at } })
}

export async function saveNewsletterPageBody(workspaceId: string, body: string, database: CustomShellDb = db) {
  if (body.length > PAGE_MAX_LENGTH) throw new Error(NEWSLETTER_PAGE_ERRORS.tooLong)
  if ((await pageRow(workspaceId, database))?.locked) throw new Error(NEWSLETTER_PAGE_ERRORS.locked)
  await upsertPage(workspaceId, { body: cleanPage(body) }, database)
}

export const setNewsletterPageLock = (workspaceId: string, locked: boolean, database: CustomShellDb = db) => upsertPage(workspaceId, { locked }, database)

export const setNewsletterPageCover = (workspaceId: string, cover: { coverUrl: string | null; coverImages: string[] }, database: CustomShellDb = db) =>
  upsertPage(workspaceId, cover, database)

/** Only real names, each once. */
const readNames = (value: unknown): NewsletterListSection[] =>
  Array.isArray(value) ? [...new Set(value.filter((name): name is NewsletterListSection => (NEWSLETTER_LIST_SECTIONS as readonly unknown[]).includes(name)))] : []

const readSections = (value: { hidden?: unknown; order?: unknown } | undefined): NewsletterSections => ({ hidden: readNames(value?.hidden), order: readNames(value?.order) })

export const saveNewsletterSections = (workspaceId: string, sections: NewsletterSections, database: CustomShellDb = db) =>
  upsertPage(workspaceId, { sections: readSections(sections) }, database)

export async function getNewsletterWidgets(workspaceId: string, database: Pick<CustomShellDb, "select"> = db): Promise<WidgetLayout> {
  const row = await pageRow(workspaceId, database)
  return cleanWidgetLayout(row?.widgets ?? DEFAULT_NEWSLETTER_WIDGETS, NEWSLETTER_WIDGET_IDS, DEFAULT_NEWSLETTER_WIDGETS)
}

export async function saveNewsletterWidgets(workspaceId: string, layout: unknown, database: CustomShellDb = db): Promise<WidgetLayout> {
  const cleaned = cleanWidgetLayout(layout, NEWSLETTER_WIDGET_IDS, DEFAULT_NEWSLETTER_WIDGETS)
  await upsertPage(workspaceId, { widgets: cleaned }, database)
  return cleaned
}

/** Every number the left page and the tabs draw. `reading` is the Needs you list, when the caller reads it anyway. */
export async function newsletterCounts(workspaceId: string, database: CustomShellDb = db, reading: Promise<NewsletterNeed[]> = newsletterNeeds(workspaceId, database)) {
  const [views, needs, templates, subscribers] = await Promise.all([
    countNewsletters(workspaceId, database),
    reading,
    listWorkspaceTemplates(workspaceId, database, NEWSLETTER_AREA),
    countSubscribers(workspaceId, database),
  ])
  return { views, needs: needs.length, templates: templates.length, subscribers }
}

export type NewsletterCounts = Awaited<ReturnType<typeof newsletterCounts>>

/** The left page, its rows and everything it counts, in one read. */
export async function getNewsletterPage(workspaceId: string, database: CustomShellDb = db) {
  const [row, counts, started] = await Promise.all([pageRow(workspaceId, database), newsletterCounts(workspaceId, database), newslettersStarted(workspaceId, database)])
  return { page: pageOf(row), sections: readSections(row?.sections), counts, started }
}

const MONTH_MS = 30 * 24 * 60 * 60 * 1000

export async function newsletterOverview(workspaceId: string, database: CustomShellDb = db, at: Date = now()) {
  const ofSite = and(eq(customShellBroadcasts.workspaceId, workspaceId), eq(customShellBroadcasts.appArea, NEWSLETTER_AREA))
  const drafts = () =>
    database
      .select({ id: customShellBroadcasts.id, subject: customShellBroadcasts.subject, sentAt: customShellBroadcasts.sentAt })
      .from(customShellBroadcasts)
      .innerJoin(newsletterDrafts, eq(newsletterDrafts.broadcastId, customShellBroadcasts.id))
  const [waiting, [newest], [last], subscribers, [joined], signUps, spentCents, { cap }, timeZone] = await Promise.all([
    countNewsletters(workspaceId, database),
    drafts().where(and(ofSite, eq(customShellBroadcasts.status, "draft"), isNull(newsletterDrafts.skippedAt))).orderBy(desc(newsletterDrafts.writtenAt)).limit(1),
    drafts().where(and(ofSite, inArray(customShellBroadcasts.status, [...BROADCAST_STATUS_GROUPS.sent]))).orderBy(sql`${customShellBroadcasts.sentAt} desc nulls last`).limit(1),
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
    waiting: waiting.drafts,
    newestDraft: newest ? { id: newest.id, subject: newest.subject } : null,
    lastSent: last && stats ? { id: last.id, subject: last.subject, sentAt: last.sentAt, sent: stats.sent, opened: stats.opened, clicked: stats.clicked } : null,
    subscribers,
    joinedThisMonth: joined?.total ?? 0,
    signUps,
    spentCents,
    cap,
  }
}

export type NewsletterOverview = Awaited<ReturnType<typeof newsletterOverview>>
