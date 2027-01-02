import { and, desc, eq, ilike, inArray, isNotNull, isNull, or, sql } from "drizzle-orm"

import { OWNER_QUESTION_MAX, type OwnerQuestion } from "@/lib/my-dashboard/desk"
import type { RequestSort } from "@/lib/directory/request-sort"
import { QUESTION_ERRORS } from "@/lib/my-dashboard/sentences"
import { now, uuid } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { sendDirectoryEmail } from "@/server/directory/mail"
import { requestOrder } from "@/server/directory/request-order"
import { directoryClaims, directoryListings } from "@/server/directory/schema"
import { siteForJobs } from "@/server/jobs/site"
import { ringBell } from "@/server/my-dashboard/notices"
import { directoryOwnerQuestions } from "@/server/my-dashboard/schema"
import { customShellUsers } from "@/server/schema"

/**
 * "Ask the admin" (task directory/52, Part 28): an owner's question about their
 * listing, and the one answer to it. It waits in Needs you on the admin's
 * Listings dashboard and emails no admin. The answer reaches the owner as a
 * notice in the bell and an email.
 */

/** How many of an owner's questions about one listing can wait at once. */
const MOST_WAITING = 5

/** What this account asked about these listings, newest first. */
export async function questionsFrom(userId: string, listingIds: string[], database: CustomShellDb = db): Promise<OwnerQuestion[]> {
  if (!listingIds.length) return []
  const rows = await database
    .select()
    .from(directoryOwnerQuestions)
    .where(and(eq(directoryOwnerQuestions.userId, userId), inArray(directoryOwnerQuestions.listingId, listingIds)))
    .orderBy(desc(directoryOwnerQuestions.createdAt))
    .limit(100)
  return rows.map((row) => ({
    id: row.id,
    listingId: row.listingId,
    question: row.question,
    askedAt: row.createdAt,
    answer: row.answeredAt ? { text: row.answer, at: row.answeredAt } : null,
  }))
}

export async function askAdmin(userId: string, listingId: string, words: string, database: CustomShellDb = db): Promise<void> {
  const question = words.trim().slice(0, OWNER_QUESTION_MAX)
  if (!question) throw new Error(QUESTION_ERRORS.empty)
  const [claim] = await database
    .select({ workspaceId: directoryClaims.workspaceId })
    .from(directoryClaims)
    .where(and(eq(directoryClaims.userId, userId), eq(directoryClaims.listingId, listingId), eq(directoryClaims.status, "approved")))
    .limit(1)
  if (!claim) throw new Error("You do not look after that listing.")
  const waiting = await questionsFrom(userId, [listingId], database)
  if (waiting.filter((each) => !each.answer).length >= MOST_WAITING) throw new Error(QUESTION_ERRORS.waiting)
  await database.insert(directoryOwnerQuestions).values({ id: uuid(), workspaceId: claim.workspaceId, listingId, userId, question, createdAt: now() })
}

/** The owner takes a question back while nobody has answered it. */
export async function takeBackQuestion(userId: string, id: string, database: CustomShellDb = db): Promise<void> {
  const [gone] = await database
    .delete(directoryOwnerQuestions)
    .where(and(eq(directoryOwnerQuestions.id, id), eq(directoryOwnerQuestions.userId, userId), isNull(directoryOwnerQuestions.answeredAt)))
    .returning({ id: directoryOwnerQuestions.id })
  if (!gone) throw new Error(QUESTION_ERRORS.gone)
}

/** A question as the admin's list and its record show it. */
export type QuestionSummary = {
  id: string
  listingId: string
  listingTitle: string
  listingImage: string
  ownerName: string
  ownerEmail: string
  question: string
  answer: string
  createdAt: Date
  answeredAt: Date | null
}

