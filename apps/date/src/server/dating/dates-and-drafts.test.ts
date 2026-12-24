import { eq } from "drizzle-orm"
import { describe, expect, it, vi } from "vitest"

vi.mock("@/server/media/storage", () => ({
  R2StorageNotConfiguredError: class extends Error {},
  uploadToR2: vi.fn(async () => {}),
  getFromR2: vi.fn(async () => ({ Body: undefined })),
  deleteFromR2: vi.fn(async () => {}),
}))

import { neverWordIn } from "@/lib/dating/never-words"
import { openerLean } from "@/lib/dating/opener-lean"
import { leadGroupCounts } from "@/lib/dating/leads"
import type { OpenerStyle } from "@/lib/dating/options"
import { DEFAULT_DATING_YOU } from "@/lib/dating/settings"
import { claimNextWalk } from "@/server/tinder/jobs"
import { dateMatches, dateMessages, dateWalks } from "@/server/tinder/schema"

import { draftReply, makeDateBrief, replyDelayMs } from "./ai"
import { setDatePlan } from "./chats"
import { confirmDueAt, setDateOutcome } from "./dates"
import { loadDashboard, loadMatchDetail, scoreBands } from "./dashboard"
import { DAY, datingTest, draft, HOUR, MINUTE, NO_NOTES, T0 } from "./fixtures/dating-test"
import { lookedNow, putLeadOff, starLead } from "./lead-marks"
import { sendTickedDrafts } from "./send"
import { saveDatingYou } from "./settings"
import { dropLearnedMessage, learnedMessages } from "./voice"

