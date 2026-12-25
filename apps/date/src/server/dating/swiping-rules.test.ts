import { eq } from "drizzle-orm"
import { describe, expect, it, vi } from "vitest"

// R2, in memory: a like looks at the photos that were read, to be sure of the card.
const r2 = vi.hoisted(() => new Map<string, Uint8Array>())
// Swiping starts on the hour here, with no breaks. When it does is `swiping-times.test.ts`'s to test.
vi.mock("@/server/dating/draw", () => import("@/server/dating/fixtures/no-draw"))
vi.mock("@/server/media/storage", () => ({
  R2StorageNotConfiguredError: class extends Error {},
  uploadToR2: vi.fn(async (key: string, data: Uint8Array) => {
    r2.set(key, data)
  }),
  getFromR2: vi.fn(async (key: string) => ({ Body: r2.has(key) ? { transformToByteArray: async () => r2.get(key) as Uint8Array } : undefined })),
  deleteFromR2: vi.fn(async (key: string) => {
    r2.delete(key)
  }),
}))

import { hourWords } from "@/lib/dating/phone-clock"
import { swipeWindows, swipeWindowWords } from "@/lib/dating/settings"
import { datePhones } from "@/server/phone/schema"
import { fakeCard, FakeTinder } from "@/server/tinder/fixtures/fake-tinder"
import { hourCounts, likesToday } from "@/server/tinder/limits"
import { dateProfiles } from "@/server/tinder/schema"

import { setAppPaused, setEverythingPaused } from "./accounts"
import { decideSwipe, overruledCards, scoreCard } from "./ai"
import { loadDashboard, loadProfileDetail } from "./dashboard"
import { DAY, datingTest, goodCard, HOUR, MINUTE, T0 } from "./fixtures/dating-test"
import { markWrongCall } from "./lead-marks"
import { dateAccounts, dateMembers } from "./schema"
import { forgetOldStops, stopsThisWeek } from "./stops"
import { startLoop, stopLoopByHand } from "./worker"

