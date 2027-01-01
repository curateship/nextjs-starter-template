import { and, asc, desc, eq, ilike, inArray, isNotNull, isNull, sql, type SQL } from "drizzle-orm"

import type { BroadcastStatus } from "@/lib/api/email/broadcasts"
import { NEWSLETTER_AREA } from "@/lib/newsletters/block-types"
import type { NewsletterSortColumn, NewsletterView } from "@/lib/newsletters/dashboard-search"
import { coversText } from "@/lib/newsletters/windows"
import { siteSearchPattern } from "@/lib/pages/site-search"
import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { siteTimeZone } from "@/server/directory/settings"
import { BROADCAST_STATUS_GROUPS } from "@/server/email/broadcasts"
import type { AiProblem } from "@/server/newsletters/ai-ask"
import { draftSpend } from "@/server/newsletters/ai-spend"
import { newsletterDrafts } from "@/server/newsletters/schema"
import { customShellBroadcasts } from "@/server/schema"

/**
 * The Newsletters tab (task newsletters/01, Parts 4, 5 and 30). A newsletter is a
 * broadcast with Directory's own row beside it. Skipped is on that row, because
 * the shell's statuses are the CRM's and are left as they are.
 */

const total = sql<number>`count(*)::int`
const B = customShellBroadcasts
const D = newsletterDrafts

const inView = (view: NewsletterView): SQL | undefined => {
  switch (view) {
    case "drafts":
      return and(eq(B.status, "draft"), isNull(D.skippedAt))
    case "skipped":
      return and(eq(B.status, "draft"), isNotNull(D.skippedAt))
    case "scheduled":
      return inArray(B.status, [...BROADCAST_STATUS_GROUPS.scheduled])
    case "sent":
      return inArray(B.status, [...BROADCAST_STATUS_GROUPS.sent])
    case "all":
      return undefined
  }
}

const ofSite = (workspaceId: string) => and(eq(B.workspaceId, workspaceId), eq(B.appArea, NEWSLETTER_AREA))

export async function listNewsletters(
  workspaceId: string,
  options: { view: NewsletterView; words?: string; sort: NewsletterSortColumn; direction: "asc" | "desc"; limit: number; offset: number },
  database: CustomShellDb = db
) {
  const where = and(ofSite(workspaceId), inView(options.view), options.words ? ilike(B.subject, siteSearchPattern(options.words)) : undefined)
  const order = options.direction === "asc" ? asc : desc
  const by = {
    subject: [sql`lower(${B.subject})`],
    // By the word on the label, where a skipped draft says Skipped.
    status: [sql`case when ${D.skippedAt} is not null then 'skipped' else ${B.status} end`],
    template: [sql`lower(${D.templateName})`],
    written: [D.writtenAt],
    // Not sent, then waiting for its time by that time, then the least and the most sent.
    progress: [sql`case ${B.status} when 'draft' then 0 when 'scheduled' then 1 else 2 end`, B.totalSent, sql`coalesce(${B.scheduledAt}, 'epoch'::timestamptz)`],
  }[options.sort]
  const [rows, [counted]] = await Promise.all([
    database
      .select({
        id: B.id,
        subject: B.subject,
        status: B.status,
        scheduledAt: B.scheduledAt,
        sentAt: B.sentAt,
        totalRecipients: B.totalRecipients,
        totalSent: B.totalSent,
        totalFailed: B.totalFailed,
        skippedAt: D.skippedAt,
        templateName: D.templateName,
        testRun: D.testRun,
        writtenAt: D.writtenAt,
      })
      .from(B)
      .innerJoin(D, eq(D.broadcastId, B.id))
      .where(where)
      .orderBy(...by.map((column) => order(column)), desc(D.writtenAt), desc(B.id))
      .limit(options.limit)
      .offset(options.offset),
    database.select({ total }).from(B).innerJoin(D, eq(D.broadcastId, B.id)).where(where),
  ])
  return { rows: rows.map((row) => ({ ...row, status: row.status as BroadcastStatus })), total: counted?.total ?? 0 }
}

export type NewsletterRow = Awaited<ReturnType<typeof listNewsletters>>["rows"][number]

export async function countNewsletters(workspaceId: string, database: CustomShellDb = db): Promise<number> {
  const [row] = await database
    .select({ total: sql<number>`count(*)::int` })
    .from(B)
    .innerJoin(D, eq(D.broadcastId, B.id))
    .where(ofSite(workspaceId))
  return row?.total ?? 0
}

/** What a newsletter's Details say beside what its broadcast knows. */
export async function newsletterDetails(workspaceId: string, broadcastId: string, database: CustomShellDb = db) {
  const [row] = await database
    .select()
    .from(D)
    .where(and(eq(D.workspaceId, workspaceId), eq(D.broadcastId, broadcastId)))
    .limit(1)
  if (!row) return null
  const [timeZone, costCents] = await Promise.all([siteTimeZone(workspaceId, database), draftSpend(workspaceId, broadcastId, database)])
  return {
    templateName: row.templateName,
    /** "Dec 18 to Dec 30", by the site's own days. */
    covers: coversText(row.coversFrom, row.coversTo, timeZone),
    writtenBy: row.writtenBy as "admin" | "automation" | "copy",
    testRun: row.testRun,
    leftOut: Array.isArray(row.leftOut) ? row.leftOut.map(String) : [],
    withoutAi: row.withoutAi as AiProblem | null,
    skippedAt: row.skippedAt,
    writtenAt: row.writtenAt,
    costCents,
  }
}

/** Skip this draft, and Bring back (Part 30). Only a draft can be skipped: a scheduled one has been told when to go. */
export async function setNewsletterSkipped(workspaceId: string, broadcastId: string, skipped: boolean, database: CustomShellDb = db): Promise<void> {
  const drafts = database.select({ id: B.id }).from(B).where(and(ofSite(workspaceId), eq(B.status, "draft")))
  const [saved] = await database
    .update(D)
    .set({ skippedAt: skipped ? now() : null })
    .where(and(eq(D.workspaceId, workspaceId), eq(D.broadcastId, broadcastId), inArray(D.broadcastId, drafts)))
    .returning({ id: D.broadcastId })
  if (!saved) throw new Error("NOT_A_DRAFT")
}
