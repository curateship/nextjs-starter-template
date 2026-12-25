import { eq } from "drizzle-orm"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/server/media/storage", () => ({
  R2StorageNotConfiguredError: class extends Error {},
  uploadToR2: vi.fn(async () => {}),
  getFromR2: vi.fn(async () => ({ Body: undefined })),
  deleteFromR2: vi.fn(async () => {}),
}))

import { fakeCard, FakeTinder } from "@/server/tinder/fixtures/fake-tinder"
import { dateMatches, dateSamePeople } from "@/server/tinder/schema"

import { DEFAULT_DATING_RULES } from "@/lib/dating/settings"
import { loadDashboard } from "./dashboard"
import { DAY, datingTest, HOUR, MINUTE, T0 } from "./fixtures/dating-test"
import { putLeadOff } from "./lead-marks"
import { dateAccounts } from "./schema"
import { savePauseSwiping } from "./settings"
import { breakEnds, nextStart, openWindow, startIn, windowDay } from "./swipe-times"
import { startLoop, stopLoopByHand } from "./worker"

/** Task "features/14", Parts 6 and 7. The phone is on UTC, and T0 is Thursday 1 January 2099 at noon. */
const EVENING = { ...DEFAULT_DATING_RULES, scheduleStart: 19, scheduleEnd: 22 }
const window1 = { start: 19, end: 22, slot: 1 as const }
const fresh = (id: string) => ({ id, scheduleDay: "", scheduleDay2: "", resumeAt: null })

/** Every break of one hour of the phone's clock, asked minute by minute the way the pass does. */
function breaksOf(id: string, zone: string, hourStart: Date): Array<{ from: number; minutes: number }> {
  const breaks: Array<{ from: number; minutes: number }> = []
  let until: number | null = null
  for (let minute = 0; minute < 60; minute += 1) {
    const ends = breakEnds(id, zone, new Date(0), new Date(hourStart.getTime() + minute * MINUTE))?.getTime() ?? null
    if (ends !== null && ends !== until) breaks.push({ from: minute, minutes: (ends - hourStart.getTime()) / MINUTE - minute })
    until = ends
  }
  return breaks
}

describe("when an app swipes", () => {
  it("starts 0 to 20 minutes in, the same minute all day and others on other days, windows and accounts", () => {
    const days = Array.from({ length: 60 }, (_, index) => new Date(Date.UTC(2099, 0, 1 + index)).toISOString().slice(0, 10))
    const late = (id: string, slot: 1 | 2) => days.map((day) => (startIn(id, { ...window1, slot }, day, "UTC").getTime() - Date.parse(`${day}T19:00:00Z`)) / MINUTE)
    const minutes = late("a", 1)
    expect(late("a", 1)).toEqual(minutes)
    expect(Math.min(...minutes)).toBeGreaterThanOrEqual(0)
    expect(Math.max(...minutes)).toBeLessThanOrEqual(20)
    expect(new Set(minutes).size).toBeGreaterThan(10)
    expect(late("a", 2)).not.toEqual(minutes)
    expect(late("b", 1)).not.toEqual(minutes)
  })

  it.each(["UTC", "Asia/Kolkata", "Asia/Kathmandu", "Not/A_Zone"])("has two breaks an hour of 2 to 5 minutes, apart from each other, on a phone in %s", (zone) => {
    // The hour turns on the half hour in Kolkata and at a quarter in Kathmandu.
    const turned = { "Asia/Kolkata": 30, "Asia/Kathmandu": 15 }[zone] ?? 0
    const seen = new Set<string>()
    for (let hour = 0; hour < 48; hour += 1) {
      const [first, second, ...more] = breaksOf("a", zone, new Date(T0.getTime() + hour * HOUR + turned * MINUTE))
      expect(more).toEqual([])
      expect(first.from).toBeGreaterThanOrEqual(5)
      expect(first.from).toBeLessThanOrEqual(25)
      expect(second.from).toBeGreaterThanOrEqual(35)
      expect(second.from).toBeLessThanOrEqual(55)
      for (const { minutes } of [first, second]) expect([2, 3, 4, 5]).toContain(minutes)
      seen.add(`${first.from}+${first.minutes} ${second.from}+${second.minutes}`)
    }
    expect(seen.size).toBeGreaterThan(40)
  })

  it("leaves a window of one hour at least 30 minutes of swiping", () => {
    for (let day = 0; day < 40; day += 1) {
      const opens = new Date(Date.UTC(2099, 0, 1 + day, 19))
      const starts = startIn("a", { start: 19, end: 20, slot: 1 }, opens.toISOString().slice(0, 10), "UTC")
      const rest = breaksOf("a", "UTC", opens).reduce((sum, one) => sum + one.minutes, 0)
      expect(60 - (starts.getTime() - opens.getTime()) / MINUTE - rest).toBeGreaterThanOrEqual(30)
    }
  })

  it("skips the break it was started in, and takes the next", () => {
    const [first, second] = breaksOf("a", "UTC", T0)
    const at = (minute: number) => new Date(T0.getTime() + minute * MINUTE)
    expect(breakEnds("a", "UTC", at(first.from + 1), at(first.from + 1))).toBeNull()
    expect(breakEnds("a", "UTC", at(first.from + 1), at(second.from + 1))).toEqual(at(second.from + second.minutes))
  })

  it("names the next start: this evening's, tomorrow's once it was used, and none while it is due or a limit holds it", () => {
    const today = startIn("a", window1, "2099-01-01", "UTC")
    const tomorrow = startIn("a", window1, "2099-01-02", "UTC")
    const at = (hour: number, minute = 0) => new Date(Date.UTC(2099, 0, 1, hour, minute))
    expect(nextStart(fresh("a"), EVENING, "UTC", T0)).toEqual(today)
    expect(nextStart({ ...fresh("a"), scheduleDay: "2099-01-01" }, EVENING, "UTC", at(20))).toEqual(tomorrow)
    expect(nextStart(fresh("a"), EVENING, "UTC", at(20))).toBeNull()
    expect(nextStart({ ...fresh("a"), scheduleDay: "2099-01-01", resumeAt: at(21) }, EVENING, "UTC", at(20))).toBeNull()
    expect(nextStart(fresh("a"), EVENING, "UTC", at(22, 30))).toEqual(tomorrow)
    expect(nextStart(fresh("a"), DEFAULT_DATING_RULES, "UTC", T0)).toBeNull()
    // The sooner of two windows, and one that runs past midnight counts for the day it opened.
    const two = { ...EVENING, scheduleStart2: 13, scheduleEnd2: 14 }
    expect(nextStart(fresh("a"), two, "UTC", T0)).toEqual(startIn("a", { start: 13, end: 14, slot: 2 }, "2099-01-01", "UTC"))
    const late = { ...DEFAULT_DATING_RULES, scheduleStart: 23, scheduleEnd: 1 }
    const past = new Date("2099-01-02T00:30:00Z")
    expect(windowDay(23, "UTC", past)).toBe("2099-01-01")
    expect(openWindow(late, "UTC", past)?.slot).toBe(1)
    expect(nextStart({ ...fresh("a"), scheduleDay: "2099-01-01" }, late, "UTC", past)).toEqual(startIn("a", { start: 23, end: 1, slot: 1 }, "2099-01-02", "UTC"))
  })
})