/** Task "features/10", Parts 1 to 13 and 24 to 26: a date from the yes to how it went, what the AI drafts from, and what the member marks on a lead. */
describe("dates, drafts and lead marks", () => {
  const t = datingTest()
  const deps = () => ({ ask: t.ask })
  const yes = { dateAcceptedAt: new Date(T0.getTime() - DAY), dateProposedAt: new Date(T0.getTime() - 2 * DAY) }
  const lead = async (matchId: string) => (await loadDashboard(t.account, t.db, t.clock)).leads.find((item) => item.matchId === matchId)!
  const needsOf = async (matchId: string) => (await lead(matchId)).waiting

  describe("part 1, after the date", () => {
    it("asks how it went three hours after the date's time, not before", async () => {
      const id = await t.chat([["out", "Drink?"], ["in", "Yes!"]], { ...yes, dateAt: new Date(T0.getTime() + HOUR), notesReadThrough: 2 })
      t.clock = new Date(T0.getTime() + HOUR + 3 * HOUR - MINUTE)
      expect((await needsOf(id))).not.toBe("after")
      t.clock = new Date(T0.getTime() + HOUR + 3 * HOUR)
      expect((await lead(id)).waiting).toBe("after")
    })

    it("puts the lead under Dated, Over or back under Chatting by the answer, and lets it be changed", async () => {
      const id = await t.chat([["out", "Drink?"], ["in", "Yes!"]], { ...yes, dateAt: new Date(T0.getTime() - 4 * HOUR), datePlace: "Bar Raval", draft: "Hi", draftKind: "reply" })
      await setDateOutcome(t.account, id, "well", t.db, t.clock)
      expect(await lead(id)).toMatchObject({ status: "dated" })
      expect((await t.matchRow(id)).draft).toBe("Hi")
      await setDateOutcome(t.account, id, "no_spark", t.db, t.clock)
      expect(await lead(id)).toMatchObject({ status: "over", overWhy: "no-spark" })
      expect((await t.matchRow(id)).draft).toBe("")
      expect(await draftReply(id, t.db, t.clock, deps())).toMatchObject({ status: "skipped", words: expect.stringContaining("no spark") })
      await setDateOutcome(t.account, id, "missed", t.db, t.clock)
      expect(await lead(id)).toMatchObject({ status: "chatting" })
      expect(await t.matchRow(id)).toMatchObject({ dateAt: null, datePlace: "" })
    })

    it("refuses an answer before the date, and with no yes at all", async () => {
      const ahead = await t.chat([["in", "Yes!"]], { ...yes, dateAt: new Date(T0.getTime() + DAY) })
      await expect(setDateOutcome(t.account, ahead, "well", t.db, t.clock)).rejects.toThrow("This date has not happened yet.")
      const none = await t.chat([["in", "Hi"]])
      await expect(setDateOutcome(t.account, none, "well", t.db, t.clock)).rejects.toThrow("has not said yes to a date")
    })

    it("makes the lead Date set again on a new yes after Went well, and still counts the first date", async () => {
      const id = await t.chat([["out", "Drink?"], ["in", "Yes!"]], { ...yes, dateAt: new Date(T0.getTime() - 4 * HOUR), notesReadThrough: 2 })
      await setDateOutcome(t.account, id, "well", t.db, t.clock)
      await t.message(id, "out", "Again next week?", 3)
      await t.message(id, "in", "I'd love to", 4)
      await t.db.update(dateMatches).set({ messagesFromThem: 2, messagesFromUs: 2 }).where(eq(dateMatches.id, id))
      t.notes.push({ ...NO_NOTES, memberOffered: true, dateAccepted: true, acceptedLine: "I'd love to" })
      t.answers.push(draft("Perfect"))
      await t.pass()
      expect(await lead(id)).toMatchObject({ status: "date" })
      expect(await t.matchRow(id)).toMatchObject({ dateOutcome: null, dateAt: null })
      expect((await scoreBands([t.account.id], t.db)).find((band) => band.from === 80)?.datesWell).toBe(1)
    })
  })

  describe("part 2, free evenings and usual places", () => {
    it("offers the next two free evenings and the place once they said yes, and automate leaves that draft alone", async () => {
      // Thursday is 4 and Saturday 6. T0 is a Thursday, and today is never offered.
      await t.settings({ freeEvenings: [4, 6], usualPlaces: ["Bar Lucca", "Snakes & Lattes"], automate: true, replyDelayMin: 10, replyDelayMax: 10 })
      const id = await t.chat([["out", "A drink sometime?"], ["in", "Yes please"]], { ...yes, notesReadThrough: 2 })
      t.answers.push(draft("Saturday or Thursday at Bar Lucca?"))
      await t.pass()
      expect(t.drafts()[0].text).toContain("Saturday")
      expect(t.drafts()[0].text).toContain("Thursday")
      expect(t.drafts()[0].text).toContain("Bar Lucca")
      expect(t.drafts()[0].text).not.toContain("Snakes")
      expect(await t.matchRow(id)).toMatchObject({ draftNamesDay: true, draftSendAt: null })
      expect((await loadMatchDetail(t.account, id, t.db, t.clock)).draftHeld).toBe(true)
      await t.pass(2 * HOUR)
      expect(await t.walks("send-message")).toHaveLength(0)
    })

    it("offers nothing before a yes, and nothing with both rows empty", async () => {
      await t.settings({ freeEvenings: [4, 6], usualPlaces: ["Bar Lucca"] })
      const early = await t.chat([["in", "Hey you"]], { notesReadThrough: 1 })
      t.answers.push(draft("Hey"))
      await draftReply(early, t.db, t.clock, deps())
      expect(t.drafts()[0].text).not.toContain("Bar Lucca")
      await t.settings()
      const agreed = await t.chat([["out", "Drink?"], ["in", "Yes"]], { ...yes, notesReadThrough: 2 })
      t.answers.push(draft("Great"))
      await draftReply(agreed, t.db, t.clock, deps())
      expect(t.drafts()[1].text).not.toMatch(/saturday|thursday/i)
      expect(await t.matchRow(agreed)).toMatchObject({ draftNamesDay: false })
    })

    it("says Set the time once they answer the evenings, and offers no second time", async () => {
      await t.settings({ freeEvenings: [4, 6] })
      const id = await t.chat([["out", "A drink sometime?"], ["in", "Yes please"], ["out", "Saturday or Thursday?"], ["in", "Thursday works"]], {
        ...yes,
        eveningsOfferedAt: new Date(T0.getTime() - HOUR),
        notesReadThrough: 4,
      })
      await t.db.update(dateMessages).set({ namesDay: true }).where(eq(dateMessages.text, "Saturday or Thursday?"))
      expect(await needsOf(id)).toBe("time")
      t.answers.push(draft("Lovely, see you then"))
      await draftReply(id, t.db, t.clock, deps())
      expect(t.drafts()[0].text).not.toContain("Saturday and Thursday")
      await setDatePlan(t.account, id, { dateAt: new Date(T0.getTime() + 7 * DAY), place: "" }, t.db, t.clock)
      expect(await needsOf(id)).not.toBe("time")
    })
  })

  describe("parts 3 and 4, the morning of the date", () => {
    const evening = new Date("2099-01-02T19:30:00Z")

    it("is due at 9:00 on the day, or 18:00 the day before for a date before 11:00", () => {
      expect(confirmDueAt(evening, "UTC").toISOString()).toBe("2099-01-02T09:00:00.000Z")
      expect(confirmDueAt(new Date("2099-01-02T10:30:00Z"), "UTC").toISOString()).toBe("2099-01-01T18:00:00.000Z")
      // 19:30 in Toronto is the next day in UTC.
      expect(confirmDueAt(new Date("2099-01-03T00:30:00Z"), "America/Toronto").toISOString()).toBe("2099-01-02T14:00:00.000Z")
    })

    it("writes one draft and the brief again at 9:00, a second pass writes neither, and automate never sends it", async () => {
      await t.settings({ automate: true, replyDelayMin: 10, replyDelayMax: 10 })
      const id = await t.chat([["out", "Drink?"], ["in", "Yes!"], ["out", "Friday at Bar Raval"], ["in", "I just got a puppy"], ["out", "No way"]], {
        ...yes, dateAt: evening, datePlace: "Bar Raval", briefLines: ["Old one", "Old two", "Old three"], briefMadeAt: new Date(T0.getTime() - HOUR), notesReadThrough: 5,
      })
      t.clock = new Date("2099-01-02T08:59:00Z")
      await t.pass()
      expect(t.drafts()).toHaveLength(0)
      t.answers.push({ lines: ["Has a new puppy", "Likes negronis", "Ask about the climb"] }, draft("Still on for tonight? 7:30 at Bar Raval"))
      t.clock = new Date("2099-01-02T09:00:00Z")
      await t.pass()
      expect(await t.matchRow(id)).toMatchObject({ draftKind: "confirm", draft: "Still on for tonight? 7:30 at Bar Raval", draftNamesDay: true, draftSendAt: null, confirmDay: "2099-01-02" })
      expect((await t.matchRow(id)).briefLines[0]).toBe("Has a new puppy")
      expect(t.drafts()[0].text).toContain("today at 7:30 PM")
      expect(t.drafts()[0].text).toContain("Bar Raval")
      await t.pass(HOUR)
      expect(t.drafts()).toHaveLength(1)
      expect(await t.walks("send-message")).toHaveLength(0)
    })

    it("writes none for a chat that is over, moved to text, flagged or taken over", async () => {
      for (const state of [{ endedAt: T0 }, { movedToTextAt: T0 }, { flaggedReason: "sexual" as const }, { aiOff: true }]) {
        await t.chat([["in", "Yes!"], ["out", "Great"]], { ...yes, dateAt: evening, notesReadThrough: 2, ...state })
      }
      t.clock = new Date("2099-01-02T09:00:00Z")
      await t.pass()
      expect(t.drafts()).toHaveLength(0)
    })

    it("writes another for a date moved to another day", async () => {
      const brief = { lines: ["One", "Two", "Three"] }
      const id = await t.chat([["in", "Yes!"], ["out", "Great"]], { ...yes, dateAt: evening, notesReadThrough: 2, briefLines: brief.lines, briefMadeAt: T0 })
      t.answers.push(brief, draft("Still on for tonight?"))
      t.clock = new Date("2099-01-02T09:00:00Z")
      await t.pass()
      await setDatePlan(t.account, id, { dateAt: new Date("2099-01-04T19:30:00Z"), place: "" }, t.db, t.clock)
      expect((await t.matchRow(id)).draft).toBe("")
      await t.pass()
      expect(t.drafts()).toHaveLength(1)
      t.answers.push(brief, draft("Still on for tonight, Sunday?"))
      t.clock = new Date("2099-01-04T09:00:00Z")
      await t.pass()
      expect(await t.matchRow(id)).toMatchObject({ draft: "Still on for tonight, Sunday?", confirmDay: "2099-01-04" })
    })

    it("keeps the old brief and says why when the call fails", async () => {
      const id = await t.chat([["in", "Yes!"]], { ...yes, briefLines: ["One", "Two", "Three"], briefMadeAt: T0 })
      expect(await makeDateBrief(id, t.db, t.clock, deps(), true)).toMatchObject({ status: "failed" })
      const detail = await loadMatchDetail(t.account, id, t.db, t.clock)
      expect(detail.briefLines).toEqual(["One", "Two", "Three"])
      expect(detail.briefError).not.toBe("")
    })
  })

  it("part 5, tells the AI this app's own two numbers for a date", async () => {
    await t.settings({ dateAfter: 2, dateNowAt: 3 })
    const id = await t.chat([["in", "Hey"]])
    t.answers.push(draft("Hi"))
    await draftReply(id, t.db, t.clock, deps())
    const said = t.drafts()[0].system
    expect(said).toMatch(/\b2\b[^.]*messages/)
    expect(said).toMatch(/\b3\b[^.]*messages|sent 3/)
    await expect(t.settings({ dateAfter: 5, dateNowAt: 3 })).rejects.toThrow()
  })

  describe("part 7, learning from the member's edits", () => {
    it("shows the last five changed drafts, and none with the switch off", async () => {
      const other = await t.chat([])
      for (let index = 1; index <= 7; index += 1) {
        await t.message(other, "out", `My words number ${index}`, index, { draftText: `Draft number ${index}`, sentAt: new Date(T0.getTime() - (10 - index) * MINUTE) })
      }
      await t.message(other, "out", "Call me on 416 555 0199 ok", 8, { draftText: "Call me maybe" })
      await t.message(other, "out", "Sent as it was", 9, { draftText: "Sent as it was" })
      const id = await t.chat([["in", "Hey"]])
      t.answers.push(draft("Hi"))
      await draftReply(id, t.db, t.clock, deps())
      const said = t.drafts()[0].system
      for (const index of [3, 4, 5, 6, 7]) expect(said).toContain(`Draft number ${index}`)
      expect(said).not.toContain("Draft number 2")
      expect(said).not.toContain("Call me maybe")
      await t.settings({ learnFromSends: false })
      t.answers.push(draft("Hi"))
      await draftReply(id, t.db, new Date(t.clock.getTime() + HOUR), deps())
      expect(t.drafts()[1].system).not.toContain("Draft number")
    })
  })

  describe("part 8, words the AI never uses", () => {
    it("asks again for a draft that holds one, and fails when it does it twice", async () => {
      await t.settings({ neverWords: ["haha"] })
      const id = await t.chat([["in", "Hey"]])
      t.answers.push(draft("haha hi there"), draft("Hi there"))
      expect(await draftReply(id, t.db, t.clock, deps())).toMatchObject({ status: "done" })
      expect((await t.matchRow(id)).draft).toBe("Hi there")
      expect(t.drafts()[0].system).toContain("haha")
      t.answers.push(draft("Haha hi"), draft("haha again"))
      expect(await draftReply(id, t.db, new Date(t.clock.getTime() + HOUR), deps(), { notThis: "Hi there" })).toMatchObject({ status: "failed", words: expect.stringContaining('"haha" again') })
    })

    it("looks for whole words, and refuses the 21st line in words", async () => {
      expect(neverWordIn("Hahaha ok", ["haha"])).toBeNull()
      expect(neverWordIn("ok, HAHA!", ["haha"])).toBe("haha")
      const lines = Array.from({ length: 21 }, (_, index) => `word${index}`)
      await expect(saveDatingYou(t.account, { ...DEFAULT_DATING_YOU, neverWords: lines }, t.db, t.clock)).rejects.toThrow(/20/)
    })
  })

  it("part 9, a dropped message stays dropped and the eleventh takes its place", async () => {
    const other = await t.chat([])
    for (let index = 1; index <= 11; index += 1) await t.message(other, "out", `Own words ${index}`, index, { sentAt: new Date(T0.getTime() - (20 - index) * MINUTE) })
    const before = await learnedMessages(t.account, null, t.db)
    expect(before).toHaveLength(10)
    expect(before.map((message) => message.text)).not.toContain("Own words 1")
    await dropLearnedMessage(t.account, before[0].id, t.db)
    const after = await learnedMessages(t.account, null, t.db)
    expect(after.map((message) => message.text)).toContain("Own words 1")
    expect(after.map((message) => message.text)).not.toContain("Own words 11")
    const id = await t.chat([["in", "Hey"]])
    t.answers.push(draft("Hi"))
    await draftReply(id, t.db, t.clock, deps())
    expect(t.drafts()[0].system).not.toContain("Own words 11")
  })

  describe("part 10, openers lean to what works", () => {
    const tally = (sent: number, jokes: number, questions: number) => [
      { style: "joke" as OpenerStyle, sent, replied: jokes },
      { style: "prompt_question" as OpenerStyle, sent, replied: questions },
    ]
    it("leans on 30 at 60 against 30 at 30, and not on 10 of each", () => {
      expect(openerLean(tally(30, 18, 9))).toBe("joke")
      expect(openerLean(tally(10, 6, 3))).toBeNull()
      expect(openerLean(tally(30, 12, 9))).toBeNull()
    })

    it("puts the line in the first message's instructions", async () => {
      const send = async (style: OpenerStyle, replies: number) => {
        for (let index = 0; index < 20; index += 1) {
          const id = await t.chat([])
          await t.message(id, "out", `${style} ${index}`, 1, { openerStyle: style, sentAt: new Date(T0.getTime() - 5 * DAY) })
          if (index < replies) await t.message(id, "in", "Ha, hello", 2, { sentAt: new Date(T0.getTime() - 4 * DAY) })
        }
      }
      await send("joke", 14)
      await send("prompt_question", 4)
      const id = await t.chat([], { theirName: "Maya" })
      t.answers.push(draft("Knock knock", { openerStyle: "joke" }))
      await draftReply(id, t.db, t.clock, deps())
      expect(t.drafts()[0].system).toMatch(/joke/i)
      expect(t.drafts()[0].system).toMatch(/lean|prefer/i)
    })
  })

  describe("part 12, send the ticked drafts", () => {
    it("sends three of five ticked chats, each once, and counts the others", async () => {
      const good = [await t.chat([["in", "a"]], { draft: "One" }), await t.chat([["in", "b"]], { draft: "Two" }), await t.chat([["in", "c"]], { draft: "Three" })]
      const flagged = await t.chat([["in", "d"]], { draft: "Four", flaggedReason: "sexual" })
      const empty = await t.chat([["in", "e"]])
      const ticked = [...good.map((matchId, index) => ({ matchId, text: ["One", "Two", "Three"][index] })), { matchId: flagged, text: "Four" }, { matchId: empty, text: "Nothing" }]
      const answer = await sendTickedDrafts(t.account, ticked, t.db, t.clock)
      expect(answer).toMatchObject({ sent: good, skipped: 2, left: 0 })
      expect(answer.words).toBe("3 sent to the phone, 1 skipped, flagged, 1 skipped, with no draft waiting.")
      expect(await t.walks("send-message")).toHaveLength(3)
      // A second click finds no drafts left, so nothing goes twice.
      expect((await sendTickedDrafts(t.account, ticked, t.db, t.clock)).sent).toEqual([])
      expect(await t.walks("send-message")).toHaveLength(3)
    })

    it("leaves the rest waiting once the hour's messages are used, and says how many", async () => {
      await t.settings({ messagesPerHour: 2 })
      const ids = [await t.chat([["in", "a"]], { draft: "One" }), await t.chat([["in", "b"]], { draft: "Two" }), await t.chat([["in", "c"]], { draft: "Three" })]
      const answer = await sendTickedDrafts(t.account, ids.map((matchId, index) => ({ matchId, text: ["One", "Two", "Three"][index] })), t.db, t.clock)
      expect(answer.words).toBe("2 sent to the phone, 1 left: 2 messages an hour.")
      // Both go: a message on the list never stands in its own way, or in another's.
      expect((await t.db.select().from(dateMessages).where(eq(dateMessages.direction, "out"))).map((message) => message.status)).toEqual(["sending", "sending"])
      for (let claims = 0; claims < 2; claims += 1) {
        const walk = await claimNextWalk(t.phoneId, t.db, t.clock)
        expect(walk?.kind).toBe("send-message")
        await t.db.update(dateWalks).set({ status: "done" }).where(eq(dateWalks.id, walk!.id))
      }
      expect((await t.matchRow(ids[2])).draft).toBe("Three")
    })

    it("skips a draft that is not the one the confirm showed", async () => {
      const id = await t.chat([["in", "a"]], { draft: "Written since" })
      expect((await sendTickedDrafts(t.account, [{ matchId: id, text: "What the confirm showed" }], t.db, t.clock)).words).toBe("0 sent to the phone, 1 skipped, with a draft that changed since.")
    })
  })

  it("part 13, waits about as long as they take, inside the two numbers", () => {
    const theirs = { replyDelayMin: 10, replyDelayMax: 90, replyPace: "theirs" as const }
    const spread = (ms: number) => Array.from({ length: 40 }, () => replyDelayMs(theirs, ms) / MINUTE)
    for (const wait of spread(30 * MINUTE)) expect(Math.abs(wait - 30)).toBeLessThanOrEqual(10)
    for (const wait of spread(2 * MINUTE)) expect(wait).toBe(10)
    for (const wait of spread(DAY)) expect(wait).toBe(90)
    for (const wait of Array.from({ length: 40 }, () => replyDelayMs(theirs, null) / MINUTE)) {
      expect(wait).toBeGreaterThanOrEqual(10)
      expect(wait).toBeLessThanOrEqual(90)
    }
  })

  describe("part 24, put a lead off", () => {
    it("leaves Waiting on you until 7:00 the next day, and comes back at once when they write", async () => {
      const id = await t.chat([["in", "Hey"]], { draft: "Hi" })
      const records = [{ cardId: (await t.matchRow(id)).profileId, matchId: id }]
      expect(await lead(id)).toMatchObject({ waiting: "draft", canPutOff: true })
      await putLeadOff(t.account, records, true, t.db, t.clock)
      const off = await lead(id)
      expect(off).toMatchObject({ waiting: null, status: "chatting" })
      expect(off.laterUntil?.toISOString()).toBe("2099-01-02T07:00:00.000Z")
      expect(leadGroupCounts([off])).toMatchObject({ waiting: 0, chatting: 1 })
      t.clock = new Date("2099-01-02T07:00:00Z")
      expect(await needsOf(id)).toBe("draft")
      await putLeadOff(t.account, records, true, t.db, t.clock)
      expect(await needsOf(id)).toBeNull()
      await putLeadOff(t.account, records, false, t.db, t.clock)
      expect(await needsOf(id)).toBe("draft")
    })

    it("refuses a chat flagged as a scam", async () => {
      const id = await t.chat([["in", "Buy crypto"]], { flaggedReason: "scam" })
      expect((await lead(id)).canPutOff).toBe(false)
      await expect(putLeadOff(t.account, [{ cardId: null, matchId: id }], true, t.db, t.clock)).rejects.toThrow("flagged as a scam")
    })
  })

  it("part 25, a star is kept on the card and the chat, and taken off both", async () => {
    const id = await t.chat([["in", "Hey"]])
    const records = [{ cardId: (await t.matchRow(id)).profileId, matchId: id }]
    await starLead(t.account, records, true, t.db, t.clock)
    expect((await lead(id)).starred).toBe(true)
    await starLead(t.account, records, false, t.db, t.clock)
    expect((await lead(id)).starred).toBe(false)
  })

  it("part 26, says what came while the member was away, once", async () => {
    expect(await lookedNow(t.account, t.db, T0)).toEqual({ away: false, news: null })
    const later = new Date(T0.getTime() + HOUR)
    t.clock = new Date(T0.getTime() + 40 * MINUTE)
    await t.chat([["in", "Hey"]], { matchedAt: t.clock })
    expect(await lookedNow(t.account, t.db, later)).toEqual({ away: true, news: { since: T0, matches: 1, replies: 1, dates: 0 } })
    expect(await lookedNow(t.account, t.db, new Date(later.getTime() + 5 * MINUTE))).toEqual({ away: false, news: null })
    expect(await lookedNow(t.account, t.db, new Date(later.getTime() + 2 * HOUR))).toEqual({ away: true, news: null })
  })
})
