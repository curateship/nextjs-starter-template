import { and, desc, eq, inArray } from "drizzle-orm"

import { NEWSLETTER_AREA, placesIn } from "@/lib/newsletters/block-types"
import { parseStoredBlocks, type BroadcastBlock } from "@/lib/broadcasts/blocks"
import { db, type CustomShellDb } from "@/server/db"
import { BROADCAST_STATUS_GROUPS } from "@/server/email/broadcasts"
import { newsletterDrafts } from "@/server/newsletters/schema"
import { customShellBroadcasts } from "@/server/schema"

/** Newsletters that have gone out. A skipped draft and a scheduled one have not (Part 31). */

export type SentIssue = { id: string; subject: string; blocks: BroadcastBlock[]; writtenAt: Date }

/** The last ones that went out, newest first. One still sending counts: it has left. */
export async function lastSentIssues(workspaceId: string, limit: number, database: CustomShellDb = db): Promise<SentIssue[]> {
  if (limit < 1) return []
  const rows = await database
    .select({
      id: customShellBroadcasts.id,
      subject: customShellBroadcasts.subject,
      blocks: customShellBroadcasts.blocks,
      writtenAt: newsletterDrafts.writtenAt,
    })
    .from(customShellBroadcasts)
    .innerJoin(newsletterDrafts, eq(newsletterDrafts.broadcastId, customShellBroadcasts.id))
    .where(
      and(
        eq(customShellBroadcasts.workspaceId, workspaceId),
        eq(customShellBroadcasts.appArea, NEWSLETTER_AREA),
        inArray(customShellBroadcasts.status, [...BROADCAST_STATUS_GROUPS.sent])
      )
    )
    .orderBy(desc(newsletterDrafts.writtenAt), desc(customShellBroadcasts.id))
    .limit(limit)
  return rows.map((row) => ({ ...row, blocks: parseStoredBlocks(row.blocks) }))
}

/** Every key the places of these emails stand for. */
export const keysOf = (issues: Pick<SentIssue, "blocks">[]) =>
  new Set(issues.flatMap((issue) => placesIn(issue.blocks).flatMap(({ place }) => [place.key, ...place.same])))
