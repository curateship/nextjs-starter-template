import { and, asc, eq, inArray } from "drizzle-orm"

import { isPlaceKind, type PlaceKind } from "@/lib/newsletters/block-types"
import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { keysOf, lastSentIssues, type SentIssue } from "@/server/newsletters/issues"
import { newsletterPicks } from "@/server/newsletters/schema"

/**
 * "Put in the next newsletter" and "Keep out of newsletters" (Part 33).
 *
 * Put in holds until a newsletter holding the place has gone out. Whether that
 * happened is read from the sent newsletters themselves, so taking the place out
 * of a draft by hand, or skipping the draft, never uses the choice up.
 */

export type PickChoice = "in" | "out"
export type NewsletterPick = { kind: PlaceKind; recordId: string; choice: PickChoice; createdAt: Date }

/** How far back a choice looks for the newsletter that used it up. */
const ISSUES_READ = 12

const keyOfPick = (pick: Pick<NewsletterPick, "kind" | "recordId">) => `${pick.kind}:${pick.recordId}`

/** The choices that still hold, oldest first. */
export async function readPicks(workspaceId: string, database: CustomShellDb = db, issues?: SentIssue[]): Promise<NewsletterPick[]> {
  const rows = await database
    .select()
    .from(newsletterPicks)
    .where(eq(newsletterPicks.workspaceId, workspaceId))
    .orderBy(asc(newsletterPicks.createdAt), asc(newsletterPicks.recordId))
  const picks = rows.flatMap((row): NewsletterPick[] =>
    isPlaceKind(row.kind) ? [{ kind: row.kind, recordId: row.recordId, choice: row.choice === "out" ? "out" : "in", createdAt: row.createdAt }] : []
  )
  if (!picks.some((pick) => pick.choice === "in")) return picks
  const sent = issues ?? (await lastSentIssues(workspaceId, ISSUES_READ, database))
  return picks.filter((pick) => {
    if (pick.choice === "out") return true
    // Written after the click: an older draft could not have known about it, but one he added it to by hand did.
    return !sent.some((issue) => issue.writtenAt >= pick.createdAt && keysOf([issue]).has(keyOfPick(pick)))
  })
}

/** Sets the choice of these records, or takes it off with null. */
export async function setPicks(
  workspaceId: string,
  kind: PlaceKind,
  recordIds: string[],
  choice: PickChoice | null,
  database: CustomShellDb = db
): Promise<void> {
  const ids = [...new Set(recordIds)]
  if (!ids.length) return
  if (choice === null) {
    await database
      .delete(newsletterPicks)
      .where(and(eq(newsletterPicks.workspaceId, workspaceId), eq(newsletterPicks.kind, kind), inArray(newsletterPicks.recordId, ids)))
    return
  }
  const createdAt = now()
  await database
    .insert(newsletterPicks)
    .values(ids.map((recordId) => ({ workspaceId, kind, recordId, choice, createdAt })))
    .onConflictDoUpdate({
      target: [newsletterPicks.workspaceId, newsletterPicks.kind, newsletterPicks.recordId],
      set: { choice, createdAt },
    })
}

/** What is set on one kind's records, for a dashboard's rows. */
export async function picksOf(workspaceId: string, kind: PlaceKind, database: CustomShellDb = db): Promise<Record<string, PickChoice>> {
  const picks = await readPicks(workspaceId, database)
  return Object.fromEntries(picks.filter((pick) => pick.kind === kind).map((pick) => [pick.recordId, pick.choice]))
}
