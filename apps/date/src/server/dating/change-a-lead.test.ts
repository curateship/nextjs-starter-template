import { eq } from "drizzle-orm"
import { describe, expect, it, vi } from "vitest"

vi.mock("@/server/media/storage", () => ({
  R2StorageNotConfiguredError: class extends Error {},
  uploadToR2: vi.fn(async () => {}),
  getFromR2: vi.fn(async () => ({ Body: undefined })),
  deleteFromR2: vi.fn(async () => {}),
}))

import { dateChats, dateMatches } from "@/server/tinder/schema"

import { draftReply, readChatNotes } from "./ai"
import { markOver, setDatePlan, setNotOver } from "./chats"
import { loadDashboard } from "./dashboard"
import { setDateWithYes } from "./date-with-yes"
import { setDateOutcome } from "./dates"
import { loadMatchDetail } from "./lead-detail"
import { DAY, datingTest, draft, HOUR, NO_NOTES, T0 } from "./fixtures/dating-test"
import { nameLead, scoreLead } from "./lead-marks"
import { moveAfterYes } from "./moves"

/** Part 61 of task "Polish/01": a lead changed right in the table. */
describe("a lead changed in the table", () => {
  const t = datingTest()
  const deps = () => ({ ask: t.ask })
  const lead = async (matchId: string) => (await loadDashboard(t.account, t.db, t.clock)).leads.find((item) => item.matchId === matchId)!
  const soon = { dateAt: new Date(T0.getTime() + 2 * DAY), place: "Bar Raval" }

  describe("their name and score", () => {
    it("keeps the member's own beside the app's, on the card and the chat, and goes back to the app's when emptied", async () => {
      const cardId = await t.card({ name: "Vera", aiScore: 82 })
      const id = await t.chat([["in", "Hi"]], { profileId: cardId, theirName: "Vera" })
      const records = [{ cardId, matchId: id }]
      await nameLead(t.account, records, "  Vera   from the gym ", t.db, t.clock)
      await scoreLead(t.account, records, 30, t.db, t.clock)
      expect(await lead(id)).toMatchObject({ name: "Vera from the gym", nameOnApp: "Vera", score: 30, aiScore: 82 })
      // What the phone finds the chat by, and what the AI learns from, are never written.
      expect(await t.matchRow(id)).toMatchObject({ theirName: "Vera", ownName: "Vera from the gym", ownScore: 30 })
      expect(await t.cardRow(cardId)).toMatchObject({ name: "Vera", aiScore: 82, ownName: "Vera from the gym", ownScore: 30 })

      await nameLead(t.account, records, " ", t.db, t.clock)
      await scoreLead(t.account, records, null, t.db, t.clock)
      expect(await lead(id)).toMatchObject({ name: "Vera", score: 82, ownName: "", ownScore: null })
    })

    it("refuses a score outside 0 to 100, a name too long, and another member's lead", async () => {
      const cardId = await t.card()
      const records = [{ cardId, matchId: null }]
      for (const score of [-1, 101, 7.5]) await expect(scoreLead(t.account, records, score, t.db, t.clock)).rejects.toThrow("0 to 100")
      await expect(nameLead(t.account, records, "x".repeat(121), t.db, t.clock)).rejects.toThrow("under 120")
      await expect(nameLead({ userId: "someone-else", workspaceId: t.workspaceId }, records, "Mine", t.db, t.clock)).rejects.toThrow()
      expect((await t.cardRow(cardId)).ownName).toBe("")
    })
  })

  describe("Over", () => {
    it("is the member's word, drops the draft, and Not over takes it back", async () => {
      const id = await t.chat([["in", "Hi"]], { draft: "Hey", draftKind: "reply" })
      await markOver(t.account, id, t.db, t.clock)
      expect(await lead(id)).toMatchObject({ status: "over", overWhy: "ended-you" })
      expect(await t.matchRow(id)).toMatchObject({ draft: "", endedBy: "member" })
      expect(await loadMatchDetail(t.account, id, t.db, t.clock)).toMatchObject({ endedByMember: true })
      expect(await draftReply(id, t.db, t.clock, deps())).toMatchObject({ status: "skipped", words: expect.stringContaining("You marked this as over") })
      await setNotOver(t.account, id, t.db, t.clock)
      expect(await lead(id)).toMatchObject({ status: "chatting", overWhy: null })
      expect((await t.matchRow(id)).endedBy).toBeNull()
    })

    it("is the AI's when the AI reads the chat as over", async () => {
      const id = await t.chat([["in", "I met someone, sorry"]], { notesReadThrough: 1 })
      t.answers.push({ kind: "ended", text: "", question: "", flag: "none", proposesDate: false, endedLine: "I met someone, sorry" })
      await draftReply(id, t.db, t.clock, deps())
      expect(await lead(id)).toMatchObject({ overWhy: "ended" })
    })
  })

  describe("Date set", () => {
    it("saves the yes and the day together, drops the draft, and moves nobody to another app", async () => {
      await t.chatApp("whatsapp")
      const id = await t.chat([["in", "Call me, +1 416 555 0134"]], { draft: "Hey", draftKind: "reply", theirNumber: "+14165550134", notesReadThrough: 1 })
      await expect(setDatePlan(t.account, id, soon, t.db, t.clock)).rejects.toThrow("has not said yes")
      await setDateWithYes(t.account, id, soon, t.db, t.clock)
      expect(await lead(id)).toMatchObject({ status: "date", dateAt: soon.dateAt, datePlace: "Bar Raval" })
      const row = await t.matchRow(id)
      expect(row).toMatchObject({ draft: "", yesByHand: true })
      // The background pass asks this again after every read of the chat.
      expect(await moveAfterYes(row, t.db, t.clock)).toBe(false)
      expect(await t.db.select().from(dateChats).where(eq(dateChats.matchId, id))).toHaveLength(0)
      expect((await lead(id)).waiting).not.toBe("ask-move")
    })

    it("offers no move in a draft on a yes by hand, and still asks the member when they want to move", async () => {
      await t.chatApp("whatsapp", { giveAddress: "+14165550100" })
      await t.settings({ moveAtScore: 50 })
      const id = await t.chat([["out", "Hey"], ["in", "Nice"]], { notesReadThrough: 2 })
      await setDateWithYes(t.account, id, soon, t.db, t.clock)
      t.answers.push(draft("See you there"))
      await draftReply(id, t.db, t.clock, deps())
      expect(t.drafts().at(-1)?.text).not.toContain("+14165550100")
      for (let at = 3; at < 9; at += 1) await t.message(id, at % 2 ? "out" : "in", `Line ${at}`, at)
      await t.message(id, "in", "Are you on WhatsApp?", 9)
      t.notes.push({ ...NO_NOTES, wantsToMove: true, wantsToMoveLine: "Are you on WhatsApp?" })
      await readChatNotes(id, t.db, t.clock, deps())
      expect((await t.matchRow(id)).wantsMoveAt).not.toBeNull()
    })

    it("is their own yes again once they say it in the chat, with the day kept", async () => {
      const id = await t.chat([["out", "Hey"], ["in", "Nice"]], { notesReadThrough: 2 })
      await setDateWithYes(t.account, id, soon, t.db, t.clock)
      await t.message(id, "out", "Saturday then?", 3)
      await t.message(id, "in", "Yes, I'd love to", 4)
      t.notes.push({ ...NO_NOTES, memberOffered: true, dateAccepted: true, acceptedLine: "Yes, I'd love to" })
      await readChatNotes(id, t.db, t.clock, deps())
      expect(await t.matchRow(id)).toMatchObject({ yesByHand: false, dateAt: soon.dateAt, datePlace: "Bar Raval" })
    })

    it("is Yes, let's meet when they asked the member out, move and all", async () => {
      await t.chatApp("whatsapp")
      const id = await t.chat([["in", "Drink on Friday? +1 416 555 0134"]], { askedOutAt: T0, askedOutLine: "Drink on Friday?", theirNumber: "+14165550134", notesReadThrough: 1 })
      t.clock = new Date(T0.getTime() + HOUR)
      await setDateWithYes(t.account, id, soon, t.db, t.clock)
      expect(await t.matchRow(id)).toMatchObject({ yesByHand: false, dateAcceptedLine: "Drink on Friday?", askedOutAt: null, dateAt: soon.dateAt })
      expect(await t.db.select().from(dateChats).where(eq(dateChats.matchId, id))).toHaveLength(1)
    })

    it("starts the next date after one that went well, and after one that never happened", async () => {
      const yes = { dateAcceptedAt: new Date(T0.getTime() - DAY), dateAt: new Date(T0.getTime() - 4 * HOUR) }
      const well = await t.chat([["in", "Yes!"]], yes)
      const missed = await t.chat([["in", "Yes!"]], yes)
      await setDateOutcome(t.account, well, "well", "", t.db, t.clock)
      await setDateOutcome(t.account, missed, "missed", "", t.db, t.clock)
      for (const id of [well, missed]) {
        await setDateWithYes(t.account, id, soon, t.db, t.clock)
        expect(await lead(id)).toMatchObject({ status: "date", dateAt: soon.dateAt })
      }
      expect((await t.matchRow(well)).earlierDatesWell).toBe(1)
      expect((await t.matchRow(missed)).earlierDatesWell).toBe(0)
    })

    it("keeps nothing when the plan is wrong or the chat is over", async () => {
      const id = await t.chat([["in", "Hi"]], { draft: "Hey" })
      await expect(setDateWithYes(t.account, id, { dateAt: null, place: "" }, t.db, t.clock)).rejects.toThrow("Pick the day")
      await expect(setDateWithYes(t.account, id, { ...soon, place: "x".repeat(301) }, t.db, t.clock)).rejects.toThrow("under 300")
      await markOver(t.account, id, t.db, t.clock)
      await expect(setDateWithYes(t.account, id, soon, t.db, t.clock)).rejects.toThrow("is over")
      expect((await t.db.select().from(dateMatches).where(eq(dateMatches.id, id)))[0]).toMatchObject({ dateAcceptedAt: null, dateAt: null })
    })
  })
})
