import { and, count, eq, inArray, notInArray } from "drizzle-orm"

import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { shownFind } from "@/server/social/keywords"
import { listLinkedinFinds } from "@/server/social/linkedin/finds"
import { listMediumFinds } from "@/server/social/medium/finds"
import { promoFinds, promoKeywords, promoProjects } from "@/server/social/schema"
import { listXFinds } from "@/server/social/x/finds"
import type { CommentingNetwork } from "@/lib/social/sides"

/**
 * How many posts wait on To look at for each commenting network, one
 * project's or every project's added up, for the Commenting block's rows (Tyler, 28 Nov 2026,
 * pointing at the Reddit row: "there should be an amount of to look at here").
 * Each figure is the To look at tab's own rows: Reddit's posts neither
 * replied to nor skipped, and the rows X's, Medium's and LinkedIn's To look
 * at lists, read the same way their tabs read them.
 */
export async function readToLookCounts(
  userId: string,
  projectId: string | null = null,
  db: CustomShellDb = defaultDb,
  now: Date = new Date()
): Promise<Record<CommentingNetwork, number>> {
  const projects = await db
    .select({ id: promoProjects.id, commenting: promoProjects.commentingNetworks })
    .from(promoProjects)
    .where(and(eq(promoProjects.userId, userId), projectId ? eq(promoProjects.id, projectId) : undefined))
  // Only the projects commenting on the network, as its lists show.
  const using = (network: CommentingNetwork) => projects.filter((project) => project.commenting.includes(network)).map((project) => project.id)

  const reddit = async () => {
    const ids = using("reddit")
    if (!ids.length) return 0
    const [row] = await db
      .select({ n: count() })
      .from(promoFinds)
      .innerJoin(promoKeywords, eq(promoKeywords.id, promoFinds.keywordId))
      .where(
        and(
          eq(promoFinds.userId, userId),
          eq(promoKeywords.userId, userId),
          inArray(promoKeywords.projectId, ids),
          notInArray(promoFinds.status, ["commented", "skipped"]),
          shownFind(userId)
        )
      )
    return row?.n ?? 0
  }
  const sum = async (network: "x" | "medium" | "linkedin") => {
    const read = { x: listXFinds, medium: listMediumFinds, linkedin: listLinkedinFinds }[network]
    const lists = await Promise.all(
      using(network).map((projectId) => read(userId, { projectId, keywordId: null, tab: "new", limit: null }, db, now))
    )
    return lists.reduce((total, rows) => total + rows.length, 0)
  }

  const [redditCount, x, medium, linkedin] = await Promise.all([reddit(), sum("x"), sum("medium"), sum("linkedin")])
  return { reddit: redditCount, x, medium, linkedin }
}
