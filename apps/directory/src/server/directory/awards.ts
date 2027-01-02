import { and, asc, count, desc, eq, ilike, inArray, isNull, ne, notInArray, or, sql, type SQL } from "drizzle-orm"

import {
  AWARD_SORT_COLUMNS,
  BALLOT_LINK_DAYS,
  BALLOT_FIRST_PLACES,
  BALLOT_PAGE_PLACES,
  BALLOTS_PER_HOUR,
  MAX_AWARD_INTRO,
  MAX_AWARD_QUESTION_TITLE,
  MAX_AWARD_QUESTIONS,
  MAX_AWARD_TITLE,
  awardPagePath,
  awardMoment,
  awardPlaceLabel,
  awardPosterPath,
  awardPublishProblem,
  awardStage,
  awardWhenProblem,
  awardYear,
  listOfWords,
  rankAwardCounts,
  type AwardPlace,
  type AwardSortColumn,
  type AwardStage,
  type AwardStatus,
  type AwardWhen,
} from "@/lib/directory/awards"
import { type BulkChange, countBulkChange } from "@/lib/bulk-change"
import { looksLikeEmail } from "@/lib/directory/submission-fields"
import { slugFromTitle, slugProblem } from "@/lib/directory/slugs"
import { formatEventClock, formatEventDay, timeZoneLabel, wallClockAt } from "@/lib/events/event-time"
import { enforceRateLimit, RateLimitError } from "@/server/auth/rate-limit"
import { createSecretToken, hashToken, uuid } from "@/server/auth/security"
import { readPageVisibility } from "@/server/content/pages"
import { db, type CustomShellDb } from "@/server/db"
import { trackerIsPublic, withJustOpened } from "@/server/city-tracker/public-lists"
import {
  publicListingCardsByIds,
  type PublicListingCard,
  type PublicSite,
  type VisitorSite,
} from "@/server/directory/public"
import {
  categories,
  categoryRelationships,
  directoryAwardBallots,
  directoryAwardPlaces,
  directoryAwardQuestions,
  directoryAwards,
  directoryAwardVotes,
  directoryListings,
  LISTING_CONTENT_TYPE,
  type AwardBallotPick,
} from "@/server/directory/schema"
import { siteTimeZone } from "@/server/directory/settings"
import { firstFreeSlug, requireFreeSlug } from "@/server/directory/slug-rules"
import { enforceDeliverableEmail } from "@/server/email/deliverability"
import { upsertWorkspaceContact } from "@/server/people/contacts"

/**
 * The readers' choice vote (directory task 50, Part 2). Tyler's picks,
 * 13 Dec 2026:
 *
 * - **An awards event with many questions.** Each question names one
 *   category, and every published listing in it is on that question's ballot.
 * - **Proved by email link, no account.** A ballot counts for nothing until
 *   the link sent to its email is tapped.
 * - **Once per vote.** One vote per email in each question for the whole
 *   time voting is open; the first one confirmed stands.
 * - **Nothing until it closes.** No public page or door gives a count or an
 *   order while voting is open, and the results page shows the order only.
 * - **Winner and two finalists, kept for good.** Written once at closing,
 *   and no later event touches them.
 * - **Throwaway email services are refused**, with sign-up's own list.
 * - **The newsletter box starts unticked**, and a ticked one adds the
 *   contact only when the link is tapped.
 *
 * Every read and write names its site, and a second site's votes, ballots
 * and badges are never reachable from the first.
 */

const AWARD_NOUN = { one: "award", many: "awards" }

/** What the Contacts list says a voter who ticked the newsletter box came from. */
export const AWARD_CONTACT_SOURCE = "Readers' choice awards"

export type DirectoryAward = AwardWhen & {
  id: string
  title: string
  slug: string
  intro: string
  status: AwardStatus
  publishedAt: Date | null
  resultsAt: Date | null
  createdAt: Date
  updatedAt: Date
}

/** A row on the Votes list. */
export type AwardSummary = DirectoryAward & {
  questions: number
  stage: AwardStage
}

type AwardRow = typeof directoryAwards.$inferSelect

function toAward(row: AwardRow): DirectoryAward {
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    intro: row.intro,
    status: row.status === "published" ? "published" : "draft",
    opensDate: row.opensDate,
    opensTime: row.opensTime,
    closesDate: row.closesDate,
    closesTime: row.closesTime,
    publishedAt: row.publishedAt,
    resultsAt: row.resultsAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

function cleanTitle(raw: string): string {
  const title = raw.trim().slice(0, MAX_AWARD_TITLE)
  if (!title) throw new Error("An award needs a title.")
  return title
}

function cleanQuestionTitle(raw: string): string {
  const title = raw.trim().slice(0, MAX_AWARD_QUESTION_TITLE)
  if (!title) throw new Error("Every question needs a title, like Best patio.")
  return title
}

async function slugIsTaken(siteId: string, slug: string, exceptId: string | null, database: CustomShellDb) {
  const [row] = await database
    .select({ id: directoryAwards.id })
    .from(directoryAwards)
    .where(
      and(
        eq(directoryAwards.workspaceId, siteId),
        eq(directoryAwards.slug, slug),
        exceptId ? ne(directoryAwards.id, exceptId) : undefined
      )
    )
    .limit(1)
  return Boolean(row)
}

/** "2026-12-20" moved on by whole days. Read in UTC so no zone can shift it. */
function addDays(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)
}

// ---------------------------------------------------------------------------
// The ballot
// ---------------------------------------------------------------------------

/**
 * The one rule for who is on a question's ballot: a published listing on
 * this site filed in the question's category. Draft and closed listings are
 * not. The search, the vote, its confirmation and the count all read this,
 * so a listing outside the category cannot be voted for even by calling the
 * door directly.
 */
function onBallot(siteId: string, categoryId: string): SQL {
  return and(
    eq(directoryListings.workspaceId, siteId),
    eq(directoryListings.status, "published"),
    sql`exists (
      select 1 from ${categoryRelationships}
      where ${categoryRelationships.categoryId} = ${categoryId}
        and ${categoryRelationships.contentType} = ${LISTING_CONTENT_TYPE}
        and ${categoryRelationships.contentId} = ${directoryListings.id}
    )`
  ) as SQL
}

async function ballotSize(siteId: string, categoryId: string | null, database: CustomShellDb): Promise<number> {
  if (!categoryId) return 0
  const [row] = await database
    .select({ total: count() })
    .from(directoryListings)
    .where(onBallot(siteId, categoryId))
  return row?.total ?? 0
}

/** Which of these listings are on the question's ballot. */
async function listingsOnBallot(
  siteId: string,
  categoryId: string,
  listingIds: string[],
  database: Pick<CustomShellDb, "select">
): Promise<Set<string>> {
  if (listingIds.length === 0) return new Set()
  const rows = await database
    .select({ id: directoryListings.id })
    .from(directoryListings)
    .where(and(onBallot(siteId, categoryId), inArray(directoryListings.id, listingIds)))
  return new Set(rows.map((row) => row.id))
}