/** Task "features/10", Parts 14 and 17 to 23, and 33: what starts and ends swiping, what is passed by rule, and what the member can say was wrong. */
describe("swiping's rules", () => {
  const t = datingTest()
  const deps = () => ({ ask: t.ask })
  const phone = (setup: ConstructorParameters<typeof FakeTinder>[0]) => {
    const fake = new FakeTinder(setup)
    t.drive = fake.drive
    return fake
  }
  const fresh = async () => t.accountRow()

  describe("part 14, chats read all day", () => {
    it("asks for one read, none for the next 29 minutes, and none in quiet hours", async () => {
      phone({ cards: [], chats: [] })
      await t.pass(30 * MINUTE)
      expect(await t.walks("read-matches")).toHaveLength(1)
      for (let minutes = 0; minutes < 29; minutes += 1) await t.pass(MINUTE)
      expect(await t.walks("read-matches")).toHaveLength(1)
      await t.pass(MINUTE)
      expect(await t.walks("read-matches")).toHaveLength(2)
      await t.settings({ quietStart: 13, quietEnd: 15 })
      t.clock = new Date(T0.getTime() + 2 * HOUR)
      await t.pass()
      expect(await t.walks("read-matches")).toHaveLength(2)
    })

    it("reads nothing for an app that is paused or stopped", async () => {
      phone({ cards: [], chats: [] })
      await setAppPaused(t.account, true, t.db, t.clock)
      await t.pass(HOUR)
      await setAppPaused(t.account, false, t.db, t.clock)
      await t.db.update(dateAccounts).set({ stoppedReason: "banned" }).where(eq(dateAccounts.id, t.account.id))
      await t.pass(HOUR)
      expect(await t.walks("read-matches")).toHaveLength(0)
    })
  })

  describe("part 17, Looking for blocks", () => {
    it("refuses Start swiping, and the schedule starts nothing, until it is filled in", async () => {
      phone({ cards: [fakeCard("Maya")] })
      await t.settings({ lookingFor: "  ", scheduleStart: 12, scheduleEnd: 14 })
      await expect(startLoop(await fresh(), t.db, t.clock)).rejects.toThrow("Looking for is empty")
      await t.pass()
      expect((await fresh()).running).toBe(false)
      expect((await loadDashboard(t.account, t.db, t.clock)).filledIn).toEqual({ lookingFor: false, aboutMe: true })
      await t.settings({ scheduleStart: 12, scheduleEnd: 14, aboutMe: "" })
      await t.pass()
      expect((await fresh()).running).toBe(true)
    })
  })

  describe("part 18, outside your ages", () => {
    it("passes a card aged 45 against 25 to 35 with no AI call, even with a like line of 0", async () => {
      await t.settings({ ageMin: 25, ageMax: 35 })
      const id = await t.card({ age: 45, swipe: "none", aiScore: null, aiRead: [], aiReadAt: null })
      expect(await scoreCard(id, t.db, t.clock, deps())).toEqual({ status: "done", words: "Outside your age range." })
      const card = await t.cardRow(id)
      expect(card).toMatchObject({ aiScore: 0, aiRead: ["Outside your age range."], aiModel: null })
      expect(t.asked).toHaveLength(0)
      expect(decideSwipe(card, { likeAbove: 0 })).toBe("pass")
    })

    it("still reads a card with no age, and a match's card whatever its age", async () => {
      await t.settings({ ageMin: 25, ageMax: 35 })
      t.answers.push(goodCard, goodCard)
      const none = await t.card({ age: null, swipe: "none", aiScore: null, aiReadAt: null })
      await scoreCard(none, t.db, t.clock, deps())
      const match = await t.card({ name: "Rosa", age: 45, swipe: "none", aiScore: null, aiReadAt: null, source: "chat" })
      await scoreCard(match, t.db, t.clock, deps())
      expect([(await t.cardRow(none)).aiScore, (await t.cardRow(match)).aiScore]).toEqual([82, 82])
    })

    it("leaves a card read before the rule as the score had it", () => {
      expect(decideSwipe({ aiScore: 82, aiFlags: ["outside_age_range"], aiError: "" } as unknown as Parameters<typeof decideSwipe>[0], { likeAbove: 70 })).toBe("like")
    })
  })

  describe("part 19, a wrong call", () => {
    it("shows the marked card in the instructions as the opposite, and Right after all takes it out", async () => {
      const id = await t.card({ name: "Tess", swipe: "pass", swipedBy: "ai", aiScore: 55, aiRead: ["Plays the cello."], swipedAt: T0 })
      expect((await loadProfileDetail(t.account, id, t.db, t.clock))).toMatchObject({ canBeWrongCall: true, wrongCall: false })
      await markWrongCall(t.account, id, true, t.db, t.clock)
      const next = await t.card({ swipe: "none", aiScore: null, aiReadAt: null })
      t.answers.push(goodCard)
      await scoreCard(next, t.db, t.clock, deps())
      expect(t.asked[0].text).toMatch(/Scored 55, was passed for them, and the member says it should have been liked\. Plays the cello\./)
      expect(await t.cardRow(id)).toMatchObject({ swipe: "pass", swipedBy: "ai" })
      const rules = new Map([[t.account.id, { likeAbove: 70 }]])
      expect(await overruledCards(rules, t.db)).toHaveLength(1)
      await markWrongCall(t.account, id, false, t.db, t.clock)
      expect(await overruledCards(rules, t.db)).toEqual([])
    })

    it("refuses a card the member swiped, or a rule passed", async () => {
      const mine = await t.card({ swipe: "like", swipedBy: "member", swipedAt: T0 })
      const rule = await t.card({ name: "Olga", swipe: "pass", swipedBy: "ai", aiScore: 0, aiFlags: ["outside_age_range"], swipedAt: T0 })
      for (const id of [mine, rule]) await expect(markWrongCall(t.account, id, true, t.db, t.clock)).rejects.toThrow("nothing to learn from it")
    })
  })

  describe("part 20, out of likes", () => {
    it("looks again by itself after the named wait, and swipes on", async () => {
      const fake = phone({ cards: [fakeCard("Maya"), fakeCard("Ines")], chats: [], likesLeft: 0 })
      t.answers.push(goodCard, goodCard, goodCard)
      await startLoop(await fresh(), t.db, t.clock)
      for (let passes = 0; passes < 8 && !(await fresh()).stoppedReason; passes += 1) await t.pass()
      const stopped = await fresh()
      expect(stopped).toMatchObject({ stoppedReason: "out_of_likes", running: false, swipingAtStop: true })
      expect(stopped.lookAgainAt).not.toBeNull()
      // 11:59:30 on Tinder's screen: nothing before that.
      await t.pass(HOUR)
      expect((await fresh()).stoppedReason).toBe("out_of_likes")
      fake.likesLeft = 10
      fake.screen = "discover"
      t.clock = new Date(stopped.lookAgainAt!.getTime())
      for (let passes = 0; passes < 3; passes += 1) await t.pass()
      expect(await fresh()).toMatchObject({ stoppedReason: null, running: true, swipingAtStop: false })
    })

    it("starts nothing again while Looking for is empty, and swipes on once it is filled in", async () => {
      phone({ cards: [fakeCard("Maya")], chats: [] })
      await t.settings({ lookingFor: "" })
      await t.db.update(dateAccounts).set({ swipingAtStop: true, startedBy: "member" }).where(eq(dateAccounts.id, t.account.id))
      await t.pass()
      expect(await fresh()).toMatchObject({ running: false, swipingAtStop: true })
      await t.settings({})
      await t.pass()
      expect(await fresh()).toMatchObject({ running: true, swipingAtStop: false })
    })

    it("stays stopped after Stop, and leaves a ban alone", async () => {
      phone({ cards: [fakeCard("Maya")], chats: [] })
      await t.db.update(dateAccounts).set({ stoppedReason: "out_of_likes", swipingAtStop: true, lookAgainAt: new Date(T0.getTime() + HOUR), startedBy: "member" }).where(eq(dateAccounts.id, t.account.id))
      await stopLoopByHand(await fresh(), t.db, t.clock)
      t.clock = new Date(T0.getTime() + HOUR)
      for (let passes = 0; passes < 3; passes += 1) await t.pass()
      expect(await fresh()).toMatchObject({ stoppedReason: null, running: false })
      await t.db.update(dateAccounts).set({ stoppedReason: "banned", lookAgainAt: null }).where(eq(dateAccounts.id, t.account.id))
      for (let passes = 0; passes < 3; passes += 1) await t.pass(DAY)
      expect((await fresh()).stoppedReason).toBe("banned")
    })
  })

  describe("part 21, likes a day", () => {
    it("ends the loop at the third like, saying when it is allowed again", async () => {
      phone({ cards: ["A", "B", "C", "D", "E"].map((name) => fakeCard(name.repeat(4))), chats: [] })
      await t.settings({ likesPerDay: 3 })
      for (let index = 0; index < 5; index += 1) t.answers.push(goodCard)
      await startLoop(await fresh(), t.db, t.clock)
      for (let passes = 0; passes < 24 && (await fresh()).running; passes += 1) await t.pass()
      expect(await likesToday({ accountId: t.account.id, timeZone: "UTC" }, t.db, t.clock)).toBe(3)
      expect(await fresh()).toMatchObject({ running: false, stopWhy: "3 likes today, the most you set. Allowed again at 12:00 AM.", resumeAt: new Date("2099-01-02T00:00:00Z") })
      // No limit until the member sets one.
      expect((await loadDashboard(t.account, t.db, t.clock)).apps[0].hour.likesToday).toBe(3)
    })

    it("never counts a sample, in this or in the other limits", async () => {
      const owner = { accountId: t.account.id, timeZone: "UTC" }
      await t.card({ sample: true, swipe: "like", swipedAt: t.clock })
      expect(await hourCounts(owner, t.db, t.clock)).toEqual({ swipes: 0, messages: 0, swipesToday: 0, likesToday: 0 })
      await t.card({ swipe: "like", swipedAt: t.clock })
      expect(await hourCounts(owner, t.db, t.clock)).toEqual({ swipes: 1, messages: 0, swipesToday: 1, likesToday: 1 })
    })

    it("starts again after midnight inside a swiping window", async () => {
      phone({ cards: [fakeCard("Maya")], chats: [] })
      await t.settings({ likesPerDay: 1, scheduleStart: 22, scheduleEnd: 2, quietStart: 3, quietEnd: 9 })
      await t.card({ swipe: "like", swipedAt: new Date("2099-01-01T21:00:00Z") })
      t.answers.push(goodCard)
      t.clock = new Date("2099-01-01T22:00:00Z")
      await t.pass()
      await t.pass()
      expect(await fresh()).toMatchObject({ running: false, stopWhy: expect.stringContaining("1 like today") })
      t.clock = new Date("2099-01-02T00:00:00Z")
      await t.pass()
      expect((await fresh()).running).toBe(true)
    })
  })

  describe("part 22, two swiping windows", () => {
    it("starts and stops once in each window", async () => {
      // Everyone scores under the line, so nothing but the schedule ends the swiping.
      phone({ cards: Array.from({ length: 30 }, (_, index) => fakeCard(`P${"abcdefghijklmnopqrstuvwxyzabcd"[index]}${index > 25 ? "x" : ""}`)), chats: [] })
      for (let index = 0; index < 30; index += 1) t.answers.push({ ...goodCard, score: 20 })
      await t.settings({ scheduleStart: 13, scheduleEnd: 14, scheduleStart2: 19, scheduleEnd2: 22 })
      const runs: string[] = []
      let was = false
      for (let hour = 12.5; hour < 23; hour += 0.5) {
        t.clock = new Date(Date.UTC(2099, 0, 1) + hour * HOUR - 15_000)
        await t.pass()
        const { running } = await fresh()
        if (running !== was) runs.push(`${running ? "on" : "off"} ${hour}`)
        was = running
      }
      expect(runs).toEqual(["on 13", "off 14", "on 19", "off 22"])
    })

    it("writes an hour as 7:00 PM, with midnight as 12:00 AM and noon as 12:00 PM", () => {
      expect([0, 1, 11, 12, 19, 23].map((hour) => hourWords(hour))).toEqual(["12:00 AM", "1:00 AM", "11:00 AM", "12:00 PM", "7:00 PM", "11:00 PM"])
      expect(hourWords(14, 5)).toBe("2:05 PM")
    })

    it("refuses two windows that share an hour, and says both in words", async () => {
      await expect(t.settings({ scheduleStart: 12, scheduleEnd: 15, scheduleStart2: 14, scheduleEnd2: 20 })).rejects.toThrow(/hour/i)
      expect(swipeWindowWords(swipeWindows({ scheduleStart: 12, scheduleEnd: 13, scheduleStart2: 19, scheduleEnd2: 22 }))).toBe("12:00 PM to 1:00 PM and 7:00 PM to 10:00 PM")
    })
  })

  describe("part 23, pause until a day", () => {
    it("ends by itself at 00:00 on the day, and starts no swiping", async () => {
      phone({ cards: [fakeCard("Maya")], chats: [] })
      await setAppPaused(t.account, true, t.db, t.clock, "2099-01-02")
      expect((await loadDashboard(t.account, t.db, t.clock)).apps[0]).toMatchObject({ paused: true, pausedUntil: "2099-01-02" })
      t.clock = new Date("2099-01-01T23:59:00Z")
      await t.pass()
      expect((await fresh()).pausedAt).not.toBeNull()
      t.clock = new Date("2099-01-02T00:00:00Z")
      await t.pass()
      expect(await fresh()).toMatchObject({ pausedAt: null, pausedUntil: "", running: false })
    })

    it("does the same for Pause everything, and refuses today", async () => {
      phone({ cards: [], chats: [] })
      await expect(setEverythingPaused(t.account, true, t.db, t.clock, "2099-01-01")).rejects.toThrow("pick tomorrow or later")
      await setEverythingPaused(t.account, true, t.db, t.clock, "2099-01-03")
      t.clock = new Date("2099-01-03T00:00:00Z")
      await t.pass()
      expect((await t.db.select().from(dateMembers))[0]).toMatchObject({ pausedAt: null, pausedUntil: "" })
    })
  })

  describe("part 33, stops this week", () => {
    it("keeps two stops as two rows with their lengths, and drops them after 30 days", async () => {
      phone({ cards: [fakeCard("Maya")], chats: [] })
      await startLoop(await fresh(), t.db, t.clock)
      await stopLoopByHand(await fresh(), t.db, t.clock)
      const back = new Date(T0.getTime() + 2 * HOUR)
      await startLoop(await fresh(), t.db, back)
      await t.db.update(datePhones).set({ lastSeenAt: T0 }).where(eq(datePhones.id, t.phoneId))
      t.clock = new Date(T0.getTime() + 3 * HOUR)
      await stopLoopByHand(await fresh(), t.db, t.clock)
      const stops = (await stopsThisWeek([t.account.id], t.db, t.clock)).get(t.account.id)!
      expect(stops.map((stop) => [stop.why, stop.at.toISOString(), stop.startedAt?.toISOString() ?? null])).toEqual([
        ["Stopped by you.", t.clock.toISOString(), null],
        ["Stopped by you.", T0.toISOString(), back.toISOString()],
      ])
      await forgetOldStops(t.db, new Date(t.clock.getTime() + 31 * DAY))
      expect((await stopsThisWeek([t.account.id], t.db, t.clock)).size).toBe(0)
    })
  })

  it("leaves a card nobody swiped through Date out of the day's counts", async () => {
    await t.card({ swipe: "none", source: "chat" })
    expect(await t.db.select().from(dateProfiles)).toHaveLength(1)
    expect((await loadDashboard(t.account, t.db, t.clock)).apps[0].hour).toMatchObject({ swipesToday: 0, likesToday: 0 })
  })
})
