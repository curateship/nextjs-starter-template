import { and, eq, inArray, isNull } from "drizzle-orm"

import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { promoComments, promoFinds } from "@/server/social/schema"

/**
 * How a Reddit account's comments did (Features task Part 5;
 * `workspace/docs/reddit/accounts-dashboard.md`, "How its comments did"):
 * every comment it sent on a post, counted from each comment's last reading.
 * Upvotes and replies add up only the comments read so far; a comment nobody
 * has checked adds to Sent and nothing else, as Sent shows a dash for it.
 * A comment the app deleted on a person's press is not counted as removed.
 */
export type RedditAccountResults = {
  /** Comments that landed, answers to replies left out, as Sent lists them. */
  sent: number
  /** Of those, the ones a check has read. */
  checked: number
  upvotes: number
  replies: number
  /** Checked and gone: a moderator or Reddit took it down. */
  removed: number
  /** Each subreddit with a removed comment, the most removed first. */
  removedIn: { subreddit: string; removed: number; checked: number }[]
}

/** Two removed in one subreddit is a pattern, one is a moderator's bad day. */
export const REMOVALS_FOR_A_WARNING = 2

export async function redditAccountResults(userId: string, accountIds: string[], db: CustomShellDb = defaultDb): Promise<Map<string, RedditAccountResults>> {
  const out = new Map<string, RedditAccountResults>()
  if (!accountIds.length) return out
  const rows = await db
    .select({
      accountId: promoComments.accountId,
      subreddit: promoFinds.subreddit,
      upvotes: promoComments.upvotes,
      replyCount: promoComments.replyCount,
      stillVisible: promoComments.stillVisible,
      checkedAt: promoComments.checkedAt,
      deletedAt: promoComments.deletedAt,
    })
    .from(promoComments)
    .innerJoin(promoFinds, eq(promoFinds.id, promoComments.findId))
    .where(and(eq(promoComments.userId, userId), eq(promoComments.status, "posted"), isNull(promoComments.parentId), inArray(promoComments.accountId, accountIds)))

  const bySubreddit = new Map<string, Map<string, { subreddit: string; removed: number; checked: number }>>()
  for (const row of rows) {
    const results = out.get(row.accountId) ?? { sent: 0, checked: 0, upvotes: 0, replies: 0, removed: 0, removedIn: [] }
    out.set(row.accountId, results)
    results.sent += 1
    // Deleted on a person's press, or never read: nothing more to count.
    if (row.deletedAt || row.checkedAt === null || row.stillVisible === null) continue
    results.checked += 1
    results.upvotes += row.upvotes ?? 0
    results.replies += row.replyCount ?? 0
    const subs = bySubreddit.get(row.accountId) ?? new Map()
    bySubreddit.set(row.accountId, subs)
    const key = row.subreddit.toLowerCase()
    const sub = subs.get(key) ?? { subreddit: row.subreddit, removed: 0, checked: 0 }
    subs.set(key, sub)
    sub.checked += 1
    if (!row.stillVisible) {
      sub.removed += 1
      results.removed += 1
    }
  }
  for (const [accountId, subs] of bySubreddit) {
    out.get(accountId)!.removedIn = [...subs.values()].filter((sub) => sub.removed > 0).sort((a, b) => b.removed - a.removed || a.subreddit.localeCompare(b.subreddit))
  }
  return out
}

/** The warning on the account's row once its comments keep being taken down in one subreddit, or null. */
export function removalWarning(results: RedditAccountResults | undefined): string | null {
  const worst = results?.removedIn[0]
  if (!worst || worst.removed < REMOVALS_FOR_A_WARNING) return null
  const more = results.removedIn.filter((sub) => sub.removed >= REMOVALS_FOR_A_WARNING).length - 1
  return `${worst.removed} of ${worst.checked} checked comments removed in r/${worst.subreddit}${more > 0 ? `, and in ${more} more` : ""}`
}
