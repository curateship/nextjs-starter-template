import { and, desc, eq, gte, inArray, isNull } from "drizzle-orm"

import { db as defaultDb, type CustomShellDb } from "@/server/db"

import { commentsOnReddit, shownFind } from "./keywords"
import { STRONG_FIT_FROM, rankReason } from "./reddit/rank"
import { unansweredCounts } from "./replies"
import { promoAccounts, promoComments, promoFinds, promoKeywords, promoProjects } from "./schema"

/**
 * The Today tab in a project's Reddit module: the project's best posts and
 * every reply to its accounts' comments waiting for an answer, in one list
 * each, best first. It was one page across every project until 14 Oct 2026,
 * when Tyler folded Reddit's screens into the project.
 *
 * Nothing here posts. A post opens beside the list, where the account has to
 * be one of the project's; a reply opens in its comment's Replies window.
 */

/** How many posts the list shows. More than a morning's work. */
const TODAY_POSTS = 60

/** The project a Today row is for, named on each row when every project's are listed. */
export type TodayProject = { id: string; name: string }

export type TodayPost = {
  id: string
  project: TodayProject
  title: string
  subreddit: string
  commentCount: number
  postedAt: Date | null
  reason: string
}

export type TodayReply = {
  /** The sent comment the replies sit under. */
  commentId: string
  postTitle: string
  subreddit: string
  /** How many replies directly under it have no answer from the app. */
  toAnswer: number
  /** The newest of those, to read before opening. */
  latest: { author: string; text: string }
  account: { id: string; handle: string }
  project: TodayProject
}

export type TodayView = { posts: TodayPost[]; replies: TodayReply[] }

/**
 * One project's Strong fit posts and its replies waiting for an answer, for
 * its Today tab; with no project, every project's, for the Projects
 * dashboard's Commenting block, on Reddit.
 */
export async function readToday(
  userId: string,
  projectId: string | null,
  db: CustomShellDb = defaultDb,
  now: Date = new Date()
): Promise<TodayView> {
  const posts = await db
    .select({ find: promoFinds, projectId: promoProjects.id, projectName: promoProjects.name })
    .from(promoFinds)
    .innerJoin(promoKeywords, eq(promoKeywords.id, promoFinds.keywordId))
    .innerJoin(promoProjects, eq(promoProjects.id, promoKeywords.projectId))
    .where(
      and(
        eq(promoFinds.userId, userId),
        eq(promoProjects.userId, userId),
        projectId ? eq(promoKeywords.projectId, projectId) : commentsOnReddit(),
        inArray(promoFinds.status, ["new", "shortlisted"]),
        gte(promoFinds.rank, STRONG_FIT_FROM),
        shownFind(userId)
      )
    )
    .orderBy(desc(promoFinds.rank), desc(promoFinds.postedAt))
    .limit(TODAY_POSTS * 2)

  // The same post can be found by two keywords; it is one post to answer.
  const seen = new Set<string>()
  const todayPosts: TodayPost[] = []
  for (const { find, projectId: findProject, projectName } of posts) {
    const key = find.redditId
    if (seen.has(key)) continue
    seen.add(key)
    todayPosts.push({
      id: find.id,
      project: { id: findProject, name: projectName },
      title: find.title,
      subreddit: find.subreddit,
      commentCount: find.commentCount,
      postedAt: find.postedAt,
      reason: rankReason(
        { position: find.redditPosition, commentCount: find.commentCount, postedAt: find.postedAt },
        now
      ),
    })
    if (todayPosts.length >= TODAY_POSTS) break
  }

  const comments = await db
    .select({
      id: promoComments.id,
      incomingReplies: promoComments.incomingReplies,
      postTitle: promoFinds.title,
      subreddit: promoFinds.subreddit,
      accountId: promoAccounts.id,
      handle: promoAccounts.handle,
      projectId: promoProjects.id,
      projectName: promoProjects.name,
    })
    .from(promoComments)
    .innerJoin(promoFinds, eq(promoFinds.id, promoComments.findId))
    .innerJoin(promoAccounts, eq(promoAccounts.id, promoComments.accountId))
    .innerJoin(promoProjects, eq(promoProjects.id, promoAccounts.projectId))
    .where(
      and(
        eq(promoComments.userId, userId),
        eq(promoProjects.userId, userId),
        projectId ? eq(promoAccounts.projectId, projectId) : commentsOnReddit(),
        eq(promoComments.status, "posted"),
        isNull(promoComments.parentId),
        isNull(promoComments.deletedAt)
      )
    )
    .orderBy(desc(promoComments.postedAt))
  const counts = await unansweredCounts(userId, comments, db)

  const replies: TodayReply[] = []
  for (const comment of comments) {
    const toAnswer = counts.get(comment.id) ?? 0
    if (!toAnswer) continue
    const newest = [...(comment.incomingReplies ?? [])].sort(
      (a, b) => new Date(b.postedAt ?? 0).getTime() - new Date(a.postedAt ?? 0).getTime()
    )[0]
    replies.push({
      commentId: comment.id,
      postTitle: comment.postTitle,
      subreddit: comment.subreddit,
      toAnswer,
      latest: { author: newest?.author ?? "", text: newest?.text ?? "" },
      account: { id: comment.accountId, handle: comment.handle },
      project: { id: comment.projectId, name: comment.projectName },
    })
  }

  return { posts: todayPosts, replies }
}