export async function listQuestions(
  workspaceId: string,
  options: {
    status?: "waiting" | "answered"
    /** Matches the listing's title, the question, and the owner's name or email. */
    search?: string
    /** One of them alone. */
    id?: string
    limit?: number
    offset?: number
  } & RequestSort = {},
  database: CustomShellDb = db
): Promise<{ questions: QuestionSummary[]; total: number }> {
  const pattern = options.search?.trim() ? `%${options.search.trim()}%` : null
  const rows = await database
    .select({
      id: directoryOwnerQuestions.id,
      listingId: directoryOwnerQuestions.listingId,
      listingTitle: directoryListings.title,
      listingImage: directoryListings.featuredImage,
      ownerName: customShellUsers.name,
      ownerEmail: customShellUsers.email,
      question: directoryOwnerQuestions.question,
      answer: directoryOwnerQuestions.answer,
      createdAt: directoryOwnerQuestions.createdAt,
      answeredAt: directoryOwnerQuestions.answeredAt,
      total: sql<number>`count(*) over ()::int`,
    })
    .from(directoryOwnerQuestions)
    .innerJoin(directoryListings, eq(directoryListings.id, directoryOwnerQuestions.listingId))
    .innerJoin(customShellUsers, eq(customShellUsers.id, directoryOwnerQuestions.userId))
    .where(
      and(
        eq(directoryOwnerQuestions.workspaceId, workspaceId),
        options.status === "waiting" ? isNull(directoryOwnerQuestions.answeredAt) : undefined,
        options.status === "answered" ? isNotNull(directoryOwnerQuestions.answeredAt) : undefined,
        options.id ? eq(directoryOwnerQuestions.id, options.id) : undefined,
        pattern
          ? or(
              ilike(directoryListings.title, pattern),
              ilike(directoryOwnerQuestions.question, pattern),
              ilike(customShellUsers.name, pattern),
              ilike(customShellUsers.email, pattern)
            )
          : undefined
      )
    )
    .orderBy(...requestOrder(options, { name: directoryListings.title, at: directoryOwnerQuestions.createdAt, id: directoryOwnerQuestions.id }))
    .limit(Math.min(Math.max(options.limit ?? 50, 1), 200))
    .offset(Math.max(options.offset ?? 0, 0))
  return { questions: rows.map(({ total: _total, ...row }) => row), total: rows[0]?.total ?? 0 }
}

/** The admin's answer. It is saved first, and a failed email never undoes it. `emailed` is whether the owner was told. */
export async function answerQuestion(
  workspaceId: string,
  input: { id: string; answer: string; adminId: string },
  options: { database?: CustomShellDb; send?: typeof sendDirectoryEmail } = {}
): Promise<{ emailed: boolean }> {
  const database = options.database ?? db
  const answer = input.answer.trim().slice(0, OWNER_QUESTION_MAX)
  if (!answer) throw new Error(QUESTION_ERRORS.noAnswer)
  const [answered] = await database
    .update(directoryOwnerQuestions)
    .set({ answer, answeredAt: now(), answeredByUserId: input.adminId })
    .where(
      and(
        eq(directoryOwnerQuestions.id, input.id),
        eq(directoryOwnerQuestions.workspaceId, workspaceId),
        isNull(directoryOwnerQuestions.answeredAt)
      )
    )
    .returning({ userId: directoryOwnerQuestions.userId, listingId: directoryOwnerQuestions.listingId, question: directoryOwnerQuestions.question })
  if (!answered) throw new Error(QUESTION_ERRORS.gone)

  const [about] = await database
    .select({ title: directoryListings.title, email: customShellUsers.email })
    .from(directoryListings)
    .innerJoin(customShellUsers, eq(customShellUsers.id, answered.userId))
    .where(eq(directoryListings.id, answered.listingId))
    .limit(1)
  if (!about) return { emailed: false }
  const href = `/my/business/listing?listing=${answered.listingId}` as const
  await ringBell({ siteId: workspaceId, to: { userId: answered.userId }, text: `Your question about ${about.title} was answered`, href }, database)
  try {
    const site = await siteForJobs(workspaceId, database)
    const sent = await (options.send ?? sendDirectoryEmail)(
      {
        workspaceId,
        to: about.email,
        subject: `An answer to your question about ${about.title}`,
        lines: [`You asked: ${answered.question}`, ...answer.split(/\r?\n/).filter((line) => line.trim())],
        action: { label: "Open your dashboard", url: `${site.url}${href}` },
      },
      database
    )
    return { emailed: sent.delivered }
  } catch {
    // The answer stands. `emailed` stays false, and the record says so.
    return { emailed: false }
  }
}
