import { eq } from "drizzle-orm"
import { describe, expect, it, vi } from "vitest"

vi.mock("@/server/media/storage", () => ({
  R2StorageNotConfiguredError: class extends Error {},
  uploadToR2: vi.fn(async () => {}),
  getFromR2: vi.fn(async () => ({ Body: undefined })),
  deleteFromR2: vi.fn(async () => {}),
}))

import { mapLink } from "@/lib/dating/chat-words"
import { DEFAULT_DATING_YOU } from "@/lib/dating/settings"
import { dateMatches } from "@/server/tinder/schema"

import { draftReply } from "./ai"
import { setDatePlan } from "./chats"
import { setDateOutcome, yesLetsMeet } from "./dates"
import { DAY, datingTest, draft, HOUR, NO_NOTES, T0 } from "./fixtures/dating-test"
import { saveDatingYou } from "./settings"

/**
 * What the AI starts by itself, and what it notices about a date (task
 * "features/12", parts 36 to 53). T0 is a Thursday at noon.
 */
describe("what the AI starts, and dates", () => {
  const t = datingTest()
  const deps = () => ({ ask: t.ask })
  const yes = { dateAcceptedAt: new Date(T0.getTime() - 9 * DAY), dateProposedAt: new Date(T0.getTime() - 10 * DAY) }
  const you = (change: Partial<typeof DEFAULT_DATING_YOU>) => saveDatingYou(t.account, { ...DEFAULT_DATING_YOU, aboutMe: "I'm a designer.", lookingFor: "Someone outdoorsy who reads", ...change }, t.db, t.clock)
  const lastDraft = () => t.drafts().at(-1)!

  it("part 38, asks how the interview went the day after, once", async () => {
    const id = await t.chat([["in", "Interview tomorrow!", 1], ["out", "Good luck", 1]], { notesReadThrough: 2, comingUp: [{ id: "one", what: "interview", day: "2098-12-31", asked: false }] })
    t.answers.push(draft("How did the interview go?"))
    await t.pass()
    expect(await t.matchRow(id)).toMatchObject({ draft: "How did the interview go?", draftKind: "event", comingUp: [{ what: "interview", asked: true }] })
    await t.db.update(dateMatches).set({ draft: "" }).where(eq(dateMatches.id, id))
    await t.pass()
    expect(t.drafts()).toHaveLength(1)
  })

  it("part 45, a question to meet names no day until the member says yes", async () => {
    const id = await t.chat([["out", "Hi"], ["in", "Do you want to get coffee this week?"]])
    t.notes.push({ ...NO_NOTES, suggestedMeeting: true, suggestedMeetingLine: "Do you want to get coffee this week?" })
    t.answers.push(draft("I'd like that"))
    await t.pass()
    expect(await t.matchRow(id)).toMatchObject({ dateAcceptedAt: null, askedOutLine: "Do you want to get coffee this week?", draft: "I'd like that" })
    await yesLetsMeet(t.account, id, t.db, t.clock)
    const row = await t.matchRow(id)
    expect(row.dateAcceptedAt).not.toBeNull()
    expect(row.askedOutAt).toBeNull()
  })

  it("part 46, a lead who wants another day has the old time's draft dropped and gets no new one agreed", async () => {
    const id = await t.chat([["out", "Drink?"], ["in", "Yes!"]], { ...yes, dateAt: new Date(T0.getTime() + DAY), notesReadThrough: 2, draft: "Still on for tomorrow?", draftKind: "confirm", draftMadeAt: T0 })
    await t.message(id, "in", "I can't make Friday, another day?", 3)
    await t.db.update(dateMatches).set({ messagesFromThem: 2 }).where(eq(dateMatches.id, id))
    t.notes.push({ ...NO_NOTES, wantsOtherDay: true, wantsOtherDayLine: "I can't make Friday, another day?" })
    t.answers.push(draft("No problem at all"))
    await t.pass()
    const row = await t.matchRow(id)
    expect(row.otherDayAt).not.toBeNull()
    expect(row.draft).not.toContain("Still on")
    expect(row.dateAt).toEqual(new Date(T0.getTime() + DAY))
  })

  it("part 47, one light message before a date four days off, and only one", async () => {
    const id = await t.chat([["in", "Yes!", 4], ["out", "Great", 3]], { ...yes, dateAt: new Date(T0.getTime() + 4 * DAY), notesReadThrough: 2 })
    t.answers.push(draft("Been craving that ramen place"))
    await t.pass()
    expect(await t.matchRow(id)).toMatchObject({ draftKind: "warm", warmDay: "2099-01-05" })
    await t.db.update(dateMatches).set({ draft: "" }).where(eq(dateMatches.id, id))
    await t.pass()
    expect(t.drafts()).toHaveLength(1)
  })

  it("part 48, never offers an evening that is taken or was offered to somebody else, and gives the AI every place to pick from", async () => {
    await you({ freeEvenings: [5, 6, 0], usualPlaces: ["Bar Lucca, wine, quiet", "Snakes & Lattes, board games"] })
    await t.chat([["in", "Yes!"]], { ...yes, theirName: "Ava", dateAt: new Date("2099-01-02T19:00:00Z"), notesReadThrough: 1 })
    const other = await t.chat([["in", "Sure"]], { ...yes, theirName: "Mia", eveningsOfferedAt: T0, notesReadThrough: 1 })
    await t.message(other, "out", "Saturday at Bar Lucca?", 2, { namesDay: true, sentAt: new Date(T0.getTime() + 1) })
    const id = await t.chat([["out", "Drink?"], ["in", "Yes!"]], { ...yes, notesReadThrough: 2 })
    t.answers.push(draft("Sunday at Bar Lucca?"))
    await draftReply(id, t.db, t.clock, deps())
    const { text } = lastDraft()
    expect(text).toContain("Sunday")
    expect(text).not.toContain("these evenings: Friday")
    expect(text).not.toContain("Saturday or")
    expect(text).toContain("Bar Lucca (wine, quiet)")
    expect(text).toContain("Snakes & Lattes (board games)")
    expect((await t.matchRow(id)).draftNamesDay).toBe(true)
  })

  it("part 49, a good date gets one message that waits for Send, unless somebody wrote since", async () => {
    const dateAt = new Date(T0.getTime() - 5 * HOUR)
    const quiet = await t.chat([["in", "Yes!", 1], ["out", "See you", 1]], { ...yes, dateAt, notesReadThrough: 2 })
    const wrote = await t.chat([["in", "Yes!", 1], ["out", "Home safe?", 0]], { ...yes, theirName: "Ava", dateAt, notesReadThrough: 2 })
    await setDateOutcome(t.account, quiet, "well", "Sister is getting married in May", t.db, t.clock)
    await setDateOutcome(t.account, wrote, "well", "", t.db, t.clock)
    t.answers.push(draft("I had a great time"))
    await t.pass()
    expect(await t.matchRow(quiet)).toMatchObject({ draft: "I had a great time", draftKind: "after", draftSendAt: null })
    // Part 53: what the member noted in person is told to the AI.
    expect(lastDraft().text).toContain("Sister is getting married in May")
    expect((await t.matchRow(wrote)).draft).toBe("")
  })

  it("part 49, suggests a second date three days on, once, and not with the week full", async () => {
    const id = await t.chat([["out", "I had a great time", 3]], { ...yes, dateAt: new Date(T0.getTime() - 4 * DAY), dateOutcome: "well", dateOutcomeAt: new Date(T0.getTime() - 3 * DAY - HOUR), afterDateAt: new Date(T0.getTime() - 3 * DAY), nudgedAt: T0 })
    const ahead = { ...yes, notesReadThrough: 1, briefMadeAt: T0, dateAt: new Date(T0.getTime() + 2 * DAY) }
    await t.chat([["in", "Yes!"]], { ...ahead, theirName: "Ava", aiOff: true })
    await you({ datesPerWeek: 1 })
    await t.pass()
    expect((await t.matchRow(id)).draft).toBe("")
    await you({ datesPerWeek: null })
    t.answers.push(draft("Round two?"))
    await t.pass()
    expect(await t.matchRow(id)).toMatchObject({ draft: "Round two?", draftKind: "second" })
  })

  it("part 51, the draft that confirms a date ends with the map in a chat app and never on Tinder", async () => {
    const dateAt = new Date(T0.getTime() + 7 * HOUR)
    const planned = { ...yes, dateAt, datePlace: "Bar Lucca", notesReadThrough: 2 }
    const onTinder = await t.chat([["out", "Drink?"], ["in", "Yes!"]], planned)
    const moved = await t.chat([["out", "Drink?", 2], ["in", "Yes!", 2]], { ...planned, theirName: "Ava" })
    await t.chatIn(moved, await t.chatApp("whatsapp"), [["in", "See you tonight?"]], { notesReadThrough: 1 })
    for (const id of [onTinder, moved]) {
      t.answers.push(draft("See you at 7 at Bar Lucca"))
      await draftReply(id, t.db, t.clock, deps(), { mode: "confirm" })
    }
    expect((await t.matchRow(onTinder)).draft).not.toContain("http")
    expect((await t.matchRow(moved)).draft).toContain(mapLink("Bar Lucca"))
  })

  it("part 46, a new time clears the wish for another day", async () => {
    const id = await t.chat([["in", "Yes!"]], { ...yes, dateAt: new Date(T0.getTime() + DAY), otherDayAt: T0, otherDayLine: "another day?" })
    await setDatePlan(t.account, id, { dateAt: new Date(T0.getTime() + 3 * DAY), place: "Bar Lucca" }, t.db, t.clock)
    expect(await t.matchRow(id)).toMatchObject({ otherDayAt: null, otherDayLine: "" })
  })
})