describe("the loop's holds", () => {
  const t = datingTest()
  let fake: FakeTinder
  beforeEach(() => {
    fake = new FakeTinder({ cards: [], chats: [] })
    t.drive = fake.drive
  })
  /** One pass at this moment. */
  const at = async (moment: Date) => {
    t.clock = new Date(moment.getTime() - 15_000)
    await t.pass()
  }
  const reads = async () => (await t.walks("read-card")).length
  const view = async () => (await loadDashboard(t.account, t.db, t.clock)).apps[0]
  /** The account's first start that is not on the hour, and its day. */
  const lateDay = () => {
    for (let day = 0; ; day += 1) {
      const opens = new Date(Date.UTC(2099, 0, 1 + day, 19))
      const starts = startIn(t.account.id, window1, opens.toISOString().slice(0, 10), "UTC")
      if (starts.getTime() - opens.getTime() >= 3 * MINUTE) return { opens, starts }
    }
  }

  it("waits for its minute, says when that is, and does not wait again after a limit", async () => {
    await t.settings({ scheduleStart: 19, scheduleEnd: 22 })
    const { opens, starts } = lateDay()
    await at(opens)
    expect((await t.accountRow()).running).toBe(false)
    expect((await view()).startsAt).toEqual(starts)
    await at(new Date(starts.getTime() - MINUTE))
    expect((await t.accountRow()).running).toBe(false)
    await at(starts)
    expect(await t.accountRow()).toMatchObject({ running: true, startedBy: "schedule" })
    expect((await view()).startsAt).toBeNull()
    await t.db.update(dateAccounts).set({ running: false, resumeAt: new Date(starts.getTime() + MINUTE) }).where(eq(dateAccounts.id, t.account.id))
    await at(new Date(starts.getTime() + MINUTE))
    expect((await t.accountRow()).running).toBe(true)
  })

  it("promises no start that Looking for or the AI's cap keeps from coming", async () => {
    const hours = { scheduleStart: 19, scheduleEnd: 22 }
    await t.settings(hours)
    expect((await view()).startsAt).not.toBeNull()
    for (const change of [{ lookingFor: "" }, { spendCapDollars: 0 }]) {
      await t.settings({ ...hours, ...change })
      expect((await view()).startsAt).toBeNull()
    }
  })

  it("starts at once by hand, and a Stop before its minute holds until the next day", async () => {
    await t.settings({ scheduleStart: 19, scheduleEnd: 22 })
    const { opens, starts } = lateDay()
    await at(opens)
    await startLoop(t.account, t.db, t.clock)
    expect(await t.accountRow()).toMatchObject({ running: true, startedBy: "member" })
    await stopLoopByHand(t.account, t.db, t.clock)
    await at(new Date(starts.getTime() + MINUTE))
    expect((await t.accountRow()).running).toBe(false)
    expect((await view()).startsAt).toEqual(startIn(t.account.id, window1, new Date(opens.getTime() + DAY).toISOString().slice(0, 10), "UTC"))
  })

  it("takes no new card on a break, finishes the one in hand, still reads the chats, and goes on after it", async () => {
    await t.settings({})
    const [first] = breaksOf(t.account.id, "UTC", T0)
    const begins = new Date(T0.getTime() + first.from * MINUTE)
    const ends = new Date(begins.getTime() + first.minutes * MINUTE)
    fake = new FakeTinder({ cards: [fakeCard("Ines"), fakeCard("Clara")], chats: [] })
    t.drive = fake.drive
    await startLoop(t.account, t.db, new Date(begins.getTime() - MINUTE))
    // A card read and scored just before it began.
    await t.card({ name: "Ines", swipe: "none", swipedBy: null, swipedAt: null, aiScore: 90, aiReadAt: begins, readAt: new Date(begins.getTime() - 30_000) })
    await at(new Date(begins.getTime() + 15_000))
    await t.pass()
    await t.pass()
    expect(await t.walks("read-matches")).not.toHaveLength(0)
    expect(await t.walks("like")).toHaveLength(1)
    expect(await reads()).toBe(0)
    expect(await view()).toMatchObject({ running: true, hold: { why: "break", until: ends } })
    await at(ends)
    expect(await reads()).toBe(1)
    expect((await view()).hold).toBeNull()
  })

  it("holds at the number of leads that need the member, and goes on by itself at one fewer", async () => {
    await t.settings({})
    await savePauseSwiping(t.account, 2, t.db, t.clock)
    const waits = { draft: "Hey", draftForMessageId: null, aiOff: false }
    const ana = await t.chat([["in", "Hi"]], { theirName: "Ana", flaggedReason: "missing_fact" })
    const bea = await t.chat([["in", "Hi"]], { theirName: "Bea", flaggedReason: "missing_fact" })
    // None of these needs the member: put off, over, a sample, and one with nothing to do.
    await t.chat([["in", "Hi"]], { theirName: "Later", flaggedReason: "missing_fact", laterUntil: new Date(T0.getTime() + DAY) })
    await t.chat([["in", "Hi"]], { theirName: "Over", ...waits, endedAt: T0 })
    await t.chat([["in", "Hi"]], { theirName: "Sample", ...waits, sample: true })
    await t.chat([["out", "Hi"]], { theirName: "Quiet" })
    await startLoop(t.account, t.db, t.clock)
    await t.pass()
    await t.pass()
    expect(await reads()).toBe(0)
    expect(await t.accountRow()).toMatchObject({ running: true, stopWhy: "" })
    expect((await view()).hold).toEqual({ why: "leads", leads: 2, goesOnAt: 1 })
    await putLeadOff(t.account, [{ cardId: null, matchId: bea }], true, t.db, t.clock)
    // The count is kept a minute at most.
    await t.pass(MINUTE)
    expect(await reads()).toBe(1)
    expect((await view()).hold).toBeNull()
    expect((await t.matchRow(ana)).flaggedReason).toBe("missing_fact")
  })

  it("counts a person on two apps once, and never a card that waits with no chat", async () => {
    await t.settings({})
    await savePauseSwiping(t.account, 2, t.db, t.clock)
    const [a, b] = [await t.card({ name: "Ana", swipe: "like", swipedAt: T0, aiReadAt: T0 }), await t.card({ name: "Ana", swipe: "like", swipedAt: T0, aiReadAt: T0 })]
    for (const profileId of [a, b]) await t.chat([["in", "Hi"]], { theirName: "Ana", profileId, flaggedReason: "missing_fact" })
    await t.db.insert(dateSamePeople).values({ userId: t.userId, workspaceId: t.workspaceId, profileA: a, profileB: b, same: true })
    await t.card({ name: "Cleo", swipe: "none", swipedBy: null, swipedAt: null, seenOnOutcome: "matched", aiReadAt: T0, aiScore: 80, readAt: new Date(T0.getTime() - DAY) })
    await startLoop(t.account, t.db, t.clock)
    await t.pass()
    await t.pass()
    expect((await view()).hold).toBeNull()
    expect(await reads()).toBe(1)
  })

  it("still ends at the end of its hours while held, and starts there by itself the next day", async () => {
    await t.settings({ scheduleStart: 19, scheduleEnd: 22 })
    await savePauseSwiping(t.account, 1, t.db, t.clock)
    await t.chat([["in", "Hi"]], { flaggedReason: "missing_fact" })
    await at(new Date("2099-01-01T19:30:00Z"))
    expect((await t.accountRow()).running).toBe(true)
    await at(new Date("2099-01-01T22:00:00Z"))
    expect(await t.accountRow()).toMatchObject({ running: false, stopWhy: "Schedule: swiping ends at 10:00 PM on the phone's clock." })
    expect(await reads()).toBe(0)
    await t.db.update(dateMatches).set({ flaggedReason: null })
    await at(new Date("2099-01-02T19:30:00Z"))
    expect((await t.accountRow()).running).toBe(true)
  })
})