/** Every listing on a question's ballot now, for the opening email. */
export async function ballotListingIds(siteId: string, categoryId: string, database: CustomShellDb = db): Promise<string[]> {
  const rows = await database.select({ id: directoryListings.id }).from(directoryListings).where(onBallot(siteId, categoryId))
  return rows.map((row) => row.id)
}

/**
 * A place on a ballot, as the ballot draws it: its photo, its name, and where
 * it is (its neighbourhood, or its street address on a site without them).
 */
export type BallotListing = { id: string; title: string; image: string; area: string }

/** One stretch of a ballot, A to Z, and whether the list goes on past it. */
export type BallotStretch = { places: BallotListing[]; more: boolean }

/** These listings as the ballot draws them, in the order given. */
async function ballotCards(siteId: string, listingIds: string[], database: CustomShellDb): Promise<BallotListing[]> {
  const cards = await publicListingCardsByIds(siteId, listingIds, database)
  return cards.map((card) => ({
    id: card.id,
    title: card.title,
    image: card.featuredImage,
    area: card.neighbourhood?.name ?? card.address,
  }))
}

/**
 * Places on a ballot whose names hold the words typed, A to Z, from `offset`
 * on. The order is the alphabet, so it says nothing about how anybody voted.
 */
async function ballotStretch(
  siteId: string,
  categoryId: string,
  input: { query: string; offset: number; limit: number },
  database: CustomShellDb
): Promise<BallotStretch> {
  const words = input.query.trim().slice(0, 80)
  const rows = await database
    .select({ id: directoryListings.id })
    .from(directoryListings)
    .where(
      and(
        onBallot(siteId, categoryId),
        words ? ilike(directoryListings.title, `%${words.replace(/[\\%_]/g, (char) => `\\${char}`)}%`) : undefined
      )
    )
    .orderBy(asc(directoryListings.title), asc(directoryListings.id))
    .offset(input.offset)
    .limit(input.limit + 1)
  const ids = rows.slice(0, input.limit).map((row) => row.id)
  return { places: await ballotCards(siteId, ids, database), more: rows.length > input.limit }
}

// ---------------------------------------------------------------------------
// The admin's Votes row
// ---------------------------------------------------------------------------

function questionCount() {
  return sql<number>`(
    select count(*)::int from directory_award_questions question
    where question.award_id = directory_awards.id
  )`.mapWith(Number)
}

/** Which awards a list shows: this site's, narrowed by the search and the filters. */
function awardListWhere(siteId: string, options: { search?: string; status?: AwardStatus }): SQL | undefined {
  const search = options.search?.trim()
  const pattern = search ? `%${search}%` : null
  return and(
    eq(directoryAwards.workspaceId, siteId),
    pattern ? or(ilike(directoryAwards.title, pattern), ilike(directoryAwards.slug, pattern)) : undefined,
    options.status ? eq(directoryAwards.status, options.status) : undefined
  )
}

/** Every award the search and the filters find, over all the pages, for Select. */
export async function matchingAwardIds(
  siteId: string,
  query: { search?: string; status?: AwardStatus },
  database: CustomShellDb = db
): Promise<string[]> {
  const rows = await database.select({ id: directoryAwards.id }).from(directoryAwards).where(awardListWhere(siteId, query))
  return rows.map((row) => row.id)
}

/** How many awards each of Filter's choices would leave. */
export async function awardFilterCounts(
  siteId: string,
  query: { search?: string },
  database: CustomShellDb = db
): Promise<Record<"status", Record<string, number>>> {
  const rows = await database
    .select({ status: directoryAwards.status, total: count() })
    .from(directoryAwards)
    .where(awardListWhere(siteId, { search: query.search }))
    .groupBy(directoryAwards.status)
  return { status: Object.fromEntries(rows.map((row) => [row.status, row.total])) }
}

