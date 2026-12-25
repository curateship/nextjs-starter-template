import { eq } from "drizzle-orm"
import { describe, expect, it, vi } from "vitest"

vi.mock("@/server/media/storage", () => ({
  R2StorageNotConfiguredError: class extends Error {},
  uploadToR2: vi.fn(async () => {}),
  getFromR2: vi.fn(async () => ({ Body: undefined })),
  deleteFromR2: vi.fn(async () => {}),
}))

import { whyPassed } from "@/server/dating/insights"
import { dateMatches, dateProfiles } from "@/server/tinder/schema"
import { saveCard, type CardRecord } from "@/server/tinder/store"

import { decideSwipe, scoreCard } from "./ai"
import type { AiAsk } from "./ai-call"
import { loadDashboard, loadProfileDetail, scoreBands } from "./dashboard"
import { DAY, datingTest, T0 } from "./fixtures/dating-test"
import { markWrongCall } from "./lead-marks"

/** Task "features/14", Part 5: somebody already swiped here is swiped the same way again, with no AI call. */
describe("knows who was swiped here before", () => {
  const t = datingTest()
  const FACE = "ffffffffffffffff"
  const OTHER_FACE = "0000000000000000"
  const DEC_3 = new Date(T0.getTime() - 29 * DAY)
  let asked: string[] = []
  const ask: AiAsk = async (question) => {
    asked.push(question.text)
    return { refused: false, value: question.schema.parse({ score: 20, read: ["Read as new."], flags: [], dealbreakers: [] }), inputTokens: 10, outputTokens: 10 }
  }

  const front = (over: Partial<CardRecord> = {}): CardRecord => ({
    name: "Maya",
    age: 27,
    distance: "",
    verified: false,
    bio: "Climbing.",
    job: "",
    school: "",
    livesIn: "",
    sections: [],
    handles: {},
    texts: [],
    photoIds: ["a", "b"],
    firstPhotoSha: "sha",
    faceHash: FACE,
    ...over,
  })
  /** Swiped on 3 December, by the AI at 40 unless the test says otherwise. */
  const earlier = (over: Partial<typeof dateProfiles.$inferInsert> = {}) =>
    t.card({ name: "Maya", age: 27, faceHash: FACE, swipe: "pass", swipedBy: "ai", swipedAt: DEC_3, readAt: DEC_3, aiReadAt: DEC_3, aiScore: 40, aiRead: ["Likes climbing."], ...over })
  /** The card in front, read off the phone and then by the AI's part of the pass. */
  const comesRound = async (over: Partial<CardRecord> = {}) => {
    asked = []
    const id = await saveCard({ userId: t.userId, workspaceId: t.workspaceId, phoneId: t.phoneId, accountId: t.account.id }, front(over), t.db, t.clock)
    await scoreCard(id, t.db, t.clock, { ask })
    return t.cardRow(id)
  }
  const swiped = (id: string, swipe: "like" | "pass", by: "member" | "ai" = "ai") => t.db.update(dateProfiles).set({ swipe, swipedBy: by, swipedAt: t.clock }).where(eq(dateProfiles.id, id))
  const decided = (card: Awaited<ReturnType<typeof comesRound>>, likeAbove = 70) => decideSwipe(card, { likeAbove })

  it("passes them again with no AI call, whoever passed them, and says when", async () => {
    await t.settings()
    const first = await earlier({ swipedBy: "member", aiScore: 88 })
    const card = await comesRound()
    expect(asked).toHaveLength(0)
    expect(card).toMatchObject({ swipedBeforeId: first, swipedBefore: "passed", swipedBeforeAt: DEC_3, aiScore: 88, aiRead: ["Likes climbing."], aiFlags: ["passed_here"], aiModel: null })
    expect(decided(card)).toBe("pass")
    expect((await loadProfileDetail(t.account, card.id, t.db, t.clock)).before).toEqual({ outcome: "passed", at: DEC_3 })
  })

  it("likes them again with the score they had, over any line, and also when no AI had read them", async () => {
    await t.settings()
    await earlier({ swipe: "like", aiScore: 72 })
    const card = await comesRound()
    expect(asked).toHaveLength(0)
    expect(card).toMatchObject({ swipedBefore: "liked", aiScore: 72, aiFlags: ["liked_here"] })
    expect(decided(card, 90)).toBe("like")
    await earlier({ name: "Noor", swipe: "super", swipedBy: "member", aiScore: null, aiRead: [], aiReadAt: null })
    const noor = await comesRound({ name: "Noor" })
    expect(noor.aiScore).toBeNull()
    expect(decided(noor)).toBe("like")
    expect(asked).toHaveLength(0)
  })

  it("tells the same person by the card itself, or by name, face and an age that is the same or one more", async () => {
    await t.settings()
    await earlier()
    const before = async (over: Partial<CardRecord>) => (await comesRound(over)).swipedBefore
    expect(await before({ age: 28 })).toBe("passed")
    // 1 bit of 64 is the same picture; 64 is somebody else.
    expect(await before({ firstPhotoSha: "x1", faceHash: "fffffffffffffffe" })).toBe("passed")
    expect(await before({ firstPhotoSha: "x2", faceHash: OTHER_FACE })).toBeNull()
    expect(await before({ firstPhotoSha: "x3", age: 29 })).toBeNull()
    expect(await before({ firstPhotoSha: "x4", age: 26 })).toBeNull()
    expect(await before({ firstPhotoSha: "x5", name: "Mia" })).toBeNull()
    // The card itself, once its picture's look could not be made.
    const id = (await comesRound({ firstPhotoSha: "x6", faceHash: "" })).id
    await swiped(id, "like")
    expect(await before({ firstPhotoSha: "x6", faceHash: "" })).toBe("liked")
  })

  it("follows the newest swipe, and names the first one it repeats", async () => {
    await t.settings()
    const first = await earlier()
    const second = await comesRound()
    await swiped(second.id, "pass")
    t.clock = new Date(t.clock.getTime() + DAY)
    const third = await comesRound()
    expect(third).toMatchObject({ swipedBeforeId: first, swipedBeforeAt: DEC_3, aiScore: 40 })
    // The member likes them this time.
    await swiped(third.id, "like", "member")
    t.clock = new Date(t.clock.getTime() + DAY)
    expect(await comesRound()).toMatchObject({ swipedBeforeId: third.id, swipedBefore: "liked", aiFlags: ["liked_here"] })
  })

  it("leaves somebody matched here before to the member, and never takes the chat's own card for the one in front", async () => {
    await t.settings()
    const first = await earlier({ swipe: "like" })
    const match = await t.chat([["out", "Hey"]], { theirName: "Maya", profileId: first, matchedAt: DEC_3, unmatchedAt: T0, unmatchedBy: "them" })
    const card = await comesRound()
    expect(card).toMatchObject({ swipedBefore: "chatted", swipedBeforeAt: DEC_3, swipedBeforeId: first })
    const lead = (await loadDashboard(t.account, t.db, t.clock)).leads.find((each) => each.id === card.id)
    expect(lead?.waiting).toBe("decide")
    // One read from the chat itself, never swiped.
    await t.db.update(dateProfiles).set({ source: "chat", swipe: "none", swipedAt: null, swipedBy: null, fingerprint: card.fingerprint }).where(eq(dateProfiles.id, first))
    await swiped(card.id, "pass", "member")
    await t.db.delete(dateProfiles).where(eq(dateProfiles.id, card.id))
    const again = await comesRound()
    expect(again.id).not.toBe(first)
    expect(again).toMatchObject({ swipedBefore: "chatted", source: "card" })
    expect((await t.matchRow(match)).profileId).toBe(first)
  })

  it("runs the free rules first, and no like gets past them", async () => {
    await t.settings({ knownPeople: [{ name: "Maya", age: 27 }] })
    await earlier({ swipe: "like", aiScore: 90 })
    const known = await comesRound()
    expect(known.aiFlags).toEqual(["known_person"])
    expect(decided(known)).toBe("pass")
    await t.settings()
    const friends = await comesRound({ firstPhotoSha: "y", mutualFriends: 3 })
    expect(friends.aiFlags).toEqual(["mutual_friends"])
    expect(decided(friends)).toBe("pass")
    expect(asked).toHaveLength(0)
  })

  it("does not count a pass only a free rule made, once that rule passes them no more", async () => {
    await t.settings({ ageMin: 30, ageMax: 40 })
    const card = await comesRound()
    expect(card).toMatchObject({ aiScore: 0, aiFlags: ["outside_age_range"] })
    await swiped(card.id, "pass")
    t.clock = new Date(t.clock.getTime() + DAY)
    await t.settings({ ageMin: 20, ageMax: 40 })
    const read = await comesRound()
    expect(read).toMatchObject({ swipedBefore: null, aiScore: 20, aiRead: ["Read as new."] })
    // Three mutual friends still pass them, so that one stands, for free.
    await earlier({ name: "Noor", aiFlags: ["mutual_friends"] })
    expect(await comesRound({ name: "Noor", mutualFriends: 4 })).toMatchObject({ swipedBefore: "passed", aiFlags: ["mutual_friends", "passed_here"] })
    expect(asked).toHaveLength(0)
    expect((await comesRound({ name: "Noor", firstPhotoSha: "z", mutualFriends: 1 })).swipedBefore).toBeNull()
    expect(asked).toHaveLength(1)
  })

  it("stops repeating at Wrong call, learns from the first swipe only, and takes it back", async () => {
    await t.settings()
    const first = await earlier()
    const repeat = await comesRound()
    await swiped(repeat.id, "pass")
    expect((await loadProfileDetail(t.account, repeat.id, t.db, t.clock)).canBeWrongCall).toBe(true)
    await markWrongCall(t.account, repeat.id, true, t.db, t.clock)
    expect((await t.cardRow(first)).wrongCallAt).not.toBeNull()
    t.clock = new Date(t.clock.getTime() + DAY)
    const read = await comesRound()
    expect(read).toMatchObject({ swipedBefore: null, aiScore: 20 })
    expect(asked[0].match(/Likes climbing\./g)).toHaveLength(1)
    await t.db.delete(dateProfiles).where(eq(dateProfiles.id, read.id))
    await markWrongCall(t.account, repeat.id, false, t.db, t.clock)
    expect((await t.cardRow(first)).wrongCallAt).toBeNull()
    expect((await comesRound()).swipedBefore).toBe("passed")
  })

  it("ends the repeating of the member's own pass too, with nothing for the AI to learn", async () => {
    await t.settings()
    const first = await earlier({ swipedBy: "member" })
    const repeat = await comesRound()
    await swiped(repeat.id, "pass")
    await markWrongCall(t.account, repeat.id, true, t.db, t.clock)
    expect((await t.cardRow(first)).wrongCallAt).toBeNull()
    expect((await comesRound()).swipedBefore).toBeNull()
    expect(asked[0]).not.toContain("Likes climbing.")
  })

  it("reads them again when the member asks for it", async () => {
    await t.settings()
    await earlier()
    const card = await comesRound()
    await scoreCard(card.id, t.db, t.clock, { ask }, true)
    expect(await t.cardRow(card.id)).toMatchObject({ aiScore: 20, aiFlags: [], swipedBefore: "passed" })
  })

  it("leaves a repeat out of the score bands, the pass reasons and Second Look", async () => {
    await t.settings()
    await earlier({ swipedAt: new Date(T0.getTime() - 1000), aiScore: 66 })
    await earlier({ name: "Noor", swipe: "like", aiScore: 84 })
    await swiped((await comesRound()).id, "pass")
    await swiped((await comesRound({ name: "Noor" })).id, "like")
    expect(await whyPassed([t.account.id], "", t.db, t.clock)).toEqual({ total: 1, reasons: [{ words: "A low score", count: 1 }] })
    expect(await scoreBands([t.account.id], t.db)).toMatchObject([{ from: 80, likes: 1 }])
  })

  it("leaves samples and the member's other site out of it", async () => {
    await t.settings()
    await earlier({ sample: true })
    expect((await comesRound()).swipedBefore).toBeNull()
    expect(await t.db.select().from(dateMatches)).toHaveLength(0)
  })
})
