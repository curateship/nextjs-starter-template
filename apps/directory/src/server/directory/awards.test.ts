import { PGlite } from "@electric-sql/pglite"
import { and, eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { rankAwardCounts } from "@/lib/directory/awards"
import { awardOpeningEmails, runAwardsPass } from "@/server/directory/award-mail"
import {
  awardsForOwnedListings,
  castBallot,
  confirmBallot,
  createAward,
  findAwardForEdit,
  listingAwardBadges,
  myAwardVotes,
  readPublicAward,
  searchBallot,
  setAwardsStatus,
  settleAward,
  updateAward,
} from "@/server/directory/awards"
import { createCategory } from "@/server/directory/categories"
import { createListing, setListingCategories, updateListing } from "@/server/directory/listings"
import type { VisitorSite } from "@/server/directory/public"
import { directoryAwardQuestions, directoryAwardVotes, directoryClaims } from "@/server/directory/schema"
import { customShellContacts } from "@/server/schema"
import { createTestDatabase, insertUser, insertWorkspace, type TestDatabase } from "@/server/test-support"

/**
 * The readers' choice vote. Two sites throughout, because every vote, ballot
 * and badge belongs to one site, and a query missing its site filter passes
 * every single-site test there is.
 *
 * Voting runs 1 to 31 December 2026 in Toronto, the default site zone.
 */

let client: PGlite
let database: TestDatabase
let alpha: VisitorSite
let beta: VisitorSite

const BEFORE = new Date("2026-11-20T12:00:00Z")
const DURING = new Date("2026-12-10T12:00:00Z")
const AFTER = new Date("2027-01-02T12:00:00Z")
const WHEN = { opensDate: "2026-12-01", opensTime: "09:00", closesDate: "2026-12-31", closesTime: "17:00" }
const realEmail = async () => undefined

beforeEach(async () => {
  const testDb = await createTestDatabase()
  client = testDb.client
  database = testDb.db
  const alphaRow = await insertWorkspace(database, { name: "Alpha" })
  const betaRow = await insertWorkspace(database, { name: "Beta" })
  alpha = { id: alphaRow.id, name: "Alpha", url: "https://alpha.example.com" }
  beta = { id: betaRow.id, name: "Beta", url: "https://beta.example.com" }
})

afterEach(async () => {
  await client.close()
})

async function category(site: { id: string }, name: string) {
  return createCategory(site.id, { name }, database)
}

async function place(site: { id: string }, title: string, categoryIds: string[], status = "published") {
  const made = await createListing(site.id, { title }, database)
  await setListingCategories(site.id, made.id, categoryIds, categoryIds[0] ?? null, database)
  return updateListing(site.id, made.id, { status: status as "published" }, database)
}

/** A published vote with these questions, as [title, categoryId]. */
async function vote(site: { id: string }, questions: [string, string][]) {
  const made = await createAward(site.id, { title: "Best of 2026" }, database, BEFORE)
  await updateAward(
    site.id,
    made.id,
    { ...WHEN, questions: questions.map(([title, categoryId]) => ({ title, categoryId })) },
    database,
    BEFORE
  )
  await updateAward(site.id, made.id, { status: "published" }, database, BEFORE)
  const edit = await findAwardForEdit(site.id, made.id, database, BEFORE)
  return { id: made.id, slug: made.slug, questions: edit!.questions }
}

async function sendAndConfirm(
  site: { id: string },
  awardId: string,
  picks: { questionId: string; listingId: string }[],
  email: string,
  options: { newsletter?: boolean; at?: Date } = {}
) {
  const sent = await castBallot(
    site.id,
    { awardId, picks, email, newsletter: options.newsletter ?? false },
    { ip: `ip-${email}`, checkEmail: realEmail },
    database,
    options.at ?? DURING
  )
  if (sent.outcome !== "sent") throw new Error(sent.problem)
  return confirmBallot(sent.token, database, options.at ?? DURING)
}

async function votesFor(questionId: string) {
  return database.select().from(directoryAwardVotes).where(eq(directoryAwardVotes.questionId, questionId))
}

describe("rankAwardCounts", () => {
  it("lets equal votes share a place and skips the next", () => {
    const ranked = rankAwardCounts([
      { listingId: "a", votes: 10 },
      { listingId: "b", votes: 8 },
      { listingId: "c", votes: 8 },
      { listingId: "d", votes: 5 },
      { listingId: "e", votes: 0 },
    ])
    expect(ranked.map((row) => [row.listingId, row.rank, row.place])).toEqual([
      ["a", 1, "winner"],
      ["b", 2, "finalist"],
      ["c", 2, "finalist"],
      ["d", 4, null],
    ])
  })

  it("makes two winners on a tie at the top", () => {
    const ranked = rankAwardCounts([
      { listingId: "a", votes: 4 },
      { listingId: "b", votes: 4 },
      { listingId: "c", votes: 3 },
      { listingId: "d", votes: 1 },
    ])
    expect(ranked.map((row) => row.place)).toEqual(["winner", "winner", "finalist", null])
  })
})

describe("the ballot", () => {
  it("counts a vote only after its email link is tapped", async () => {
    const patios = await category(alpha, "Patios")
    const cafe = await place(alpha, "Cafe Uno", [patios.id])
    const award = await vote(alpha, [["Best patio", patios.id]])
    const question = award.questions[0]!

    const sent = await castBallot(
      alpha.id,
      { awardId: award.id, picks: [{ questionId: question.id, listingId: cafe.id }], email: "Ada@Example.com", newsletter: false },
      { ip: "1.1.1.1", checkEmail: realEmail },
      database,
      DURING
    )
    expect(sent.outcome).toBe("sent")
    expect(await votesFor(question.id)).toHaveLength(0)

    if (sent.outcome !== "sent") return
    const confirmed = await confirmBallot(sent.token, database, DURING)
    expect(confirmed).toMatchObject({ outcome: "counted", counted: ["Best patio"], already: [], gone: [] })
    const votes = await votesFor(question.id)
    expect(votes.map((row) => [row.listingId, row.email])).toEqual([[cafe.id, "ada@example.com"]])

    // The same link a second time says so, names the award, and counts nothing more.
    expect(await confirmBallot(sent.token, database, DURING)).toEqual({
      outcome: "already",
      award: { title: "Best of 2026", slug: award.slug, open: true },
    })
    expect(await confirmBallot(sent.token, database, AFTER)).toMatchObject({ outcome: "already", award: { open: false } })
    expect(await votesFor(question.id)).toHaveLength(1)
    // Taken off the site, there is no page to send anybody back to.
    await updateAward(alpha.id, award.id, { status: "draft" }, database, DURING)
    expect(await confirmBallot(sent.token, database, DURING)).toEqual({ outcome: "already", award: null })
  })

  it("counts one vote when the link is opened twice at the same moment", async () => {
    const patios = await category(alpha, "Patios")
    const cafe = await place(alpha, "Cafe Uno", [patios.id])
    const award = await vote(alpha, [["Best patio", patios.id]])
    const question = award.questions[0]!
    const sent = await castBallot(
      alpha.id,
      { awardId: award.id, picks: [{ questionId: question.id, listingId: cafe.id }], email: "ada@example.com", newsletter: false },
      { ip: "1.1.1.1", checkEmail: realEmail },
      database,
      DURING
    )
    if (sent.outcome !== "sent") throw new Error(sent.problem)
    const both = await Promise.all([confirmBallot(sent.token, database, DURING), confirmBallot(sent.token, database, DURING)])
    expect(both.map((result) => result.outcome).sort()).toEqual(["already", "counted"])
    expect(await votesFor(question.id)).toHaveLength(1)
  })

  it("points a link that ran out back to the award, and says voting closed once it has", async () => {
    const patios = await category(alpha, "Patios")
    const cafe = await place(alpha, "Cafe Uno", [patios.id])
    const award = await vote(alpha, [["Best patio", patios.id]])
    const sent = await castBallot(
      alpha.id,
      { awardId: award.id, picks: [{ questionId: award.questions[0]!.id, listingId: cafe.id }], email: "ada@example.com", newsletter: false },
      { ip: "1.1.1.1", checkEmail: realEmail },
      database,
      DURING
    )
    if (sent.outcome !== "sent") throw new Error(sent.problem)
    expect(await confirmBallot(sent.token, database, new Date("2026-12-20T12:00:00Z"))).toEqual({
      outcome: "expired",
      award: { title: "Best of 2026", slug: award.slug, open: true },
    })
    expect(await confirmBallot(sent.token, database, AFTER)).toMatchObject({ outcome: "closed", awardSlug: award.slug })
  })

  it("refuses a listing outside the question's category, a draft and another site's", async () => {
    const patios = await category(alpha, "Patios")
    const pizza = await category(alpha, "Pizza")
    const slice = await place(alpha, "Slice", [pizza.id])
    const draft = await place(alpha, "Draft Patio", [patios.id], "draft")
    const betaPatios = await category(beta, "Patios")
    const elsewhere = await place(beta, "Beta Patio", [betaPatios.id])
    const award = await vote(alpha, [["Best patio", patios.id]])
    const question = award.questions[0]!

    for (const listingId of [slice.id, draft.id, elsewhere.id]) {
      const sent = await castBallot(
        alpha.id,
        { awardId: award.id, picks: [{ questionId: question.id, listingId }], email: "ada@example.com", newsletter: false },
        { ip: "1.1.1.1", checkEmail: realEmail },
        database,
        DURING
      )
      expect(sent).toEqual({ outcome: "refused", problem: "That place is not on the Best patio ballot. Pick again." })
    }
  })

  it("takes one vote per email in a question, and votes in two questions", async () => {
    const patios = await category(alpha, "Patios")
    const brunch = await category(alpha, "Brunch")
    const uno = await place(alpha, "Cafe Uno", [patios.id, brunch.id])
    const dos = await place(alpha, "Cafe Dos", [patios.id])
    const award = await vote(alpha, [
      ["Best patio", patios.id],
      ["Best brunch", brunch.id],
    ])
    const [patio, brunchQuestion] = award.questions

    await sendAndConfirm(alpha, award.id, [{ questionId: patio!.id, listingId: uno.id }], "ada@example.com")
    // Asking again in the same question is refused in plain words.
    const again = await castBallot(
      alpha.id,
      {
        awardId: award.id,
        picks: [
          { questionId: patio!.id, listingId: dos.id },
          { questionId: brunchQuestion!.id, listingId: uno.id },
        ],
        email: "ADA@example.com",
        newsletter: false,
      },
      { ip: "2.2.2.2", checkEmail: realEmail },
      database,
      DURING
    )
    expect(again).toEqual({
      outcome: "refused",
      problem: "This email has already voted in Best patio. Take that pick off and send the rest.",
    })
    // The other question is fine.
    const brunchVote = await sendAndConfirm(alpha, award.id, [{ questionId: brunchQuestion!.id, listingId: uno.id }], "ada@example.com")
    expect(brunchVote).toMatchObject({ outcome: "counted", counted: ["Best brunch"] })
    expect(await votesFor(patio!.id)).toHaveLength(1)
  })

  it("lets the first confirmed of two waiting ballots stand", async () => {
    const patios = await category(alpha, "Patios")
    const uno = await place(alpha, "Cafe Uno", [patios.id])
    const dos = await place(alpha, "Cafe Dos", [patios.id])
    const award = await vote(alpha, [["Best patio", patios.id]])
    const question = award.questions[0]!
    const cast = (listingId: string) =>
      castBallot(
        alpha.id,
        { awardId: award.id, picks: [{ questionId: question.id, listingId }], email: "ada@example.com", newsletter: false },
        { ip: "1.1.1.1", checkEmail: realEmail },
        database,
        DURING
      )
    const first = await cast(uno.id)
    const second = await cast(dos.id)
    if (first.outcome !== "sent" || second.outcome !== "sent") throw new Error("not sent")
    expect(await confirmBallot(second.token, database, DURING)).toMatchObject({ counted: ["Best patio"] })
    expect(await confirmBallot(first.token, database, DURING)).toMatchObject({ counted: [], already: ["Best patio"] })
    expect((await votesFor(question.id)).map((row) => row.listingId)).toEqual([dos.id])
  })

  it("refuses throwaway addresses with sign-up's check", async () => {
    const patios = await category(alpha, "Patios")
    const uno = await place(alpha, "Cafe Uno", [patios.id])
    const award = await vote(alpha, [["Best patio", patios.id]])
    const sent = await castBallot(
      alpha.id,
      { awardId: award.id, picks: [{ questionId: award.questions[0]!.id, listingId: uno.id }], email: "x@mailinator.com", newsletter: false },
      {
        ip: "1.1.1.1",
        checkEmail: async () => {
          throw new Error("EMAIL_THROWAWAY")
        },
      },
      database,
      DURING
    )
    expect(sent).toEqual({ outcome: "refused", problem: "Throwaway email addresses can't vote. Use your own email address." })
  })

  it("takes no ballot before voting opens or after it closes", async () => {
    const patios = await category(alpha, "Patios")
    const uno = await place(alpha, "Cafe Uno", [patios.id])
    const award = await vote(alpha, [["Best patio", patios.id]])
    for (const at of [BEFORE, AFTER]) {
      const sent = await castBallot(
        alpha.id,
        { awardId: award.id, picks: [{ questionId: award.questions[0]!.id, listingId: uno.id }], email: "ada@example.com", newsletter: false },
        { ip: "1.1.1.1", checkEmail: realEmail },
        database,
        at
      )
      expect(sent).toEqual({ outcome: "refused", problem: "Voting is not open right now." })
    }
  })

  it("counts nothing from a link tapped after voting closed", async () => {
    const patios = await category(alpha, "Patios")
    const uno = await place(alpha, "Cafe Uno", [patios.id])
    const award = await vote(alpha, [["Best patio", patios.id]])
    const sent = await castBallot(
      alpha.id,
      { awardId: award.id, picks: [{ questionId: award.questions[0]!.id, listingId: uno.id }], email: "ada@example.com", newsletter: false },
      { ip: "1.1.1.1", checkEmail: realEmail },
      database,
      new Date("2026-12-31T21:00:00Z")
    )
    if (sent.outcome !== "sent") throw new Error(sent.problem)
    // 5pm in Toronto is 10pm in London; the link is tapped at 10:30pm.
    expect(await confirmBallot(sent.token, database, new Date("2026-12-31T22:30:00Z"))).toMatchObject({ outcome: "closed" })
    expect(await votesFor(award.questions[0]!.id)).toHaveLength(0)
  })

  it("adds a newsletter contact only for a ticked box, and only once the link is tapped", async () => {
    const patios = await category(alpha, "Patios")
    const uno = await place(alpha, "Cafe Uno", [patios.id])
    const award = await vote(alpha, [["Best patio", patios.id], ["Best patio two", patios.id]])
    const [first, second] = award.questions
    const contacts = () =>
      database.select({ email: customShellContacts.email }).from(customShellContacts).where(eq(customShellContacts.workspaceId, alpha.id))

    await sendAndConfirm(alpha, award.id, [{ questionId: first!.id, listingId: uno.id }], "left@example.com")
    expect(await contacts()).toEqual([])

    const sent = await castBallot(
      alpha.id,
      { awardId: award.id, picks: [{ questionId: second!.id, listingId: uno.id }], email: "ticked@example.com", newsletter: true },
      { ip: "1.1.1.1", checkEmail: realEmail },
      database,
      DURING
    )
    if (sent.outcome !== "sent") throw new Error(sent.problem)
    expect(await contacts()).toEqual([])
    await confirmBallot(sent.token, database, DURING)
    expect(await contacts()).toEqual([{ email: "ticked@example.com" }])
  })

  it("never counts a ballot on another site's vote", async () => {
    const patios = await category(alpha, "Patios")
    const uno = await place(alpha, "Cafe Uno", [patios.id])
    const award = await vote(alpha, [["Best patio", patios.id]])
    const sent = await castBallot(
      beta.id,
      { awardId: award.id, picks: [{ questionId: award.questions[0]!.id, listingId: uno.id }], email: "ada@example.com", newsletter: false },
      { ip: "1.1.1.1", checkEmail: realEmail },
      database,
      DURING
    )
    expect(sent).toEqual({ outcome: "refused", problem: "Voting is not open right now." })
    expect(await searchBallot(beta.id, { awardId: award.id, questionId: award.questions[0]!.id, query: "" }, database, DURING)).toEqual({
      places: [],
      more: false,
    })
  })
})

describe("what the public sees", () => {
  it("shows no results, and searches A to Z, while voting is open", async () => {
    const patios = await category(alpha, "Patios")
    const zed = await place(alpha, "Zed Bar", [patios.id])
    await place(alpha, "Alpha Cafe", [patios.id])
    const award = await vote(alpha, [["Best patio", patios.id]])
    const question = award.questions[0]!
    for (const email of ["a@example.com", "b@example.com"]) {
      await sendAndConfirm(alpha, award.id, [{ questionId: question.id, listingId: zed.id }], email)
    }

    const page = await readPublicAward(alpha, award.slug, {}, database, DURING)
    expect(page?.award.stage).toBe("open")
    expect(page?.results).toBeNull()
    expect(JSON.stringify(page)).not.toContain("votes")
    expect(page?.questions[0]?.first.map((row) => row.title)).toEqual(["Alpha Cafe", "Zed Bar"])
    const found = await searchBallot(alpha.id, { awardId: award.id, questionId: question.id, query: "" }, database, DURING)
    expect(found).toMatchObject({ more: false })
    expect(found.places.map((row) => row.title)).toEqual(["Alpha Cafe", "Zed Bar"])
    // The admin waits for closing too.
    expect((await findAwardForEdit(alpha.id, award.id, database, DURING))?.results).toBeNull()
  })

  it("opens each question with its first six places, A to Z, and pages on from there", async () => {
    const patios = await category(alpha, "Patios")
    const names = ["Hotel", "Bistro", "Golf Club", "Cafe", "Diner", "Inn", "Alehouse", "Fry Shop"]
    for (const name of names) await place(alpha, name, [patios.id])
    const award = await vote(alpha, [["Best patio", patios.id]])
    const question = award.questions[0]!
    const alphabet = [...names].sort()

    const page = await readPublicAward(alpha, award.slug, {}, database, DURING)
    expect(page?.questions[0]?.ballot).toBe(8)
    expect(page?.questions[0]?.first.map((row) => row.title)).toEqual(alphabet.slice(0, 6))

    const rest = await searchBallot(alpha.id, { awardId: award.id, questionId: question.id, query: "", offset: 6 }, database, DURING)
    expect(rest).toEqual({ places: expect.any(Array), more: false })
    expect(rest.places.map((row) => row.title)).toEqual(alphabet.slice(6))

    const searched = await searchBallot(alpha.id, { awardId: award.id, questionId: question.id, query: "in" }, database, DURING)
    expect(searched.places.map((row) => row.title)).toEqual(["Diner", "Inn"])

    // Nothing before voting opens, and nothing on the page either.
    const early = await readPublicAward(alpha, award.slug, {}, database, BEFORE)
    expect(early?.questions[0]?.first).toEqual([])
  })

  it("picks an owner's place from their link wherever it is on a ballot", async () => {
    const patios = await category(alpha, "Patios")
    const brunch = await category(alpha, "Brunch")
    const uno = await place(alpha, "Cafe Uno", [patios.id])
    const award = await vote(alpha, [
      ["Best patio", patios.id],
      ["Best brunch", brunch.id],
    ])
    const page = await readPublicAward(alpha, award.slug, { forListing: uno.slug }, database, DURING)
    expect(Object.keys(page?.picked ?? {})).toEqual([award.questions[0]!.id])
    expect(page?.picked[award.questions[0]!.id]?.title).toBe("Cafe Uno")
  })

  it("writes the winner and finalists at closing, and keeps them after the next vote closes", async () => {
    const patios = await category(alpha, "Patios")
    const uno = await place(alpha, "Cafe Uno", [patios.id])
    const dos = await place(alpha, "Cafe Dos", [patios.id])
    const tres = await place(alpha, "Cafe Tres", [patios.id])
    const cuatro = await place(alpha, "Cafe Cuatro", [patios.id])
    const award = await vote(alpha, [["Best patio", patios.id]])
    const question = award.questions[0]!
    const tally: [string, number][] = [
      [uno.id, 4],
      [dos.id, 3],
      [tres.id, 2],
      [cuatro.id, 1],
    ]
    let voter = 0
    for (const [listingId, votes] of tally) {
      for (let i = 0; i < votes; i += 1) {
        voter += 1
        await sendAndConfirm(alpha, award.id, [{ questionId: question.id, listingId }], `voter${voter}@example.com`)
      }
    }

    const page = await readPublicAward(alpha, award.slug, {}, database, AFTER)
    expect(page?.results?.[0]?.places.map((row) => [row.listing.title, row.place])).toEqual([
      ["Cafe Uno", "winner"],
      ["Cafe Dos", "finalist"],
      ["Cafe Tres", "finalist"],
    ])
    expect(JSON.stringify(page?.results)).not.toContain('"votes"')
    expect((await listingAwardBadges(alpha.id, uno.id, database)).map((badge) => badge.label)).toEqual(["Winner, Best patio 2026"])
    expect(await listingAwardBadges(alpha.id, cuatro.id, database)).toEqual([])
    // Counting twice writes nothing twice.
    expect(await settleAward(alpha.id, award.id, database, AFTER)).toBe(false)

    // A second vote a year on, won by somebody else.
    const next = await createAward(alpha.id, { title: "Best of 2027" }, database, AFTER)
    await updateAward(
      alpha.id,
      next.id,
      {
        opensDate: "2027-12-01",
        opensTime: "09:00",
        closesDate: "2027-12-31",
        closesTime: "17:00",
        questions: [{ title: "Best patio", categoryId: patios.id }],
        status: "published",
      },
      database,
      AFTER
    )
    const nextQuestion = (await findAwardForEdit(alpha.id, next.id, database, AFTER))!.questions[0]!
    await sendAndConfirm(alpha, next.id, [{ questionId: nextQuestion.id, listingId: dos.id }], "z@example.com", {
      at: new Date("2027-12-10T12:00:00Z"),
    })
    await settleAward(alpha.id, next.id, database, new Date("2028-01-02T12:00:00Z"))
    expect((await listingAwardBadges(alpha.id, uno.id, database)).map((badge) => badge.label)).toEqual(["Winner, Best patio 2026"])
    expect((await listingAwardBadges(alpha.id, dos.id, database)).map((badge) => badge.label)).toEqual([
      "Winner, Best patio 2027",
      "Finalist, Best patio 2026",
    ])
    // The admin sees the counts once it has closed.
    const counts = (await findAwardForEdit(alpha.id, award.id, database, AFTER))?.results?.[0]?.rows
    expect(counts?.map((row) => [row.title, row.votes, row.place])).toEqual([
      ["Cafe Uno", 4, "winner"],
      ["Cafe Dos", 3, "finalist"],
      ["Cafe Tres", 2, "finalist"],
      ["Cafe Cuatro", 1, null],
    ])
  })

  it("leaves out a listing that left the ballot before closing", async () => {
    const patios = await category(alpha, "Patios")
    const uno = await place(alpha, "Cafe Uno", [patios.id])
    const dos = await place(alpha, "Cafe Dos", [patios.id])
    const award = await vote(alpha, [["Best patio", patios.id]])
    const question = award.questions[0]!
    await sendAndConfirm(alpha, award.id, [{ questionId: question.id, listingId: uno.id }], "a@example.com")
    await sendAndConfirm(alpha, award.id, [{ questionId: question.id, listingId: uno.id }], "b@example.com")
    await sendAndConfirm(alpha, award.id, [{ questionId: question.id, listingId: dos.id }], "c@example.com")
    await updateListing(alpha.id, uno.id, { status: "draft" }, database)
    await settleAward(alpha.id, award.id, database, AFTER)
    expect(await listingAwardBadges(alpha.id, uno.id, database)).toEqual([])
    expect((await listingAwardBadges(alpha.id, dos.id, database)).map((badge) => badge.place)).toEqual(["winner"])
  })

  it("still counts a question as won when its winner is unpublished after closing", async () => {
    const patios = await category(alpha, "Patios")
    const uno = await place(alpha, "Cafe Uno", [patios.id])
    const dos = await place(alpha, "Cafe Dos", [patios.id])
    const award = await vote(alpha, [["Best patio", patios.id]])
    const question = award.questions[0]!
    await sendAndConfirm(alpha, award.id, [{ questionId: question.id, listingId: uno.id }], "a@example.com")
    await sendAndConfirm(alpha, award.id, [{ questionId: question.id, listingId: uno.id }], "b@example.com")
    await sendAndConfirm(alpha, award.id, [{ questionId: question.id, listingId: dos.id }], "c@example.com")
    await settleAward(alpha.id, award.id, database, AFTER)
    await updateListing(alpha.id, uno.id, { status: "draft" }, database)
    const page = await readPublicAward(alpha, award.slug, {}, database, AFTER)
    expect(page?.results?.[0]).toMatchObject({ decided: true })
    expect(page?.results?.[0]?.places.map((row) => [row.listing.title, row.place])).toEqual([["Cafe Dos", "finalist"]])
    // The badge stays with the place for good.
    expect((await listingAwardBadges(alpha.id, uno.id, database)).map((badge) => badge.place)).toEqual(["winner"])
  })

  it("lists a place's win before its finalist place in the same vote", async () => {
    const patios = await category(alpha, "Patios")
    const brunch = await category(alpha, "Brunch")
    const uno = await place(alpha, "Cafe Uno", [patios.id, brunch.id])
    const dos = await place(alpha, "Cafe Dos", [patios.id, brunch.id])
    const award = await vote(alpha, [
      ["Best patio", patios.id],
      ["Best brunch", brunch.id],
    ])
    const [patio, brunchQuestion] = award.questions
    await sendAndConfirm(alpha, award.id, [{ questionId: patio!.id, listingId: dos.id }], "a@example.com")
    await sendAndConfirm(alpha, award.id, [{ questionId: patio!.id, listingId: dos.id }], "b@example.com")
    await sendAndConfirm(alpha, award.id, [{ questionId: patio!.id, listingId: uno.id }], "c@example.com")
    await sendAndConfirm(alpha, award.id, [{ questionId: brunchQuestion!.id, listingId: uno.id }], "d@example.com")
    await settleAward(alpha.id, award.id, database, AFTER)
    expect((await listingAwardBadges(alpha.id, uno.id, database)).map((badge) => badge.label)).toEqual([
      "Winner, Best brunch 2026",
      "Finalist, Best patio 2026",
    ])
  })
})

describe("the admin's vote", () => {
  it("fixes the address, the opening and the questions once voting has started", async () => {
    const patios = await category(alpha, "Patios")
    const brunch = await category(alpha, "Brunch")
    const award = await vote(alpha, [["Best patio", patios.id]])
    const question = award.questions[0]!

    await expect(updateAward(alpha.id, award.id, { slug: "elsewhere" }, database, DURING)).rejects.toThrow(/address stays/)
    await expect(updateAward(alpha.id, award.id, { opensDate: "2026-12-02" }, database, DURING)).rejects.toThrow(/opened stays/)
    await expect(
      updateAward(alpha.id, award.id, { questions: [{ id: question.id, title: "Best patio", categoryId: brunch.id }] }, database, DURING)
    ).rejects.toThrow(/Voting has started/)
    // Renaming a question and moving the close are fine.
    await updateAward(
      alpha.id,
      award.id,
      { closesDate: "2027-01-05", questions: [{ id: question.id, title: "Best patio in town", categoryId: patios.id }] },
      database,
      DURING
    )
    const edit = await findAwardForEdit(alpha.id, award.id, database, DURING)
    expect(edit?.questions.map((row) => [row.id, row.title])).toEqual([[question.id, "Best patio in town"]])
  })

  it("needs a question with a category before publishing", async () => {
    const made = await createAward(alpha.id, { title: "Empty" }, database, BEFORE)
    await expect(updateAward(alpha.id, made.id, { status: "published" }, database, BEFORE)).rejects.toThrow(
      "Add at least one question with a category before publishing."
    )
  })

  it("ends voting early only when that exact closing time was confirmed", async () => {
    const patios = await category(alpha, "Patios")
    const award = await vote(alpha, [["Best patio", patios.id]])
    const past = { closesDate: "2026-12-10", closesTime: "01:00" }

    await expect(updateAward(alpha.id, award.id, past, database, DURING)).rejects.toThrow(/would end voting now/)
    await expect(
      updateAward(alpha.id, award.id, { ...past, endsVotingAt: "2026-12-09T01:00" }, database, DURING)
    ).rejects.toThrow(/would end voting now/)
    expect((await findAwardForEdit(alpha.id, award.id, database, DURING))?.stage).toBe("open")

    // A later closing time needs no word.
    await updateAward(alpha.id, award.id, { closesDate: "2027-01-05" }, database, DURING)

    await updateAward(alpha.id, award.id, { ...past, endsVotingAt: "2026-12-10T01:00" }, database, DURING)
    const ended = await findAwardForEdit(alpha.id, award.id, database, DURING)
    expect(ended?.stage).toBe("closed")
    expect(ended?.award.resultsAt).not.toBeNull()
    // Its words still save afterwards.
    await updateAward(alpha.id, award.id, { ...past, title: "Best of the year" }, database, DURING)
  })

  it("needs a category for every question before publishing, and names the ones without", async () => {
    const patios = await category(alpha, "Patios")
    const made = await createAward(alpha.id, { title: "Best of 2026" }, database, BEFORE)
    const questions = [
      { title: "Best patio", categoryId: patios.id },
      { title: "Best brunch", categoryId: null },
      { title: "Best pizza", categoryId: null },
    ]
    await updateAward(alpha.id, made.id, { ...WHEN, questions }, database, BEFORE)
    await expect(updateAward(alpha.id, made.id, { status: "published" }, database, BEFORE)).rejects.toThrow(
      "Pick a category for Best brunch and Best pizza before publishing."
    )
  })

  it("still saves an award published before that rule, and puts one taken down mid-vote back up", async () => {
    const patios = await category(alpha, "Patios")
    const cafe = await place(alpha, "Cafe Uno", [patios.id])
    const award = await vote(alpha, [["Best patio", patios.id]])
    // A question added after publishing, with no category yet.
    await updateAward(
      alpha.id,
      award.id,
      { questions: [...award.questions.map(({ id, title, categoryId }) => ({ id, title, categoryId })), { title: "Best brunch", categoryId: null }] },
      database,
      BEFORE
    )
    const old = await findAwardForEdit(alpha.id, award.id, database, DURING)
    expect(old?.questions.map((question) => question.categoryId)).toEqual([patios.id, null])
    await updateAward(alpha.id, award.id, { title: "Best of the year" }, database, DURING)

    await sendAndConfirm(alpha, award.id, [{ questionId: award.questions[0]!.id, listingId: cafe.id }], "ada@example.com")
    await updateAward(alpha.id, award.id, { status: "draft" }, database, DURING)
    const back = await updateAward(alpha.id, award.id, { status: "published" }, database, DURING)
    expect(back.status).toBe("published")
  })

  it("keeps another site's vote out of reach", async () => {
    const patios = await category(alpha, "Patios")
    const award = await vote(alpha, [["Best patio", patios.id]])
    expect(await findAwardForEdit(beta.id, award.id, database, DURING)).toBeNull()
    await expect(updateAward(beta.id, award.id, { title: "Mine" }, database, DURING)).rejects.toThrow("That award no longer exists.")
    expect(await readPublicAward(beta, award.slug, {}, database, DURING)).toBeNull()
  })

  it("gives an owner a Vote for us link only for a ballot their listing is on", async () => {
    const patios = await category(alpha, "Patios")
    const pizza = await category(alpha, "Pizza")
    const uno = await place(alpha, "Cafe Uno", [patios.id])
    const slice = await place(alpha, "Slice", [pizza.id])
    await vote(alpha, [["Best patio", patios.id]])
    const owned = await awardsForOwnedListings(
      [uno, slice].map((listing) => ({
        listingId: listing.id,
        siteId: alpha.id,
        siteUrl: alpha.url,
        slug: listing.slug,
        status: "published",
      })),
      database,
      DURING
    )
    expect(owned.get(uno.id)?.open.map((row) => [row.voteUrl, row.questions])).toEqual([
      ["https://alpha.example.com/awards/best-of-2026?for=cafe-uno", ["Best patio"]],
    ])
    expect(owned.get(slice.id)?.open).toEqual([])
  })
})

it("keeps votes in their own site's rows", async () => {
  const patios = await category(alpha, "Patios")
  const uno = await place(alpha, "Cafe Uno", [patios.id])
  const award = await vote(alpha, [["Best patio", patios.id]])
  await sendAndConfirm(alpha, award.id, [{ questionId: award.questions[0]!.id, listingId: uno.id }], "a@example.com")
  const rows = await database
    .select()
    .from(directoryAwardVotes)
    .where(and(eq(directoryAwardVotes.workspaceId, beta.id)))
  expect(rows).toEqual([])
})

describe("the owners' emails", () => {
  async function own(site: { id: string }, listingId: string, email: string) {
    const user = await insertUser(database, { email })
    await database.insert(directoryClaims).values({
      id: crypto.randomUUID(),
      workspaceId: site.id,
      listingId,
      userId: user.id,
      contactEmail: email,
      claimantName: "Owner",
      status: "approved",
      createdAt: BEFORE,
      updatedAt: BEFORE,
    })
  }

  it("tells each owner on a ballot once when voting opens, and winners and finalists once when it closes", async () => {
    const patios = await category(alpha, "Patios")
    const brunch = await category(alpha, "Brunch")
    const uno = await place(alpha, "Cafe Uno", [patios.id, brunch.id])
    const dos = await place(alpha, "Cafe Dos", [patios.id])
    await place(alpha, "Cafe Tres", [patios.id])
    await own(alpha, uno.id, "uno@example.com")
    await own(alpha, dos.id, "dos@example.com")
    const award = await vote(alpha, [
      ["Best patio", patios.id],
      ["Best brunch", brunch.id],
    ])
    const sent: { to: string; subject: string; lines: string[] }[] = []
    const send = async (message: { to: string; subject: string; lines: string[] }) => {
      sent.push(message)
      return { delivered: true }
    }

    expect(await runAwardsPass(database, BEFORE, send)).toEqual({ opening: 0, results: 0 })
    expect(await runAwardsPass(database, DURING, send)).toEqual({ opening: 2, results: 0 })
    const unoMail = sent.find((message) => message.to === "uno@example.com")
    expect(unoMail?.subject).toBe("Voting is open in Best of 2026")
    expect(unoMail?.lines[0]).toMatch(/ at \d+:\d\d [AP]M Eastern Time\.$/)
    expect(unoMail?.lines.join(" ")).toContain("Cafe Uno is on the ballot for Best patio, Best brunch.")
    expect(unoMail?.lines.join(" ")).toContain("/awards/best-of-2026?for=cafe-uno")
    // A second pass sends nothing again.
    expect(await runAwardsPass(database, DURING, send)).toEqual({ opening: 0, results: 0 })

    const question = award.questions[0]!
    await sendAndConfirm(alpha, award.id, [{ questionId: question.id, listingId: uno.id }], "a@example.com")
    sent.length = 0
    expect(await runAwardsPass(database, AFTER, send)).toEqual({ opening: 0, results: 1 })
    expect(sent.map((message) => [message.to, message.subject])).toEqual([["uno@example.com", "You won in Best of 2026"]])
    expect(sent[0]!.lines).toContain("Cafe Uno: Winner, Best patio 2026.")
    expect(await runAwardsPass(database, AFTER, send)).toEqual({ opening: 0, results: 0 })
  })
})

it("publishes many at once, keeps back one that is not ready, and says who is emailed first (task polish/40, Part 100)", async () => {
  const patios = await category(alpha, "Patios")
  const uno = await place(alpha, "Cafe Uno", [patios.id])
  const user = await insertUser(database, { email: "uno@example.com" })
  await database.insert(directoryClaims).values({
    id: crypto.randomUUID(),
    workspaceId: alpha.id,
    listingId: uno.id,
    userId: user.id,
    contactEmail: "uno@example.com",
    claimantName: "Owner",
    status: "approved",
    createdAt: BEFORE,
    updatedAt: BEFORE,
  })
  const up = await vote(alpha, [["Best patio", patios.id]])
  const ready = await createAward(alpha.id, { title: "Ready" }, database, BEFORE)
  await updateAward(alpha.id, ready.id, { ...WHEN, questions: [{ title: "Best patio", categoryId: patios.id }] }, database, BEFORE)
  const empty = await createAward(alpha.id, { title: "Empty" }, database, BEFORE)
  const half = await createAward(alpha.id, { title: "Half" }, database, BEFORE)
  await updateAward(
    alpha.id,
    half.id,
    { questions: [{ title: "Best patio", categoryId: patios.id }, { title: "Best brunch", categoryId: null }] },
    database,
    BEFORE
  )
  const ids = [up.id, ready.id, empty.id, half.id, "gone"]

  expect(await awardOpeningEmails(alpha.id, [ready.id], database, BEFORE)).toBe(1)
  // One already up, one with nobody on its ballot, one whose voting is over, and another site's.
  expect(await awardOpeningEmails(alpha.id, [up.id, empty.id], database, BEFORE)).toBe(0)
  expect(await awardOpeningEmails(alpha.id, [ready.id], database, AFTER)).toBe(0)
  expect(await awardOpeningEmails(beta.id, [ready.id], database, BEFORE)).toBe(0)

  // Another site's admin changes nothing here.
  expect((await setAwardsStatus(beta.id, ids, "draft", database, BEFORE)).done).toEqual([])
  expect(await setAwardsStatus(alpha.id, ids, "published", database, BEFORE)).toEqual({
    done: [ready.id],
    same: [up.id],
    kept: expect.arrayContaining([
      { id: empty.id, reason: "it has no question with a category" },
      { id: half.id, reason: "a question of it has no category" },
      { id: "gone", reason: "it no longer exists" },
    ]),
  })
  expect((await setAwardsStatus(alpha.id, [up.id, ready.id], "draft", database, BEFORE)).done.sort()).toEqual([up.id, ready.id].sort())
})

it("keeps a new question's id the form named, so a second save changes nothing", async () => {
  const patios = await category(alpha, "Patios")
  const made = await createAward(alpha.id, { title: "Best of 2026" }, database, BEFORE)
  const id = crypto.randomUUID()
  for (const title of ["Best patio", "Best patio in town"]) {
    await updateAward(alpha.id, made.id, { questions: [{ id, title, categoryId: patios.id }] }, database, BEFORE)
  }
  const rows = await database.select().from(directoryAwardQuestions).where(eq(directoryAwardQuestions.awardId, made.id))
  expect(rows.map((row) => [row.id, row.title])).toEqual([[id, "Best patio in town"]])
  // Another vote cannot take that id over.
  const other = await createAward(alpha.id, { title: "Other" }, database, BEFORE)
  await updateAward(alpha.id, other.id, { questions: [{ id, title: "Taken", categoryId: patios.id }] }, database, BEFORE)
  const theirs = await database.select().from(directoryAwardQuestions).where(eq(directoryAwardQuestions.awardId, other.id))
  expect(theirs).toHaveLength(1)
  expect(theirs[0]!.id).not.toBe(id)
})

describe("the awards a member voted in", () => {
  it("names their picks at once, the winner only once it is counted, and never a number", async () => {
    const pizza = await category(alpha, "Pizza")
    const [slice, crust] = [await place(alpha, "Slice", [pizza.id]), await place(alpha, "Crust", [pizza.id])]
    const award = await vote(alpha, [["Best pizza", pizza.id]])
    const questionId = award.questions[0]!.id
    await sendAndConfirm(alpha, award.id, [{ questionId, listingId: crust.id }], "maya@example.com")
    for (const email of ["a@example.com", "b@example.com"]) {
      await sendAndConfirm(alpha, award.id, [{ questionId, listingId: slice.id }], email)
    }

    expect(await myAwardVotes(alpha.id, "maya@example.com", database, DURING)).toMatchObject([
      { title: "Best of 2026", stage: "open", picks: [{ question: "Best pizza", pick: "Crust", winners: null }] },
    ])
    expect((await myAwardVotes(alpha.id, "maya@example.com", database, AFTER))[0]!.picks[0]!.winners).toBeNull()
    await settleAward(alpha.id, award.id, database, AFTER)
    const [settled] = await myAwardVotes(alpha.id, "maya@example.com", database, AFTER)
    expect(settled!.picks).toEqual([{ question: "Best pizza", pick: "Crust", winners: ["Slice"] }])

    expect(await myAwardVotes(beta.id, "maya@example.com", database, AFTER)).toEqual([])
    expect(await myAwardVotes(alpha.id, "nobody@example.com", database, AFTER)).toEqual([])
  })
})