export async function listAwards(
  siteId: string,
  options: {
    search?: string
    status?: AwardStatus
    sort?: AwardSortColumn
    direction?: "asc" | "desc"
    limit?: number
    offset?: number
  } = {},
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<{ awards: AwardSummary[]; total: number; today: string }> {
  const limit = Math.min(Math.max(options.limit ?? 50, 1), 200)
  const offset = Math.max(options.offset ?? 0, 0)
  const where = awardListWhere(siteId, options)

  const sort = AWARD_SORT_COLUMNS.includes(options.sort ?? "updated") ? (options.sort ?? "updated") : "updated"
  const column = {
    title: directoryAwards.title,
    status: directoryAwards.status,
    opens: sql`${directoryAwards.opensDate} || 'T' || ${directoryAwards.opensTime}`,
    updated: directoryAwards.updatedAt,
  }[sort]
  const order = options.direction === "asc" ? asc : desc

  const [rows, [countRow], timeZone] = await Promise.all([
    database
      .select({ award: directoryAwards, questions: questionCount() })
      .from(directoryAwards)
      .where(where)
      .orderBy(order(column), asc(directoryAwards.id))
      .limit(limit)
      .offset(offset),
    database.select({ total: count() }).from(directoryAwards).where(where),
    siteTimeZone(siteId, database),
  ])

  return {
    awards: rows.map((row) => ({
      ...toAward(row.award),
      questions: row.questions,
      stage: awardStage(row.award, timeZone, at),
    })),
    total: countRow?.total ?? 0,
    today: wallClockAt(timeZone, at).slice(0, 10),
  }
}

export type AwardQuestionForEdit = {
  id: string
  title: string
  categoryId: string | null
  categoryName: string | null
  /** How many listings are on its ballot now. */
  ballot: number
}

/** One listing's count in one question, for the admin once voting has closed. */
export type AwardCountRow = {
  listingId: string
  title: string
  votes: number
  place: AwardPlace | null
}

export type AwardForEdit = {
  award: DirectoryAward
  stage: AwardStage
  timeZone: string
  /**
   * Whether voting has started: the vote is published and its opening time
   * has passed, or somebody has already sent a ballot. From then on the
   * address, the opening time and which category each question asks about
   * are fixed.
   */
  started: boolean
  questions: AwardQuestionForEdit[]
  /** Each question's counts once voting has closed, and null before. */
  results: { questionId: string; rows: AwardCountRow[] }[] | null
  /** How many people have confirmed a vote, shown once voting has closed. */
  voters: number | null
}

async function awardOnSite(siteId: string, id: string, database: CustomShellDb) {
  const [row] = await database
    .select()
    .from(directoryAwards)
    .where(and(eq(directoryAwards.workspaceId, siteId), eq(directoryAwards.id, id)))
    .limit(1)
  return row ?? null
}

async function questionsOf(siteId: string, awardId: string, database: CustomShellDb) {
  return database
    .select({
      id: directoryAwardQuestions.id,
      title: directoryAwardQuestions.title,
      categoryId: directoryAwardQuestions.categoryId,
      categoryName: categories.name,
      position: directoryAwardQuestions.position,
    })
    .from(directoryAwardQuestions)
    .leftJoin(categories, eq(categories.id, directoryAwardQuestions.categoryId))
    .where(and(eq(directoryAwardQuestions.workspaceId, siteId), eq(directoryAwardQuestions.awardId, awardId)))
    .orderBy(asc(directoryAwardQuestions.position), asc(directoryAwardQuestions.id))
}

async function hasBallots(awardId: string, database: CustomShellDb): Promise<boolean> {
  const [row] = await database
    .select({ id: directoryAwardBallots.id })
    .from(directoryAwardBallots)
    .where(eq(directoryAwardBallots.awardId, awardId))
    .limit(1)
  return Boolean(row)
}

async function votingStarted(row: AwardRow, timeZone: string, at: Date, database: CustomShellDb) {
  if (row.status === "published" && awardStage(row, timeZone, at) !== "upcoming") return true
  return hasBallots(row.id, database)
}

/** Every listing that got a confirmed vote in the question, most first, with its place. */
async function questionCounts(
  siteId: string,
  questionId: string,
  database: CustomShellDb
): Promise<AwardCountRow[]> {
  const [rows, places] = await Promise.all([
    database
      .select({
        listingId: directoryAwardVotes.listingId,
        title: directoryListings.title,
        votes: count(),
      })
      .from(directoryAwardVotes)
      .innerJoin(directoryListings, eq(directoryListings.id, directoryAwardVotes.listingId))
      .where(and(eq(directoryAwardVotes.workspaceId, siteId), eq(directoryAwardVotes.questionId, questionId)))
      .groupBy(directoryAwardVotes.listingId, directoryListings.title)
      .orderBy(desc(count()), asc(directoryListings.title)),
    database
      .select({ listingId: directoryAwardPlaces.listingId, place: directoryAwardPlaces.place })
      .from(directoryAwardPlaces)
      .where(and(eq(directoryAwardPlaces.workspaceId, siteId), eq(directoryAwardPlaces.questionId, questionId))),
  ])
  const placeOf = new Map(places.map((row) => [row.listingId, row.place as AwardPlace]))
  return rows.map((row) => ({ ...row, place: placeOf.get(row.listingId) ?? null }))
}

/** The vote on the right of the Votes row, or null when it is not on this site. */
export async function findAwardForEdit(
  siteId: string,
  id: string,
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<AwardForEdit | null> {
  const row = await awardOnSite(siteId, id, database)
  if (!row) return null
  const timeZone = await siteTimeZone(siteId, database)
  const stage = awardStage(row, timeZone, at)
  // Counting is due the moment voting closes; the admin opening it is as
  // good a moment as the background job's.
  if (row.status === "published" && stage === "closed" && !row.resultsAt) {
    await settleAward(siteId, row.id, database, at)
  }
  const fresh = (await awardOnSite(siteId, id, database)) ?? row
  const questions = await questionsOf(siteId, id, database)
  const sizes = await Promise.all(questions.map((question) => ballotSize(siteId, question.categoryId, database)))

  // Nothing until it closes, for the admin too: the counts show once the
  // places are written.
  const closed = Boolean(fresh.resultsAt)
  const results = closed
    ? await Promise.all(
        questions.map(async (question) => ({
          questionId: question.id,
          rows: await questionCounts(siteId, question.id, database),
        }))
      )
    : null
  let voters: number | null = null
  if (closed) {
    const [voterRow] = await database
      .select({ total: sql<number>`count(distinct ${directoryAwardVotes.email})::int` })
      .from(directoryAwardVotes)
      .where(and(eq(directoryAwardVotes.workspaceId, siteId), eq(directoryAwardVotes.awardId, id)))
    voters = voterRow?.total ?? 0
  }

  return {
    award: toAward(fresh),
    stage,
    timeZone,
    started: await votingStarted(fresh, timeZone, at, database),
    questions: questions.map((question, index) => ({
      id: question.id,
      title: question.title,
      categoryId: question.categoryId,
      categoryName: question.categoryName ?? null,
      ballot: sizes[index] ?? 0,
    })),
    results,
    voters,
  }
}

/**
 * A new vote, as a draft. Voting opens a week from today at 9am and closes
 * four weeks after that at 5pm, by the site's clock, until the admin moves
 * either.
 */
export async function createAward(
  siteId: string,
  input: { title: string },
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<DirectoryAward> {
  const title = cleanTitle(input.title)
  const wanted = slugFromTitle(title)
  const problem = slugProblem(wanted)
  if (problem) throw new Error(problem)
  const slug = await firstFreeSlug(wanted, (candidate) => slugIsTaken(siteId, candidate, null, database), AWARD_NOUN)

  const today = wallClockAt(await siteTimeZone(siteId, database), at).slice(0, 10)
  const opensDate = addDays(today, 7)
  const [row] = await database
    .insert(directoryAwards)
    .values({
      id: uuid(),
      workspaceId: siteId,
      title,
      slug,
      opensDate,
      opensTime: "09:00",
      closesDate: addDays(opensDate, 28),
      closesTime: "17:00",
      createdAt: at,
      updatedAt: at,
    })
    .returning()
  if (!row) throw new Error("The award was not created.")
  return toAward(row)
}

export type AwardQuestionInput = {
  /**
   * A new question's id is named by the form, so the next autosave updates it
   * rather than deleting it and adding it again. One that is left out or is
   * not an id gets a fresh one.
   */
  id?: string
  title: string
  categoryId: string | null
}

export type AwardPatch = {
  title?: string
  slug?: string
  intro?: string
  status?: AwardStatus
  opensDate?: string
  opensTime?: string
  closesDate?: string
  closesTime?: string
  /**
   * The closing moment somebody said may end voting now, "2026-12-10T10:30".
   * A closing time that has already gone is refused without it.
   */
  endsVotingAt?: string | null
  /** The whole list, in the vote's new order. */
  questions?: AwardQuestionInput[]
}

/** Any version of uuid, as `crypto.randomUUID()` writes them. */
const UUID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const STARTED_ADDRESS = "Voting has started, so the award's address stays as it is. Owners' posters already point at it."
const STARTED_OPENING = "Voting has started, so the time it opened stays as it is."
const STARTED_QUESTIONS =
  "Voting has started, so questions can be renamed or moved but not added, taken away or pointed at another category."
const ENDS_VOTING =
  "That closing time has already gone, and saving it would end voting now. Open the award again and confirm it there."
const COUNTED_CLOSING = "Voting has closed and the results are in, so the time it closed stays as it is."

/**
 * Saves the vote on the right. `questions` is the whole list in its new
 * order, replaced in one transaction. Once voting has started, the address,
 * the opening time and what each question asks about are fixed, and once the
 * results are in, so is the closing time.
 */
export async function updateAward(
  siteId: string,
  id: string,
  patch: AwardPatch,
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<DirectoryAward> {
  const row = await awardOnSite(siteId, id, database)
  if (!row) throw new Error("That award no longer exists.")
  const timeZone = await siteTimeZone(siteId, database)
  const started = await votingStarted(row, timeZone, at, database)

  const values: Partial<typeof directoryAwards.$inferInsert> = {}
  if (patch.title !== undefined) values.title = cleanTitle(patch.title)
  if (patch.intro !== undefined) values.intro = patch.intro.trim().slice(0, MAX_AWARD_INTRO)

  if (patch.slug !== undefined) {
    const slug = patch.slug.trim() || slugFromTitle(values.title ?? row.title)
    if (slug !== row.slug) {
      if (started) throw new Error(STARTED_ADDRESS)
      await requireFreeSlug(slug, (candidate) => slugIsTaken(siteId, candidate, id, database), AWARD_NOUN)
      values.slug = slug
    }
  }

  const when: AwardWhen = {
    opensDate: patch.opensDate ?? row.opensDate,
    opensTime: patch.opensTime ?? row.opensTime,
    closesDate: patch.closesDate ?? row.closesDate,
    closesTime: patch.closesTime ?? row.closesTime,
  }
  const opensMoved = when.opensDate !== row.opensDate || when.opensTime !== row.opensTime
  const closesMoved = when.closesDate !== row.closesDate || when.closesTime !== row.closesTime
  if (opensMoved && started) throw new Error(STARTED_OPENING)
  if (closesMoved && row.resultsAt) throw new Error(COUNTED_CLOSING)
  if (opensMoved || closesMoved) {
    const problem = awardWhenProblem(when)
    if (problem) throw new Error(problem)
    const endsVoting =
      row.status === "published" && awardStage(row, timeZone, at) === "open" && awardStage(when, timeZone, at) === "closed"
    if (endsVoting && patch.endsVotingAt !== awardMoment(when.closesDate, when.closesTime)) throw new Error(ENDS_VOTING)
    Object.assign(values, when)
  }

  const existing = await questionsOf(siteId, id, database)
  const known = new Map(existing.map((question) => [question.id, question]))
  let questions: Required<AwardQuestionInput>[] | null = null
  if (patch.questions) {
    if (patch.questions.length > MAX_AWARD_QUESTIONS) {
      throw new Error(`An award holds at most ${MAX_AWARD_QUESTIONS} questions.`)
    }
    // An id another vote's question already has is not this one's to take.
    const offered = patch.questions.flatMap((question) =>
      question.id && UUID_SHAPE.test(question.id) && !known.has(question.id) ? [question.id] : []
    )
    const taken = new Set(
      offered.length
        ? (
            await database
              .select({ id: directoryAwardQuestions.id })
              .from(directoryAwardQuestions)
              .where(inArray(directoryAwardQuestions.id, offered))
          ).map((row) => row.id)
        : []
    )
    const named = new Set<string>()
    questions = patch.questions.map((question) => {
      // A repeated id, a taken one, or one that is not an id, is given a fresh one.
      const usable = question.id && UUID_SHAPE.test(question.id) && !named.has(question.id) && !taken.has(question.id)
      const questionId = usable ? question.id! : uuid()
      named.add(questionId)
      return { id: questionId, title: cleanQuestionTitle(question.title), categoryId: question.categoryId || null }
    })
    if (started) {
      const changed =
        questions.some((question) => !known.has(question.id)) ||
        existing.some((question) => !named.has(question.id)) ||
        questions.some((question) => known.get(question.id)?.categoryId !== question.categoryId)
      if (changed) throw new Error(STARTED_QUESTIONS)
    }
    const categoryIds = [...new Set(questions.flatMap((question) => (question.categoryId ? [question.categoryId] : [])))]
    if (categoryIds.length) {
      const found = await database
        .select({ id: categories.id })
        .from(categories)
        .where(and(eq(categories.workspaceId, siteId), inArray(categories.id, categoryIds)))
      if (found.length !== categoryIds.length) throw new Error("One of those categories no longer exists. Pick it again.")
    }
  }

  if (patch.status !== undefined && patch.status !== row.status) {
    if (patch.status === "published") {
      const problem = awardPublishProblem(questions ?? existing, started)
      if (problem) throw new Error(problem)
      values.publishedAt = row.publishedAt ?? at
    }
    values.status = patch.status
  }

  const saved = await database.transaction(async (tx) => {
    const [updated] = await tx
      .update(directoryAwards)
      .set({ ...values, updatedAt: at })
      .where(and(eq(directoryAwards.workspaceId, siteId), eq(directoryAwards.id, id)))
      .returning()
    if (!updated) throw new Error("That award no longer exists.")
    if (questions) {
      const keep = questions.flatMap((question) => (known.has(question.id) ? [question.id] : []))
      await tx
        .delete(directoryAwardQuestions)
        .where(
          and(
            eq(directoryAwardQuestions.awardId, id),
            keep.length ? notInArray(directoryAwardQuestions.id, keep) : undefined
          )
        )
      for (const [position, question] of questions.entries()) {
        if (known.has(question.id)) {
          await tx
            .update(directoryAwardQuestions)
            .set({ title: question.title, categoryId: question.categoryId, position })
            .where(and(eq(directoryAwardQuestions.awardId, id), eq(directoryAwardQuestions.id, question.id)))
        } else {
          await tx.insert(directoryAwardQuestions).values({
            id: question.id,
            awardId: id,
            workspaceId: siteId,
            title: question.title,
            categoryId: question.categoryId,
            position,
            createdAt: at,
          })
        }
      }
    }
    return updated
  })
  return toAward(saved)
}

/**
 * Publishes or unpublishes these. One that can't be published yet stays a
 * draft and says why; the rest go. Taking one down while its voting is open
 * keeps the votes already counted.
 */
export async function setAwardsStatus(
  siteId: string,
  ids: string[],
  status: AwardStatus,
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<BulkChange> {
  const rows = await database
    .select({ id: directoryAwards.id, status: directoryAwards.status })
    .from(directoryAwards)
    .where(and(eq(directoryAwards.workspaceId, siteId), inArray(directoryAwards.id, ids)))
  const same = rows.filter((row) => row.status === status).map((row) => row.id)
  const done: string[] = []
  const refused: BulkChange["kept"] = []
  for (const { id } of rows.filter((row) => row.status !== status)) {
    if (status === "published") {
      const [award, questions] = await Promise.all([awardOnSite(siteId, id, database), questionsOf(siteId, id, database)])
      if (!award) continue
      const started = await votingStarted(award, await siteTimeZone(siteId, database), at, database)
      if (awardPublishProblem(questions, started)) {
        refused.push({
          id,
          reason: questions.some((question) => question.categoryId)
            ? "a question of it has no category"
            : "it has no question with a category",
        })
        continue
      }
    }
    await updateAward(siteId, id, { status }, database, at)
    done.push(id)
  }
  const { kept: gone } = countBulkChange(ids, done, [...same, ...refused.map((each) => each.id)])
  return { done, same, kept: [...refused, ...gone] }
}

/** Deletes votes on this site; their questions, ballots, votes and badges go with them. */
export async function deleteAwards(
  siteId: string,
  ids: string[],
  database: CustomShellDb = db
): Promise<{ done: string[]; kept: string[] }> {
  if (ids.length === 0) return { done: [], kept: [] }
  const deleted = await database
    .delete(directoryAwards)
    .where(and(eq(directoryAwards.workspaceId, siteId), inArray(directoryAwards.id, ids)))
    .returning({ id: directoryAwards.id })
  const done = deleted.map((row) => row.id)
  return { done, kept: ids.filter((id) => !done.includes(id)) }
}

// ---------------------------------------------------------------------------
// Counting at closing
// ---------------------------------------------------------------------------

/**
 * Writes the winners and finalists of a vote whose closing time has passed.
 * The stamp is claimed in the same transaction, so this runs once however
 * many processes ask. A listing that left the ballot before closing (no
 * longer published, or no longer in the category) does not place, and its
 * votes count for nobody. Answers whether this call did the counting.
 */
export async function settleAward(
  siteId: string,
  awardId: string,
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<boolean> {
  const row = await awardOnSite(siteId, awardId, database)
  if (!row || row.status !== "published" || row.resultsAt) return false
  if (awardStage(row, await siteTimeZone(siteId, database), at) !== "closed") return false

  return database.transaction(async (tx) => {
    const [claimed] = await tx
      .update(directoryAwards)
      .set({ resultsAt: at })
      .where(and(eq(directoryAwards.id, awardId), isNull(directoryAwards.resultsAt)))
      .returning({ id: directoryAwards.id })
    if (!claimed) return false

    const questions = await tx
      .select({ id: directoryAwardQuestions.id, categoryId: directoryAwardQuestions.categoryId })
      .from(directoryAwardQuestions)
      .where(eq(directoryAwardQuestions.awardId, awardId))
    for (const question of questions) {
      if (!question.categoryId) continue
      const counts = await tx
        .select({ listingId: directoryAwardVotes.listingId, votes: count() })
        .from(directoryAwardVotes)
        .innerJoin(directoryListings, eq(directoryListings.id, directoryAwardVotes.listingId))
        .where(and(eq(directoryAwardVotes.questionId, question.id), onBallot(siteId, question.categoryId)))
        .groupBy(directoryAwardVotes.listingId)
      const placed = rankAwardCounts(counts).filter((count) => count.place)
      if (placed.length === 0) continue
      await tx.insert(directoryAwardPlaces).values(
        placed.map((count) => ({
          id: uuid(),
          workspaceId: siteId,
          awardId,
          questionId: question.id,
          listingId: count.listingId,
          place: count.place as AwardPlace,
          votes: count.votes,
          createdAt: at,
        }))
      )
    }
    return true
  })
}

// ---------------------------------------------------------------------------
// The public pages
// ---------------------------------------------------------------------------

/**
 * Whether this visitor may open the Awards pages: "everyone", "members" when
 * kept for members and signed in, or null. Every award
 * page follows this switch.
 */
export async function awardsAccessFor(
  siteId: string,
  isSignedIn: () => Promise<boolean>,
  database: CustomShellDb = db
): Promise<"everyone" | "members" | null> {
  const visibility = await readPageVisibility(siteId, "/awards", database)
  if (visibility === "everyone") return "everyone"
  if (visibility === "members" && (await isSignedIn())) return "members"
  return null
}

export type PublicAward = AwardWhen & {
  id: string
  title: string
  slug: string
  intro: string
  stage: AwardStage
  /** The days and times in words, read in the site's zone: "Monday, December 1, 2026 at 9:00 AM". */
  opensText: string
  closesText: string
  /** The site's zone in words, "Eastern Time". */
  zone: string
}

export type PublicAwardQuestion = {
  id: string
  title: string
  /** How many places are on its ballot. */
  ballot: number
  /** The first places on its ballot, A to Z, while voting is open; empty otherwise. */
  first: BallotListing[]
}

export type PublicAwardResult = {
  questionId: string
  title: string
  /** Whether anybody won it. False only when no vote in it was counted. */
  decided: boolean
  /** Winners first, then finalists, published listings only. Never a count. */
  places: { place: AwardPlace; listing: PublicListingCard }[]
}

export type PublicAwardPage = {
  site: PublicSite
  award: PublicAward
  year: string
  questions: PublicAwardQuestion[]
  /** The place an owner's "Vote for us" link picks, by question. */
  picked: Record<string, BallotListing>
  /** The winner and finalists of each question once voting has closed, and null before. */
  results: PublicAwardResult[] | null
}

function momentText(date: string, clock: string) {
  return `${formatEventDay(date)} at ${formatEventClock(clock)}`
}

/** When voting closes, in words: "Thursday, December 31, 2026 at 5:00 PM". Whoever prints it says the zone after it. */
export function awardClosesText(award: Pick<AwardWhen, "closesDate" | "closesTime">): string {
  return momentText(award.closesDate, award.closesTime)
}

function toPublicAward(row: AwardRow, stage: AwardStage, timeZone: string): PublicAward {
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    intro: row.intro,
    opensDate: row.opensDate,
    opensTime: row.opensTime,
    closesDate: row.closesDate,
    closesTime: row.closesTime,
    stage,
    opensText: momentText(row.opensDate, row.opensTime),
    closesText: momentText(row.closesDate, row.closesTime),
    zone: timeZoneLabel(timeZone),
  }
}

function publishedOnSite(siteId: string) {
  return and(eq(directoryAwards.workspaceId, siteId), eq(directoryAwards.status, "published"))
}

/** Every published vote on the site for the Awards page: open first, then coming up, then finished. */
export async function readPublicAwards(
  site: VisitorSite,
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<{ site: PublicSite; awards: PublicAward[] }> {
  const [rows, timeZone] = await Promise.all([
    database
      .select()
      .from(directoryAwards)
      .where(publishedOnSite(site.id))
      .orderBy(desc(directoryAwards.opensDate), desc(directoryAwards.opensTime))
      .limit(120),
    siteTimeZone(site.id, database),
  ])
  const order: Record<AwardStage, number> = { open: 0, upcoming: 1, closed: 2 }
  const awards = rows
    .map((row) => toPublicAward(row, awardStage(row, timeZone, at), timeZone))
    .sort((a, b) => order[a.stage] - order[b.stage])
  return { site: { name: site.name, url: site.url }, awards }
}

async function publicResults(
  siteId: string,
  awardId: string,
  questions: { id: string; title: string }[],
  database: CustomShellDb
): Promise<PublicAwardResult[]> {
  const places = await database
    .select({
      questionId: directoryAwardPlaces.questionId,
      listingId: directoryAwardPlaces.listingId,
      place: directoryAwardPlaces.place,
    })
    .from(directoryAwardPlaces)
    .where(and(eq(directoryAwardPlaces.workspaceId, siteId), eq(directoryAwardPlaces.awardId, awardId)))
  // Published listings only, the cards every public list draws. A winner
  // that has since been unpublished keeps its badge but leaves this page.
  const winners = await publicListingCardsByIds(siteId, places.map((row) => row.listingId), database)
  const tagged = await withJustOpened(siteId, winners, await trackerIsPublic(siteId, database), database)
  const cards = new Map(tagged.map((card) => [card.id, card]))
  return questions.map((question) => ({
    questionId: question.id,
    title: question.title,
    decided: places.some((row) => row.questionId === question.id),
    places: places
      .filter((row) => row.questionId === question.id)
      .flatMap((row) => {
        const listing = cards.get(row.listingId)
        return listing ? [{ place: row.place as AwardPlace, listing }] : []
      })
      // Winners first, then finalists, each A to Z: the order a place has,
      // never the number of votes behind it.
      .sort((a, b) =>
        a.place === b.place ? a.listing.title.localeCompare(b.listing.title) : a.place === "winner" ? -1 : 1
      ),
  }))
}

/**
 * One published vote's page, or null for no such address, a draft or another
 * site's vote alike. Not cached: whether voting is open is a question of the
 * minute, and the results appear the moment it closes. A vote whose closing
 * time has passed is counted here if nothing has counted it yet.
 */
export async function readPublicAward(
  site: VisitorSite,
  slug: string,
  options: { forListing?: string } = {},
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<PublicAwardPage | null> {
  const [row] = await database
    .select()
    .from(directoryAwards)
    .where(and(publishedOnSite(site.id), eq(directoryAwards.slug, slug)))
    .limit(1)
  if (!row) return null
  const timeZone = await siteTimeZone(site.id, database)
  const stage = awardStage(row, timeZone, at)
  if (stage === "closed" && !row.resultsAt) await settleAward(site.id, row.id, database, at)

  const questions = (await questionsOf(site.id, row.id, database)).filter((question) => question.categoryId)
  const [sizes, firsts] = await Promise.all([
    Promise.all(questions.map((question) => ballotSize(site.id, question.categoryId, database))),
    Promise.all(
      questions.map((question) =>
        stage === "open" && question.categoryId
          ? ballotStretch(site.id, question.categoryId, { query: "", offset: 0, limit: BALLOT_FIRST_PLACES }, database)
          : null
      )
    ),
  ])

  const picked: Record<string, BallotListing> = {}
  if (options.forListing && stage !== "closed") {
    const [listing] = await database
      .select({ id: directoryListings.id })
      .from(directoryListings)
      .where(
        and(
          eq(directoryListings.workspaceId, site.id),
          eq(directoryListings.slug, options.forListing),
          eq(directoryListings.status, "published")
        )
      )
      .limit(1)
    const [card] = listing ? await ballotCards(site.id, [listing.id], database) : []
    if (card) {
      for (const question of questions) {
        if (!question.categoryId) continue
        const on = await listingsOnBallot(site.id, question.categoryId, [card.id], database)
        if (on.has(card.id)) picked[question.id] = card
      }
    }
  }

  return {
    site: { name: site.name, url: site.url },
    award: toPublicAward(row, stage, timeZone),
    year: awardYear(row),
    questions: questions.map((question, index) => ({
      id: question.id,
      title: question.title,
      ballot: sizes[index] ?? 0,
      first: firsts[index]?.places ?? [],
    })),
    picked,
    results: stage === "closed" ? await publicResults(site.id, row.id, questions, database) : null,
  }
}

/** A published vote on this site that is open now, with its zone, or null. */
async function openAward(siteId: string, awardId: string, database: CustomShellDb, at: Date) {
  const [row] = await database
    .select()
    .from(directoryAwards)
    .where(and(publishedOnSite(siteId), eq(directoryAwards.id, awardId)))
    .limit(1)
  if (!row) return null
  return awardStage(row, await siteTimeZone(siteId, database), at) === "open" ? row : null
}

/**
 * The places on one question's ballot whose names hold the words typed, A to
 * Z, a page at a time from `offset`. Only while voting is open. The order is
 * the alphabet, so it says nothing about how anybody voted.
 */
export async function searchBallot(
  siteId: string,
  input: { awardId: string; questionId: string; query: string; offset?: number },
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<BallotStretch> {
  const nothing: BallotStretch = { places: [], more: false }
  const award = await openAward(siteId, input.awardId, database, at)
  if (!award) return nothing
  const [question] = await database
    .select({ categoryId: directoryAwardQuestions.categoryId })
    .from(directoryAwardQuestions)
    .where(and(eq(directoryAwardQuestions.awardId, award.id), eq(directoryAwardQuestions.id, input.questionId)))
    .limit(1)
  if (!question?.categoryId) return nothing
  return ballotStretch(
    siteId,
    question.categoryId,
    { query: input.query, offset: Math.max(0, Math.floor(input.offset ?? 0)), limit: BALLOT_PAGE_PLACES },
    database
  )
}

// ---------------------------------------------------------------------------
// Sending a ballot, and its email link
// ---------------------------------------------------------------------------

export type CastOutcome =
  | {
      outcome: "sent"
      email: string
      token: string
      awardTitle: string
      /** "Café Uno for Best patio", one per pick, for the email. */
      picks: string[]
    }
  | { outcome: "refused"; problem: string }

const NOT_OPEN = "Voting is not open right now."

// eslint-disable-next-line no-control-regex
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/

/** "Best patio and Best brunch", "Best patio, Best brunch and Best pizza". */
/**
 * A visitor's ballot: one place in each question they answered, one email.
 * Nothing counts until the link sent to that email is tapped. Every pick is
 * checked against its ballot here, so a listing outside the question's
 * category is refused even when the door is called directly.
 */
export async function castBallot(
  siteId: string,
  input: { awardId: string; picks: AwardBallotPick[]; email: string; newsletter: boolean },
  context: { ip: string; checkEmail?: (email: string) => Promise<void> },
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<CastOutcome> {
  const email = input.email.trim().toLowerCase()
  if (CONTROL_CHARACTERS.test(email) || !looksLikeEmail(email) || email.length > 255) {
    return { outcome: "refused", problem: "Enter a valid email address." }
  }
  const picks = input.picks.filter(
    (pick, index) => input.picks.findIndex((other) => other.questionId === pick.questionId) === index
  )
  if (picks.length === 0) return { outcome: "refused", problem: "Pick a place in at least one question." }

  const award = await openAward(siteId, input.awardId, database, at)
  if (!award) return { outcome: "refused", problem: NOT_OPEN }

  // The counter first, before the mail check's DNS lookups, so a burst of
  // ballots cannot make this server place unlimited outbound requests.
  try {
    await enforceRateLimit(
      `award-ballot:${siteId}:${context.ip}`,
      { maxAttempts: BALLOTS_PER_HOUR, windowSeconds: 60 * 60 },
      database
    )
  } catch (error) {
    if (error instanceof RateLimitError) {
      return {
        outcome: "refused",
        problem: `You have sent ${BALLOTS_PER_HOUR} ballots in the last hour, which is as many as this site takes. Please try again in an hour.`,
      }
    }
    throw error
  }

  try {
    await (context.checkEmail ?? enforceDeliverableEmail)(email)
  } catch (error) {
    const code = error instanceof Error ? error.message : ""
    if (code === "EMAIL_THROWAWAY") {
      return { outcome: "refused", problem: "Throwaway email addresses can't vote. Use your own email address." }
    }
    if (code === "EMAIL_NO_MAILBOX") {
      return { outcome: "refused", problem: "That email address can't receive mail. Check it for a typo." }
    }
    throw error
  }

  const questions = await questionsOf(siteId, award.id, database)
  const byId = new Map(questions.map((question) => [question.id, question]))
  const titles: string[] = []
  for (const pick of picks) {
    const question = byId.get(pick.questionId)
    if (!question?.categoryId) return { outcome: "refused", problem: "One of those questions is no longer in this award. Reload the page." }
    const on = await listingsOnBallot(siteId, question.categoryId, [pick.listingId], database)
    if (!on.has(pick.listingId)) {
      return { outcome: "refused", problem: `That place is not on the ${question.title} ballot. Pick again.` }
    }
  }

  const already = await database
    .select({ questionId: directoryAwardVotes.questionId })
    .from(directoryAwardVotes)
    .where(
      and(
        eq(directoryAwardVotes.awardId, award.id),
        eq(directoryAwardVotes.email, email),
        inArray(
          directoryAwardVotes.questionId,
          picks.map((pick) => pick.questionId)
        )
      )
    )
  if (already.length) {
    const named = questions.filter((question) => already.some((row) => row.questionId === question.id)).map((q) => q.title)
    return {
      outcome: "refused",
      problem: `This email has already voted in ${listOfWords(named)}. Take ${named.length === 1 ? "that pick" : "those picks"} off and send the rest.`,
    }
  }

  const listings = await database
    .select({ id: directoryListings.id, title: directoryListings.title })
    .from(directoryListings)
    .where(
      and(
        eq(directoryListings.workspaceId, siteId),
        inArray(
          directoryListings.id,
          picks.map((pick) => pick.listingId)
        )
      )
    )
  const nameOf = new Map(listings.map((row) => [row.id, row.title]))
  for (const pick of picks) {
    titles.push(`${nameOf.get(pick.listingId) ?? "A place"} for ${byId.get(pick.questionId)?.title ?? "a question"}`)
  }

  const token = createSecretToken()
  await database.insert(directoryAwardBallots).values({
    id: uuid(),
    awardId: award.id,
    workspaceId: siteId,
    email,
    picks: picks.map((pick) => ({ questionId: pick.questionId, listingId: pick.listingId })),
    newsletter: input.newsletter,
    tokenHash: hashToken(token),
    expiresAt: new Date(at.getTime() + BALLOT_LINK_DAYS * 86_400_000),
    createdAt: at,
  })
  return { outcome: "sent", email, token, awardTitle: award.title, picks: titles }
}

export type ConfirmOutcome =
  | {
      outcome: "counted"
      awardTitle: string
      awardSlug: string
      /** The questions whose vote now counts. */
      counted: string[]
      /** The questions this email had already voted in, from another ballot. */
      already: string[]
      /** The questions whose pick has left the ballot since it was sent. */
      gone: string[]
    }
  | { outcome: "closed"; awardTitle: string; awardSlug: string }
  /** The award the link belongs to, or null while it is not published. */
  | { outcome: "already" | "expired"; award: { title: string; slug: string; open: boolean } | null }
  | { outcome: "unknown" }

/**
 * The link in a ballot's email. It counts every pick on the ballot while
 * voting is open, except in a question this email has already voted in,
 * where the first confirmed vote stands. A ticked newsletter box adds the
 * contact now, never before. The link's record stays after its first use, so a
 * second click can say the vote is already counted.
 */
export async function confirmBallot(
  token: string,
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<ConfirmOutcome> {
  const [ballot] = await database
    .select()
    .from(directoryAwardBallots)
    .where(eq(directoryAwardBallots.tokenHash, hashToken(token)))
    .limit(1)
  if (!ballot) return { outcome: "unknown" }

  const [award] = await database
    .select()
    .from(directoryAwards)
    .where(and(publishedOnSite(ballot.workspaceId), eq(directoryAwards.id, ballot.awardId)))
    .limit(1)
  const open = award ? awardStage(award, await siteTimeZone(ballot.workspaceId, database), at) === "open" : false
  const named = award ? { title: award.title, slug: award.slug, open } : null
  if (ballot.confirmedAt) return { outcome: "already", award: named }
  if (award && !open) return { outcome: "closed", awardTitle: award.title, awardSlug: award.slug }
  if (ballot.expiresAt <= at) return { outcome: "expired", award: named }
  if (!award) return { outcome: "unknown" }

  const questions = await questionsOf(ballot.workspaceId, award.id, database)
  const byId = new Map(questions.map((question) => [question.id, question]))

  const result = await database.transaction(async (tx) => {
    const [claimed] = await tx
      .update(directoryAwardBallots)
      .set({ confirmedAt: at })
      .where(and(eq(directoryAwardBallots.id, ballot.id), isNull(directoryAwardBallots.confirmedAt)))
      .returning({ id: directoryAwardBallots.id })
    if (!claimed) return null

    const counted: string[] = []
    const already: string[] = []
    const gone: string[] = []
    for (const pick of ballot.picks) {
      const question = byId.get(pick.questionId)
      if (!question?.categoryId) continue
      const on = await listingsOnBallot(ballot.workspaceId, question.categoryId, [pick.listingId], tx)
      if (!on.has(pick.listingId)) {
        gone.push(question.title)
        continue
      }
      const inserted = await tx
        .insert(directoryAwardVotes)
        .values({
          id: uuid(),
          workspaceId: ballot.workspaceId,
          awardId: award.id,
          questionId: question.id,
          listingId: pick.listingId,
          email: ballot.email,
          ballotId: ballot.id,
          createdAt: at,
        })
        .onConflictDoNothing()
        .returning({ id: directoryAwardVotes.id })
      ;(inserted.length ? counted : already).push(question.title)
    }
    return { counted, already, gone }
  })
  if (!result) return { outcome: "already", award: named }

  if (ballot.newsletter) {
    await upsertWorkspaceContact(ballot.workspaceId, { email: ballot.email, source: AWARD_CONTACT_SOURCE }, database)
  }
  return { outcome: "counted", awardTitle: award.title, awardSlug: award.slug, ...result }
}

// ---------------------------------------------------------------------------
// Badges, and what an owner sees
// ---------------------------------------------------------------------------

/** One badge a listing keeps: "Winner, Best patio 2026". */
export type ListingAwardBadge = { id: string; place: AwardPlace; label: string }

/** Every badge a listing has won on this site, newest vote first. */
export async function listingAwardBadges(
  siteId: string,
  listingId: string,
  database: CustomShellDb = db
): Promise<ListingAwardBadge[]> {
  const rows = await database
    .select({
      id: directoryAwardPlaces.id,
      place: directoryAwardPlaces.place,
      question: directoryAwardQuestions.title,
      opensDate: directoryAwards.opensDate,
    })
    .from(directoryAwardPlaces)
    .innerJoin(directoryAwardQuestions, eq(directoryAwardQuestions.id, directoryAwardPlaces.questionId))
    .innerJoin(directoryAwards, eq(directoryAwards.id, directoryAwardPlaces.awardId))
    .where(and(eq(directoryAwardPlaces.workspaceId, siteId), eq(directoryAwardPlaces.listingId, listingId)))
    // Newest vote first, and in each vote its wins before its finalist places.
    .orderBy(
      desc(directoryAwards.opensDate),
      sql`case when ${directoryAwardPlaces.place} = 'winner' then 0 else 1 end`,
      asc(directoryAwardQuestions.position)
    )
  return rows.map((row) => {
    const place = row.place as AwardPlace
    return { id: row.id, place, label: awardPlaceLabel(place, row.question, awardYear(row)) }
  })
}

/** What the business dashboard shows about votes for one owned listing. */
export type OwnedListingAwards = {
  /** Votes open now with this listing on a ballot: its "Vote for us" link and poster. */
  open: {
    awardTitle: string
    voteUrl: string
    posterUrl: string
    /** "2026-12-31" */
    closesDay: string
    closesText: string
    /** The site's time zone in words, "Eastern Time". */
    zone: string
    questions: string[]
  }[]
  /** Its badges, for the website badge's choice. */
  badges: ListingAwardBadge[]
}

/** The votes and badges for the listings an owner looks after, by listing id. */
export async function awardsForOwnedListings(
  listings: { listingId: string; siteId: string; siteUrl: string; slug: string; status: string }[],
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<Map<string, OwnedListingAwards>> {
  const out = new Map<string, OwnedListingAwards>()
  for (const listing of listings) out.set(listing.listingId, { open: [], badges: [] })
  const published = listings.filter((listing) => listing.status === "published")

  for (const siteId of new Set(published.map((listing) => listing.siteId))) {
    const awards = await database.select().from(directoryAwards).where(publishedOnSite(siteId))
    if (awards.length === 0) continue
    // A link to a page that is switched off leads nowhere. Badges stay.
    if ((await readPageVisibility(siteId, "/awards", database)) === "off") continue
    const timeZone = await siteTimeZone(siteId, database)
    const here = published.filter((listing) => listing.siteId === siteId)
    for (const award of awards) {
      if (awardStage(award, timeZone, at) !== "open") continue
      const questions = await questionsOf(siteId, award.id, database)
      const onWhich = new Map<string, string[]>()
      for (const question of questions) {
        if (!question.categoryId) continue
        const on = await listingsOnBallot(
          siteId,
          question.categoryId,
          here.map((listing) => listing.listingId),
          database
        )
        for (const id of on) onWhich.set(id, [...(onWhich.get(id) ?? []), question.title])
      }
      for (const listing of here) {
        const titles = onWhich.get(listing.listingId)
        if (!titles) continue
        out.get(listing.listingId)?.open.push({
          awardTitle: award.title,
          voteUrl: `${listing.siteUrl}${awardPagePath(award.slug, listing.slug)}`,
          posterUrl: `${listing.siteUrl}${awardPosterPath(award.slug, listing.slug)}`,
          closesDay: award.closesDate,
          closesText: awardClosesText(award),
          zone: timeZoneLabel(timeZone),
          questions: titles,
        })
      }
    }
  }

  for (const listing of listings) {
    const badges = await listingAwardBadges(listing.siteId, listing.listingId, database)
    const entry = out.get(listing.listingId)
    if (entry) entry.badges = badges
  }
  return out
}

/** One award a member voted in, for their dashboard. */
export type MyAwardVotes = {
  id: string
  title: string
  slug: string
  stage: AwardStage
  /** "Friday, December 18 at 5 PM", in the site's zone. */
  closesText: string
  picks: {
    question: string
    /** What they voted for. */
    pick: string
    /** The winners, A to Z, or null until the award has closed and been counted. */
    winners: string[] | null
  }[]
}

/**
 * The awards this email voted in, newest first, with its own picks (task
 * directory/52, Part 29). Before an award closes it names the picks and
 * nothing else, and after it closes it names the winners and never a number:
 * Tyler's rule is "Order only". The caller proves the email is the reader's
 * own (`confirmedEmail`).
 */
export async function myAwardVotes(
  siteId: string,
  email: string,
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<MyAwardVotes[]> {
  const [votes, timeZone] = await Promise.all([
    database
      .select({
        award: directoryAwards,
        questionId: directoryAwardQuestions.id,
        question: directoryAwardQuestions.title,
        pick: directoryListings.title,
      })
      .from(directoryAwardVotes)
      .innerJoin(directoryAwards, eq(directoryAwards.id, directoryAwardVotes.awardId))
      .innerJoin(directoryAwardQuestions, eq(directoryAwardQuestions.id, directoryAwardVotes.questionId))
      .innerJoin(directoryListings, eq(directoryListings.id, directoryAwardVotes.listingId))
      .where(and(publishedOnSite(siteId), eq(directoryAwardVotes.email, email)))
      .orderBy(desc(directoryAwards.opensDate), asc(directoryAwards.id), asc(directoryAwardQuestions.position)),
    siteTimeZone(siteId, database),
  ])
  if (!votes.length) return []
  const places = await database
    .select({ questionId: directoryAwardPlaces.questionId, title: directoryListings.title })
    .from(directoryAwardPlaces)
    .innerJoin(directoryListings, eq(directoryListings.id, directoryAwardPlaces.listingId))
    .where(
      and(
        eq(directoryAwardPlaces.workspaceId, siteId),
        eq(directoryAwardPlaces.place, "winner"),
        inArray(
          directoryAwardPlaces.awardId,
          votes.map((vote) => vote.award.id)
        )
      )
    )
    .orderBy(asc(directoryListings.title))
  const mine = new Map<string, MyAwardVotes>()
  for (const { award, questionId, question, pick } of votes) {
    const stage = awardStage(award, timeZone, at)
    const counted = stage === "closed" && award.resultsAt !== null
    const entry = mine.get(award.id) ?? {
      id: award.id,
      title: award.title,
      slug: award.slug,
      stage,
      closesText: awardClosesText(award),
      picks: [],
    }
    entry.picks.push({
      question,
      pick,
      winners: counted ? places.filter((place) => place.questionId === questionId).map((place) => place.title) : null,
    })
    mine.set(award.id, entry)
  }
  return [...mine.values()]
}

/** The words for a website badge that asks for one of the listing's own badges, or null. */
export async function awardBadgeLabel(
  siteId: string,
  listingId: string,
  badgeId: string,
  database: CustomShellDb = db
): Promise<string | null> {
  const badges = await listingAwardBadges(siteId, listingId, database)
  return badges.find((badge) => badge.id === badgeId)?.label ?? null
}

/** What the poster needs: the vote, and the place it asks people to vote for. */
export type AwardPoster = {
  siteName: string
  awardTitle: string
  listingTitle: string
  questions: string[]
  closesText: string
  /** The site's time zone in words, "Eastern Time". */
  zone: string
  voteUrl: string
}

/**
 * The printable poster for an owner's place in a vote that is open or about
 * to open, or null. It is public on purpose, like the vote page it points at:
 * a poster holds nothing the vote page does not already show.
 */
export async function readAwardPoster(
  site: VisitorSite,
  slug: string,
  forListing: string,
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<AwardPoster | null> {
  const page = await readPublicAward(site, slug, { forListing }, database, at)
  if (!page || page.award.stage === "closed") return null
  const questionTitles = page.questions.filter((question) => page.picked[question.id]).map((question) => question.title)
  const listing = Object.values(page.picked)[0]
  if (!listing) return null
  return {
    siteName: site.name,
    awardTitle: page.award.title,
    listingTitle: listing.title,
    questions: questionTitles,
    closesText: page.award.closesText,
    zone: page.award.zone,
    voteUrl: `${site.url}${awardPagePath(slug, forListing)}`,
  }
}
