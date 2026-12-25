import { and, eq } from "drizzle-orm"
import { describe, expect, it, vi } from "vitest"

vi.mock("@/server/media/storage", () => ({
  R2StorageNotConfiguredError: class extends Error {},
  uploadToR2: vi.fn(async () => {}),
  getFromR2: vi.fn(async () => ({ Body: undefined })),
  deleteFromR2: vi.fn(async () => {}),
}))

import { DEFAULT_DATING_YOU } from "@/lib/dating/settings"
import { dateMatches, dateMessages } from "@/server/tinder/schema"
import { createOutgoingMessage, saveConversation, settleMessage } from "@/server/tinder/store"

import { draftReply } from "./ai"
import { dismissDraft, restoreDraft, setDatePlan } from "./chats"
import { loadDashboard } from "./dashboard"
import { markDaysOff } from "./days-off"
import { DAY, datingTest, draft, HOUR, MINUTE, NO_NOTES, T0 } from "./fixtures/dating-test"
import { loadMatchDetail } from "./lead-detail"
import { readMemberSettings, saveDatingYou } from "./settings"

/** Task "features/14", Parts 1 to 4: days off, afternoons and usual times, two rounds of other days, and the time they picked. T0 is Thursday 2099-01-01. */
describe("agreeing a time", () => {
  const t = datingTest()
  const deps = () => ({ ask: t.ask })
  const yes = { dateAcceptedAt: new Date(T0.getTime() - DAY), dateProposedAt: new Date(T0.getTime() - 2 * DAY) }
  const [SAT, WED, THU] = ["2099-01-03", "2099-01-07", "2099-01-08"]
  const needs = async (id: string) => (await loadDashboard(t.account, t.db, t.clock)).leads.find((lead) => lead.matchId === id)?.waiting ?? null
  const agreed = (over: Parameters<typeof t.chat>[1] = {}) => t.chat([["out", "A drink sometime?"], ["in", "Yes please"]], { ...yes, notesReadThrough: 2, ...over })
  const lastAsked = () => t.drafts().at(-1)!.text

  /** The member clicks Send on the waiting draft, or on these words, and the phone sends it. */
  async function send(id: string, words?: string): Promise<void> {
    t.clock = new Date(t.clock.getTime() + MINUTE)
    const messageId = await createOutgoingMessage(id, words ?? (await t.matchRow(id)).draft, "member", { proposesDate: false }, t.db, t.clock)
    await settleMessage(messageId, "sent", "", t.db, t.clock)
  }

  /** They write, and a pass reads it: what the notes say of it, then the draft. */
  async function theyWrite(id: string, text: string, notes: Record<string, unknown>, answer: string): Promise<void> {
    const bubbles = (await t.db.select().from(dateMessages).where(eq(dateMessages.matchId, id)).orderBy(dateMessages.position)).map(({ direction, text }) => ({ direction, text }))
    t.clock = new Date(t.clock.getTime() + 10 * MINUTE)
    await saveConversation(id, [...bubbles, { direction: "in", text }], t.db, t.clock)
    t.notes.push({ ...NO_NOTES, ...notes })
    t.answers.push(draft(answer))
    await t.pass()
  }

  describe("part 1, days off", () => {
    it("offers no evening on a day off or in a week away, and keeps the rest", async () => {
      await t.settings({ freeEvenings: [4, 6] })
      await markDaysOff(t.account, [THU], true, t.db, t.clock)
      const id = await agreed()
      t.answers.push(draft("Saturday?"))
      await draftReply(id, t.db, t.clock, deps())
      expect(lastAsked()).toContain("these evenings: Saturday.")
      await markDaysOff(t.account, [THU], false, t.db, t.clock)
      // This week, from Monday to Sunday.
      expect(await markDaysOff(t.account, ["2098-12-29", "2099-01-01", "2099-01-02", SAT, "2099-01-04"], true, t.db, t.clock)).toEqual(["2099-01-01", "2099-01-02", SAT, "2099-01-04"])
      const other = await agreed()
      t.answers.push(draft("Thursday?"))
      await draftReply(other, t.db, t.clock, deps())
      expect(lastAsked()).toContain("these evenings: Thursday.")
    })

    it("offers nothing, not even a place, when no free time is left in the seven days", async () => {
      await t.settings({ freeEvenings: [6], usualPlaces: ["Bar Lucca"] })
      await markDaysOff(t.account, [SAT], true, t.db, t.clock)
      const id = await agreed()
      t.answers.push(draft("Great"))
      await draftReply(id, t.db, t.clock, deps())
      expect(lastAsked()).not.toContain("Bar Lucca")
      expect(await t.matchRow(id)).toMatchObject({ draftNamesDay: false, eveningsOfferedAt: null })
    })

    it("drops a waiting draft that offers the day, for the next pass to write again, and no other", async () => {
      await t.settings({ freeEvenings: [4, 6] })
      const id = await agreed()
      const place = await agreed({ theirName: "Ana", draft: "Hi there", draftForMessageId: null })
      t.answers.push(draft("Saturday or Thursday?"))
      await draftReply(id, t.db, t.clock, deps())
      expect((await t.matchRow(id)).draftSlots?.map((slot) => slot.day)).toEqual([SAT, THU])
      await markDaysOff(t.account, [WED], true, t.db, t.clock)
      expect((await t.matchRow(id)).draft).toBe("Saturday or Thursday?")
      await markDaysOff(t.account, [THU], true, t.db, t.clock)
      expect((await t.matchRow(id)).draft).toBe("")
      expect((await t.matchRow(place)).draft).toBe("Hi there")
      t.answers.push(draft("Saturday?"))
      await t.pass()
      expect(await t.matchRow(id)).toMatchObject({ draft: "Saturday?", draftSlots: [{ day: SAT, part: "evening", time: "" }] })
    })

    it("drops one from before the days were kept, and a follow-up is still written once", async () => {
      await t.settings({ freeEvenings: [4, 6] })
      const id = await agreed({ draft: "Thursday then?", draftNamesDay: true, draftMadeAt: T0, draftKind: "nudge", nudgedAt: T0, unaskedAt: T0 })
      await markDaysOff(t.account, [THU], true, t.db, t.clock)
      expect(await t.matchRow(id)).toMatchObject({ draft: "", nudgedAt: null, unaskedAt: null })
    })

    it("keeps the days when You is saved from settings opened before, and drops the ones that passed", async () => {
      await markDaysOff(t.account, [SAT, THU], true, t.db, t.clock)
      await saveDatingYou(t.account, { ...DEFAULT_DATING_YOU, aboutMe: "Hi" }, t.db, t.clock)
      expect((await readMemberSettings(t.account, t.db)).daysOff).toEqual([SAT, THU])
      expect(await markDaysOff(t.account, [WED], true, t.db, new Date("2099-01-06T12:00:00Z"))).toEqual([WED, THU])
    })

    it("leaves a date that is set on the day", async () => {
      const id = await agreed({ dateAt: new Date(`${THU}T19:00:00Z`), datePlace: "Bar Lucca" })
      await markDaysOff(t.account, [THU], true, t.db, t.clock)
      expect(await t.matchRow(id)).toMatchObject({ dateAt: new Date(`${THU}T19:00:00Z`), datePlace: "Bar Lucca" })
    })
  })

  describe("part 2, afternoons and a usual time", () => {
    it("offers an afternoon with its time, waits for Send, and a 3 PM date leaves that evening free", async () => {
      await t.settings({ freeEvenings: [4, 6], freeAfternoons: [6], usualEveningTime: "19:30", usualAfternoonTime: "15:00", automate: true })
      const id = await agreed()
      t.answers.push(draft("Saturday around 3 PM, or Thursday around 7:30 PM?"))
      await draftReply(id, t.db, t.clock, deps())
      expect(lastAsked()).toContain("these times: Saturday around 3 PM or Thursday around 7:30 PM")
      expect(t.drafts().at(-1)!.system).toContain("exactly as they are given")
      expect(await t.matchRow(id)).toMatchObject({ draftNamesDay: true, draftSendAt: null })
      await agreed({ theirName: "Ana", dateAt: new Date(`${SAT}T15:00:00Z`) })
      t.answers.push(draft("Saturday around 7:30 PM?"))
      await draftReply(id, t.db, t.clock, deps(), { anyTurn: true })
      expect(lastAsked()).toContain("these times: Saturday around 7:30 PM or Thursday around 7:30 PM")
    })

    it("keeps what the sent words still offer, and holds only that part of the day for others", async () => {
      await t.settings({ freeEvenings: [4, 6], freeAfternoons: [6], usualAfternoonTime: "15:00" })
      const id = await agreed()
      t.answers.push(draft("Saturday around 3 PM or Thursday evening?"))
      await draftReply(id, t.db, t.clock, deps())
      await send(id, "How about Saturday around 2?")
      const [message] = await t.db.select().from(dateMessages).where(and(eq(dateMessages.matchId, id), eq(dateMessages.namesDay, true)))
      expect(message.slots).toEqual([{ day: SAT, part: "afternoon", time: "14:00" }])
      const other = await agreed({ theirName: "Ana" })
      t.answers.push(draft("Saturday?"))
      await draftReply(other, t.db, t.clock, deps())
      expect(lastAsked()).toContain("these evenings: Saturday or Thursday")
    })

    it("offers a place alone to a member who ticked no free time, as before", async () => {
      await t.settings({ usualPlaces: ["Bar Lucca"] })
      const id = await agreed()
      t.answers.push(draft("Bar Lucca?"))
      await draftReply(id, t.db, t.clock, deps())
      expect(lastAsked()).toContain("offer this place: Bar Lucca")
      await send(id)
      expect((await t.matchRow(id)).eveningsOfferedAt).not.toBeNull()
    })

    it("brings the times back with a dismissed draft", async () => {
      await t.settings({ freeEvenings: [4, 6] })
      const id = await agreed()
      t.answers.push(draft("Saturday or Thursday?"))
      await draftReply(id, t.db, t.clock, deps())
      await dismissDraft(t.account, id, t.db, t.clock)
      expect((await t.matchRow(id)).draftSlots).toBeNull()
      await restoreDraft(t.account, id, t.db, t.clock)
      expect((await t.matchRow(id)).draftSlots?.map((slot) => slot.day)).toEqual([SAT, THU])
    })
  })

  describe("part 3, another day when they can't make it", () => {
    const cant = (line: string) => ({ wantsOtherDay: true, wantsOtherDayLine: line })

    it("offers two rounds of other days, then waits on the member, and never a third", async () => {
      await t.settings({ freeEvenings: [0, 1, 2, 3, 4, 5, 6] })
      const id = await agreed({ dateAt: new Date("2099-01-02T19:00:00Z"), datePlace: "Bar Lucca" })
      await theyWrite(id, "I can't make Friday, sorry!", cant("I can't make Friday, sorry!"), "No worries! Saturday or Sunday?")
      expect(lastAsked()).toContain("can't make the day that was agreed")
      // Friday is the day they can't make.
      expect(lastAsked()).toContain("these evenings: Saturday or Sunday")
      expect(await needs(id)).toBe("other-day")
      expect(await t.matchRow(id)).toMatchObject({ draftNamesDay: true, otherDayRounds: 0 })

      await send(id)
      expect(await t.matchRow(id)).toMatchObject({ otherDayRounds: 1, dateAt: new Date("2099-01-02T19:00:00Z") })
      expect(await needs(id)).toBeNull()
      expect((await loadMatchDetail(t.account, id, t.db, t.clock)).otherDay).toBeNull()

      await theyWrite(id, "I can't do either of those", cant("I can't do either of those"), "All good. Monday or Tuesday?")
      expect(lastAsked()).toContain("these evenings: Monday or Tuesday")
      expect(await needs(id)).toBe("other-day")
      await send(id)
      expect(await t.matchRow(id)).toMatchObject({ otherDayRounds: 2 })
      expect(await needs(id)).toBeNull()

      await theyWrite(id, "Neither, sorry", cant("Neither, sorry"), "No worries at all")
      expect(lastAsked()).toContain("Do not offer or agree a new day or time")
      expect(lastAsked()).not.toContain("these evenings")
      expect(await needs(id)).toBe("other-day")
      expect((await loadMatchDetail(t.account, id, t.db, t.clock)).otherDay).toBe("Neither, sorry")

      // A new time gives no two more rounds.
      await setDatePlan(t.account, id, { dateAt: new Date(`${THU}T19:00:00Z`), place: "" }, t.db, t.clock)
      expect(await t.matchRow(id)).toMatchObject({ otherDayAt: null, otherDayOfferedAt: null, otherDayRounds: 2 })
      await theyWrite(id, "Thursday is off too", cant("Thursday is off too"), "Ok")
      expect(lastAsked()).not.toContain("these evenings")
      expect(await needs(id)).toBe("other-day")
    })

    it("asks for the time once they answer, also after the old time has passed, and never asks how that went", async () => {
      await t.settings({ freeEvenings: [6, 0] })
      const id = await agreed({ dateAt: new Date(T0.getTime() + 5 * HOUR) })
      const other = await agreed({ theirName: "Ana", draft: "Hey", draftForMessageId: null })
      await theyWrite(id, "I can't tonight", cant("I can't tonight"), "Saturday or Sunday?")
      await send(id)
      t.clock = new Date(T0.getTime() + 10 * HOUR)
      expect(await needs(id)).toBeNull()
      // Nobody is on a date, so nobody else waits for one to end.
      expect((await loadMatchDetail(t.account, other, t.db, new Date(T0.getTime() + 6 * HOUR))).draftGate).not.toMatchObject({ why: expect.stringContaining("on a date") })
      await theyWrite(id, "Sunday works", { pickedNumber: 2, pickedLine: "Sunday works" }, "Lovely")
      expect(lastAsked()).toContain("days were already offered")
      expect(await needs(id)).toBe("time")
    })

    it("offers other days when they can't do the first ones either, with no time set yet", async () => {
      await t.settings({ freeEvenings: [4, 5, 6] })
      const id = await agreed()
      t.answers.push(draft("Friday or Saturday?"))
      await draftReply(id, t.db, t.clock, deps())
      await send(id)
      await theyWrite(id, "Can't do either!", cant("Can't do either!"), "Thursday?")
      expect(lastAsked()).toContain("these evenings: Thursday instead.")
      expect(await needs(id)).toBe("other-day")
    })

    it("says it is fine and offers nothing when nothing is free, and counts no round for it", async () => {
      await t.settings({ freeEvenings: [5], usualPlaces: ["Bar Lucca"] })
      const id = await agreed({ dateAt: new Date("2099-01-02T19:00:00Z") })
      await theyWrite(id, "I can't make Friday", cant("I can't make Friday"), "No worries")
      expect(lastAsked()).toContain("Do not offer or agree a new day or time")
      expect(lastAsked()).not.toContain("Bar Lucca")
      await send(id)
      expect(await t.matchRow(id)).toMatchObject({ otherDayRounds: 0, otherDayOfferedAt: null })
      expect(await needs(id)).toBe("other-day")
    })

    it("counts the member's own answer on their phone as the offer", async () => {
      await t.settings({ freeEvenings: [6] })
      const id = await agreed({ dateAt: new Date("2099-01-02T19:00:00Z") })
      const bubbles = [{ direction: "out" as const, text: "A drink sometime?" }, { direction: "in" as const, text: "Yes please" }]
      await saveConversation(id, [...bubbles, { direction: "in", text: "Friday is off, sorry" }, { direction: "out", text: "Tuesday then?" }], t.db, t.clock)
      t.notes.push({ ...NO_NOTES, ...cant("Friday is off, sorry") })
      await t.pass()
      expect(await t.matchRow(id)).toMatchObject({ otherDayRounds: 1 })
      expect(await needs(id)).toBeNull()
    })

    it("writes no warm note and no confirmation for the time they can't make", async () => {
      const id = await agreed({ dateAt: new Date("2099-01-06T19:00:00Z"), otherDayAt: T0, otherDayOfferedAt: T0, otherDayRounds: 1, nudgedAt: T0 })
      await t.message(id, "out", "Saturday?", 3, { namesDay: true })
      t.clock = new Date("2099-01-03T13:00:00Z")
      await t.pass()
      t.clock = new Date("2099-01-06T10:00:00Z")
      await t.pass()
      expect(t.drafts()).toHaveLength(0)
    })
  })

  describe("part 4, the time they picked", () => {
    async function offered(settings: Partial<Parameters<typeof t.settings>[0]> = {}): Promise<string> {
      await t.settings({ freeEvenings: [4, 6], usualEveningTime: "19:30", usualPlaces: ["Bar Lucca, wine", "Snakes & Lattes"], ...settings })
      const id = await agreed()
      t.answers.push(draft("Saturday around 7:30 PM or Thursday around 7:30 PM, at Bar Lucca?"))
      await draftReply(id, t.db, t.clock, deps())
      await send(id)
      return id
    }
    const picked = async (id: string) => (await loadMatchDetail(t.account, id, t.db, t.clock)).datePick

    it("keeps the offered day, its time and the place, with the line that says so", async () => {
      const id = await offered()
      await theyWrite(id, "Thursday works", { pickedNumber: 2, pickedLine: "Thursday works" }, "Lovely")
      expect(t.asked.filter((asked) => asked.label.endsWith("chat for notes")).at(-1)!.text).toContain(`2. Thursday around 7:30 PM (${THU})`)
      expect(await picked(id)).toEqual({ day: THU, time: "19:30", place: "Bar Lucca", line: "Thursday works" })
      expect((await t.matchRow(id)).dateAt).toBeNull()
      expect(await needs(id)).toBe("time")
    })

    it("takes the hour they wrote, and a day nobody offered as the next of its name", async () => {
      const id = await offered()
      await theyWrite(id, "Thursday, but 8?", { pickedNumber: 2, pickedTime: "20:00", pickedLine: "Thursday, but 8?" }, "Ok")
      expect(await picked(id)).toMatchObject({ day: THU, time: "20:00" })
      await theyWrite(id, "Actually Wednesday is better", { pickedDay: "Wednesday", pickedLine: "Actually Wednesday is better" }, "Ok")
      expect(await picked(id)).toEqual({ day: WED, time: "19:00", place: "Bar Lucca", line: "Actually Wednesday is better" })
    })

    it("fills in nothing for a maybe, a number nobody offered, or a line they never wrote", async () => {
      const id = await offered()
      await theyWrite(id, "Either is fine", {}, "Ok")
      expect(await picked(id)).toBeNull()
      await theyWrite(id, "Maybe", { pickedNumber: 5, pickedLine: "Maybe" }, "Ok")
      expect(await picked(id)).toBeNull()
      await theyWrite(id, "Hm", { pickedNumber: 1, pickedLine: "Saturday it is" }, "Ok")
      expect(await picked(id)).toBeNull()
    })

    it("is there until the member sets a time, they can't make it after all, or another day goes out", async () => {
      const id = await offered()
      const pick = { pickedNumber: 2, pickedLine: "Thursday works" }
      await theyWrite(id, "Thursday works", pick, "Ok")
      // Agreeing to the day they picked is no new offer.
      await send(id, "Great, Thursday it is!")
      expect(await picked(id)).toMatchObject({ day: THU })
      expect(await needs(id)).toBe("time")
      await send(id, "Or how about Sunday?")
      expect(await picked(id)).toBeNull()
      await theyWrite(id, "Sunday works", { pickedNumber: 1, pickedLine: "Sunday works" }, "Ok")
      expect(await picked(id)).toMatchObject({ day: "2099-01-04" })
      await theyWrite(id, "Oh no, I can't Sunday", { wantsOtherDay: true, wantsOtherDayLine: "Oh no, I can't Sunday" }, "Ok")
      expect(await picked(id)).toBeNull()
      await t.db.update(dateMatches).set({ datePick: { day: THU, time: "19:30", place: "", line: "Thursday works" } }).where(eq(dateMatches.id, id))
      await setDatePlan(t.account, id, { dateAt: new Date(`${THU}T19:30:00Z`), place: "" }, t.db, t.clock)
      expect(await picked(id)).toBeNull()
    })

    it("offers nobody else the time somebody picked", async () => {
      const id = await offered()
      await theyWrite(id, "Thursday works", { pickedNumber: 2, pickedLine: "Thursday works" }, "Ok")
      const other = await agreed({ theirName: "Ana" })
      t.answers.push(draft("Saturday?"))
      await draftReply(other, t.db, t.clock, deps())
      expect(lastAsked()).toContain("these times: Saturday around 7:30 PM,")
    })
  })
})
