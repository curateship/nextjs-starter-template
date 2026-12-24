import { describe, expect, it, vi } from "vitest"

vi.mock("@/server/media/storage", () => ({
  R2StorageNotConfiguredError: class extends Error {},
  uploadToR2: vi.fn(async () => {}),
  getFromR2: vi.fn(async () => ({ Body: undefined })),
  deleteFromR2: vi.fn(async () => {}),
}))

import { capPace, dealbreakerLines, effectWords, groupSuggestions, likeLineHint, suggestionWords, typedDealbreaker } from "@/lib/dating/insights"
import { dateOwnProfiles } from "@/server/tinder/schema"

import { DAY, datingTest, HOUR, T0 } from "./fixtures/dating-test"
import { hourNumbers, whereChatsEnd, whyPassed } from "./insights"
import { ownProfileView } from "./own-profile"

/** Task "features/10", Parts 27 to 31 and 34. */
describe("what Overview works out", () => {
  const t = datingTest()

  it("part 27, puts each ended chat under one reason, and the reasons add up", async () => {
    const long = 40
    await t.chat([["out", "Hi", long]], { lastMessageAt: new Date(T0.getTime() - long * DAY) })
    await t.chat([["out", "Hi", long + 4], ["out", "Still there?", long]], { nudgedAt: new Date(T0.getTime() - long * DAY), lastMessageAt: new Date(T0.getTime() - long * DAY) })
    const asked = await t.chat([["out", "Hi", long], ["in", "Hey", long]], { lastMessageAt: new Date(T0.getTime() - long * DAY), dateProposedAt: T0 })
    await t.message(asked, "out", "Drink?", 3, { proposesDate: true, sentAt: new Date(T0.getTime() - long * DAY + HOUR) })
    await t.chat([["in", "Hey"]], { unmatchedAt: T0, unmatchedBy: "them" })
    await t.chat([["in", "Not for me"]], { endedAt: T0 })
    await t.chat([["in", "Hey"]], { dateAcceptedAt: T0, dateOutcome: "no_spark" })
    // None of these ended: it waits on the member, it is still going, it moved to text, and a sample.
    await t.chat([["out", "Hi", long], ["in", "Hello!", long]], { lastMessageAt: new Date(T0.getTime() - long * DAY) })
    await t.chat([["out", "Hi"]])
    await t.chat([["out", "My number", long]], { movedToTextAt: T0, lastMessageAt: new Date(T0.getTime() - long * DAY) })
    await t.chat([["in", "Bye"]], { endedAt: T0, sample: true })
    const ends = await whereChatsEnd([t.account.id], t.db, T0)
    expect(Object.fromEntries(ends.ends.map((row) => [row.end, row.count]))).toEqual({ opener: 1, follow_up: 1, date: 1, them: 1, no: 1, no_spark: 1 })
    expect(ends.total).toBe(6)
    expect(ends.suggestions).toEqual([{ from: 1, to: 3, asked: 1, yes: 0 }])
  })

  it("part 27, gives a yes to the last suggestion before it, by how far into the chat it came", async () => {
    const id = await t.chat([], { dateProposedAt: T0, dateAcceptedAt: new Date(T0.getTime() + 20 * HOUR) })
    let position = 0
    const say = (direction: "in" | "out", proposesDate = false) => t.message(id, direction, `m${position}`, (position += 1), { proposesDate, sentAt: new Date(T0.getTime() + position * 60_000) })
    for (let index = 0; index < 2; index += 1) await (say("out"), say("in"))
    await say("out", true)
    for (let index = 0; index < 3; index += 1) {
      await say("in")
      await say("out")
    }
    await say("out", true)
    await say("in")
    expect((await whereChatsEnd([t.account.id], t.db, T0)).suggestions).toEqual([
      { from: 1, to: 3, asked: 1, yes: 0 },
      { from: 4, to: 5, asked: 1, yes: 1 },
    ])
    expect(groupSuggestions([{ each: 0, yes: false }, { each: 9, yes: true }])).toEqual([{ from: 1, to: 3, asked: 1, yes: 0 }, { from: 8, to: null, asked: 1, yes: 1 }])
    expect(suggestionWords({ from: 4, to: 5, asked: 8, yes: 3 })).toBe("At 4 to 5 messages each: 3 of 8 said yes.")
  })

  it("part 28, adds this month's passes up by reason, one dealbreaker worded two ways once", async () => {
    const pass = { swipe: "pass" as const, swipedBy: "ai" as const, swipedAt: T0 }
    await t.card({ ...pass, aiFlags: ["dealbreaker"], aiDealbreakers: ["Smokers"] })
    await t.card({ ...pass, aiFlags: ["dealbreaker"], aiDealbreakers: ["smoking", "Wants kids"] })
    await t.card({ ...pass, aiFlags: ["outside_age_range"], aiScore: 0 })
    // Read before ages were a rule: its low score decided it.
    await t.card({ ...pass, aiFlags: ["outside_age_range"], aiScore: 40 })
    await t.card({ ...pass, aiFlags: ["known_person"], aiScore: 0 })
    await t.card({ ...pass, aiFlags: ["mutual_friends"] })
    await t.card({ ...pass, aiFlags: ["passed_elsewhere"] })
    await t.card({ ...pass, aiScore: 30 })
    await t.card({ ...pass, swipedBy: "member" })
    await t.card({ ...pass, swipedAt: new Date("2098-12-31T12:00:00Z") })
    await t.card({ ...pass, sample: true })
    await t.card({ swipe: "like", swipedAt: T0 })
    const { total, reasons } = await whyPassed([t.account.id], "Smokers\nWants kids", t.db, T0)
    expect(total).toBe(9)
    expect(Object.fromEntries(reasons.map((reason) => [reason.words, reason.count]))).toEqual({
      Smokers: 2, "A low score": 2, "Outside your ages": 1, "People I know": 1, "Mutual friends": 1, "Passed on another app": 1, "Passed by you": 1,
    })
    expect(typedDealbreaker("Has a cat", dealbreakerLines("Smokers, wants kids"))).toBe("Has a cat")
  })

  it("part 29, counts likes and matches by the hour on the phone's clock", async () => {
    const like = async (hour: number, count: number, matched: number) => {
      for (let index = 0; index < count; index += 1) {
        const profileId = await t.card({ swipe: "like", swipedAt: new Date(Date.UTC(2099, 0, 1, hour, index % 60)) })
        if (index < matched) await t.chat([], { profileId })
      }
    }
    await like(12, 20, 2)
    await like(20, 25, 5)
    expect(await hourNumbers([{ accountId: t.account.id, timeZone: "UTC" }], t.db)).toEqual([{ hour: 12, likes: 20, matches: 2 }, { hour: 20, likes: 25, matches: 5 }])
    expect((await hourNumbers([{ accountId: t.account.id, timeZone: "America/Toronto" }], t.db)).map((row) => row.hour)).toEqual([7, 15])
    expect((await hourNumbers([{ accountId: t.account.id, timeZone: "Not/AZone" }], t.db)).map((row) => row.hour)).toEqual([12, 20])
  })

  it("part 30, suggests a like line for a weak band and never from a thin one", () => {
    const band = (from: number, likes: number, matches: number) => ({ from, to: from + 9, likes, matches })
    expect(likeLineHint("tinder", 70, [band(80, 40, 8), band(70, 40, 1)])).toEqual({ app: "tinder", words: "70 to 79: 1 match from 40 likes. Raise the like line to 80?" })
    expect(likeLineHint("tinder", 70, [band(80, 40, 8), band(70, 40, 1)], "Tinder")?.words).toMatch(/^Tinder, 70 to 79/)
    expect(likeLineHint("tinder", 70, [band(80, 40, 8), band(70, 19, 0)])).toBeNull()
    expect(likeLineHint("tinder", 70, [band(80, 19, 8), band(70, 40, 1)])).toBeNull()
    expect(likeLineHint("tinder", 70, [band(80, 40, 8), band(70, 40, 6)])).toBeNull()
    expect(likeLineHint("tinder", 80, [band(80, 40, 8), band(70, 40, 1)])).toBeNull()
  })

  it("part 31, says when the cap is reached, from the 5th", () => {
    expect(capPace(10, 20, new Date("2099-01-10T12:00:00Z"))).toBe("At this pace the cap is reached on 20 Jan.")
    expect(capPace(5, 20, new Date("2099-01-11T12:00:00Z"))).toBe("At this pace the month ends at $14 of $20.")
    expect(capPace(10, 20, new Date("2099-01-04T12:00:00Z"))).toBe("")
    expect(capPace(20, 20, new Date("2099-01-10T12:00:00Z"))).toBe("")
    expect(capPace(0, 20, new Date("2099-01-10T12:00:00Z"))).toBe("")
  })

  it("part 34, counts two weeks each side of an applied change", async () => {
    const applied = new Date(T0.getTime() - 10 * DAY)
    const like = async (at: Date, count: number, matched: number) => {
      for (let index = 0; index < count; index += 1) await t.card({ swipe: "like", swipedAt: at })
      for (let index = 0; index < matched; index += 1) await t.chat([], { matchedAt: at })
    }
    await like(new Date(applied.getTime() - DAY), 50, 2)
    await like(new Date(applied.getTime() - 15 * DAY), 9, 3)
    await like(new Date(applied.getTime() + DAY), 40, 3)
    await t.db.insert(dateOwnProfiles).values({ userId: t.userId, workspaceId: t.workspaceId, accountId: t.account.id, phoneId: t.phoneId, name: "Tyler", readAt: T0, appliedAt: { bio: applied.toISOString() } })
    const [own] = await t.db.select().from(dateOwnProfiles)
    const { effects } = await ownProfileView(own, t.db, T0)
    // `chat` makes a liked card of its own for each match, with no time it was swiped.
    expect(effects.bio).toEqual({ before: { likes: 50, matches: 2 }, after: { likes: 40, matches: 3 } })
    expect(effectWords({ before: { likes: 50, matches: 2 }, after: { likes: 43, matches: 3 } })).toBe("Before: 4 matches per 100 likes (2 of 50). After: 7 per 100 (3 of 43).")
    expect(effectWords({ before: { likes: 50, matches: 2 }, after: { likes: 3, matches: 1 } })).toBe("Before: 4 matches per 100 likes (2 of 50). After: 3 likes, not enough yet.")
  })
})
