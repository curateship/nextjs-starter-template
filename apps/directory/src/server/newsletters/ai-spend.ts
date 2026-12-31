import { and, eq, gte, inArray, like, or, sql, type SQL } from "drizzle-orm"

import { aiCostCents } from "@/lib/ai/ai-models"
import { momentOnSiteDay, siteDay } from "@/lib/posts/site-day"
import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { siteTimeZone } from "@/server/directory/settings"
import { newsletterJobs } from "@/server/newsletters/schema"
import { customShellAiUsageEvents } from "@/server/schema"

/**
 * What the AI cost a site's newsletters (Parts 45 and 46), read from the app's
 * own AI meter. Every call names the site and the draft in its `metadata`.
 *
 * The meter rounds each call to a whole cent, and a call here is often less than
 * one, so the tokens are added up first and priced once for each model.
 */

/** Every Newsletters call's name in the meter starts with this. */
export const AI_FEATURE = "newsletter-"

const usage = customShellAiUsageEvents

async function costOf(where: SQL | undefined, database: CustomShellDb): Promise<number> {
  const rows = await database
    .select({
      model: usage.model,
      input: sql<number>`sum(${usage.inputTokens})::float8`,
      output: sql<number>`sum(${usage.outputTokens})::float8`,
    })
    .from(usage)
    .where(and(like(usage.feature, `${AI_FEATURE}%`), eq(usage.status, "success"), where))
    .groupBy(usage.model)
  return rows.reduce((total, row) => total + aiCostCents(row.model, row.input, row.output), 0)
}

const forSite = (workspaceId: string) => sql`${usage.metadata}->>'workspaceId' = ${workspaceId}`

/** This calendar month's cost in cents, by the site's own time zone. */
export async function monthSpend(workspaceId: string, database: CustomShellDb = db, at: Date = now()): Promise<number> {
  const timeZone = await siteTimeZone(workspaceId, database)
  const month = siteDay(timeZone, at).slice(0, 7)
  return costOf(and(forSite(workspaceId), gte(usage.createdAt, momentOnSiteDay(timeZone, `${month}-01`, "00:00"))), database)
}

/** One newsletter's cost in cents: writing it, and every rewrite and swap since. */
export async function draftSpend(workspaceId: string, broadcastId: string, database: CustomShellDb = db): Promise<number> {
  const jobs = database.select({ id: newsletterJobs.id }).from(newsletterJobs).where(eq(newsletterJobs.broadcastId, broadcastId))
  const draft = sql<string>`${usage.metadata}->>'draft'`
  return costOf(and(forSite(workspaceId), or(eq(draft, broadcastId), inArray(draft, jobs))), database)
}
