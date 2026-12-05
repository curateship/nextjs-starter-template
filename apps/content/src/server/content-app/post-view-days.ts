import { and, eq, inArray, or } from "drizzle-orm"

import type { ViewDay, ViewDayNetwork } from "@/lib/content-app/post-view-days"
import type { CustomShellDb } from "@/server/db"
import { contentPostViewDays } from "@/server/content-app/schema"

/**
 * Keeps a post's views for the day they were read (Features task Part 2). A
 * read with no views keeps nothing, and a second read the same day replaces
 * the first, so each day holds its last reading. Every place that writes a
 * post's views calls this beside it.
 */
export async function recordViewDay(network: ViewDayNetwork, postId: string, views: number | null, at: Date, db: CustomShellDb): Promise<void> {
  if (views === null) return
  const day = at.toISOString().slice(0, 10)
  await db
    .insert(contentPostViewDays)
    .values({ network, postId, day, views, readAt: at })
    .onConflictDoUpdate({ target: [contentPostViewDays.network, contentPostViewDays.postId, contentPostViewDays.day], set: { views, readAt: at } })
}

/** The days kept for each post asked for, oldest first, by `network:postId`. */
export async function readViewDays(posts: readonly { network: ViewDayNetwork; postId: string }[], db: CustomShellDb): Promise<Map<string, ViewDay[]>> {
  const out = new Map<string, ViewDay[]>()
  if (!posts.length) return out
  const byNetwork = new Map<ViewDayNetwork, string[]>()
  for (const post of posts) byNetwork.set(post.network, [...(byNetwork.get(post.network) ?? []), post.postId])
  const rows = await db
    .select({ network: contentPostViewDays.network, postId: contentPostViewDays.postId, day: contentPostViewDays.day, views: contentPostViewDays.views })
    .from(contentPostViewDays)
    .where(or(...[...byNetwork].map(([network, ids]) => and(eq(contentPostViewDays.network, network), inArray(contentPostViewDays.postId, ids)))))
    .orderBy(contentPostViewDays.day)
  for (const row of rows) {
    const key = `${row.network}:${row.postId}`
    out.set(key, [...(out.get(key) ?? []), { day: row.day, views: row.views }])
  }
  return out
}
