import { and, eq } from "drizzle-orm"
import sharp from "sharp"
import { describe, expect, it, vi } from "vitest"

const stored = vi.hoisted(() => new Map<string, Buffer>())
// Swiping starts on the hour here, with no breaks. When it does is `swiping-times.test.ts`'s to test.
vi.mock("@/server/dating/draw", () => import("@/server/dating/fixtures/no-draw"))
vi.mock("@/server/media/storage", () => ({
  R2StorageNotConfiguredError: class extends Error {},
  uploadToR2: vi.fn(async (key: string, body: Buffer) => void stored.set(key, body)),
  getFromR2: vi.fn(async (key: string) => ({ Body: { transformToByteArray: async () => stored.get(key) } })),
  deleteFromR2: vi.fn(async (key: string) => void stored.delete(key)),
}))

import { REACTION_ON_ITS_WAY, type ChatApp } from "@/lib/dating/options"
import { DEFAULT_CHAT_RULES } from "@/lib/dating/settings"
import { uuid } from "@/server/auth/security"
import { datePhones, datePictures } from "@/server/phone/schema"
import { cancelAppWalks, claimNextWalk, queueWalk } from "@/server/tinder/jobs"
import { recentMessages } from "@/server/tinder/limits"
import { dateChats, dateForgotten, dateMatches, dateMessages, dateProfiles, dateSamePeople, dateStrangers, dateWalks } from "@/server/tinder/schema"
import { addToConversation, endDatingChat, saveChatList } from "@/server/tinder/store"

import { deleteApp, setAppPaused, setEverythingPaused, type ChatAccount } from "./accounts"
import { draftReply, readChatNotes } from "./ai"
import { setDateOutcome } from "./dates"
import { datingTest, DAY, draft, HOUR, MINUTE, NO_NOTES, T0 } from "./fixtures/dating-test"
import { forgetPerson, forgottenToo } from "./forget-person"
import { afterTheMove } from "./insights"
import { pairOf } from "./same-people"
import { dailyTally, loadDashboard } from "./dashboard"
import { strangerViews } from "./lead-chats"
import { loadMatchDetail } from "./lead-detail"
import { addLead, backOnDatingApp, blockInChatApp, chatsToRead, expectedIn, hasTheirName, itsThem, joinStranger, likeliest, moveAfterYes, moveTo, notALead, setUpChatApp, startNow, stayOnDatingApp, testChatApp } from "./moves"
import { heard, listenFor, photoToShare } from "./phone-side"
import { replyPlace } from "./places"
import { addSamplesToApps, removeSamples } from "./samples"
import { searchMessages } from "./search-messages"
import { sendFromMember, sendWaiting, sendWaitingNow, takeBackWaiting, UNDO_MS } from "./send"
import { starLead } from "./lead-marks"
import { dateAccounts } from "./schema"
import { monthMatchCost } from "./spend"
import { readDatingRules, readMemberSettings, saveDatingRules, saveMoving } from "./settings"

/**
 * Chats outside the dating app (task "features/12"): the rules where a mistake
 * would reach a real person. The walks themselves are tested on pretend
 * screens in `src/server/chat-apps/walks.test.ts`.
 */

const NOOR = "+14165550134"
const AUTO = { automate: true, replyDelayMin: 5, replyDelayMax: 5, quietStart: 0, quietEnd: 0 }

describe("chats outside the dating app", () => {
  const t = datingTest()

  /** A lead who moved to WhatsApp and wrote there last. */
  async function moved(app: ChatAccount, theirName = "Noor", overrides: Partial<typeof dateMatches.$inferInsert> = {}) {
    const id = await t.chat([["out", "Hi", 3], ["in", "Hello", 2]], { theirName, theirNumber: NOOR, notesReadThrough: 2, ...overrides })
    const chatId = await t.chatIn(id, app, [["out", "Hey, it's Tyler", 1], ["in", "Hey you", 0]], { notesReadThrough: 2, startedAt: new Date(t.clock.getTime() - DAY) })
    return { id, chatId }
  }
  const outs = async (matchId: string) => (await t.db.select().from(dateMessages).where(and(eq(dateMessages.matchId, matchId), eq(dateMessages.direction, "out")))).sort((a, b) => a.position - b.position)
  const chatRow = async (id: string) => (await t.db.select().from(dateChats).where(eq(dateChats.id, id)))[0]
  const done = (walkId: string) => t.db.update(dateWalks).set({ status: "done" }).where(eq(dateWalks.id, walkId))
  /** They wrote in a chat, and Date read it now. */
  const theyWrite = (matchId: string, chatId: string | null, before: string, text: string) =>
    addToConversation(matchId, [{ direction: "in", text: before, kind: "text", box: { x: 0, y: 0, w: 1, h: 1 } }, { direction: "in", text, kind: "text", box: { x: 0, y: 0, w: 1, h: 1 } }] as never, t.db, t.clock, chatId)

  describe("part 2, chat apps are not dating apps", () => {
    const drafts = async (id: string) => {
      t.answers.push(draft("Hey back"))
      await t.pass()
      return (await t.matchRow(id)).draft
    }

    it("drafts on WhatsApp while Tinder is paused, stopped on a screen, or unmatched by either side", async () => {
      const whatsapp = await t.chatApp()
      const names = ["Paused", "Stopped", "Unmatched by them", "Unmatched by the member"]
      const change: Record<string, (id: string) => Promise<unknown>> = {
        Paused: () => setAppPaused(t.account, true, t.db, t.clock),
        Stopped: async () => {
          await setAppPaused(t.account, false, t.db, t.clock)
          await t.db.update(dateAccounts).set({ stoppedReason: "verification" }).where(eq(dateAccounts.id, t.account.id))
        },
        "Unmatched by them": (id) => endDatingChat(id, "them", t.db, t.clock),
        "Unmatched by the member": (id) => endDatingChat(id, "member", t.db, t.clock),
      }
      for (const name of names) {
        const { id, chatId } = await moved(whatsapp, name)
        await change[name](id)
        expect(await drafts(id), name).toBe("Hey back")
        expect((await t.matchRow(id)).draftChatId).toBe(chatId)
      }
    })

    it("keeps a moved lead, their photos and words when Tinder is deleted, and still drafts there", async () => {
      const whatsapp = await t.chatApp()
      const { id, chatId } = await moved(whatsapp)
      const stays = await t.chat([["in", "Only on Tinder"]], { notesReadThrough: 1 })
      await deleteApp(t.account, t.db)
      expect(await t.matchRow(stays)).toBeUndefined()
      expect(await t.matchRow(id)).toMatchObject({ accountId: whatsapp.id, fromApp: "tinder" })
      expect(await t.db.select().from(dateMessages).where(eq(dateMessages.matchId, id))).toHaveLength(4)
      expect(await drafts(id)).toBe("Hey back")
      expect((await t.matchRow(id)).draftChatId).toBe(chatId)
    })

    it("writes nothing anywhere while everything is paused", async () => {
      const { id } = await moved(await t.chatApp())
      await setEverythingPaused(t.account, true, t.db, t.clock)
      await t.pass()
      expect(t.asked).toEqual([])
      expect((await t.matchRow(id)).draft).toBe("")
    })
  })

  describe("part 7, Move to", () => {
    it("opens one chat for one number, whoever asks for it", async () => {
      const whatsapp = await t.chatApp("whatsapp", { giveAddress: "+14165550100" })
      await moved(whatsapp, "Ava")
      const words = `Ava is on your list with ${NOOR} on WhatsApp already.`
      const noor = await t.chat([["in", "Hello"]], { notesReadThrough: 1 })
      await expect(moveTo(t.account, noor, "whatsapp", NOOR, t.db, t.clock)).rejects.toThrow(words)
      await expect(addLead(t.account, { name: "Noor", app: "whatsapp", address: NOOR, about: "" }, t.db, t.clock)).rejects.toThrow(words)
      await t.db.insert(dateStrangers).values({ id: "stranger", accountId: whatsapp.id, userId: t.userId, workspaceId: t.workspaceId, senderMark: "mark", sender: "~Noor", words: "Hi", createdAt: t.clock })
      await expect(joinStranger(t.account, "stranger", noor, NOOR, t.db, t.clock)).rejects.toThrow(words)
      // A yes with that number moves nobody by itself either.
      const yes = await t.chat([["out", "Coffee?"], ["in", "Yes! 416 555 0134"]], { theirName: "Bea", theirNumber: NOOR, dateProposedAt: T0, dateAcceptedAt: new Date(t.clock.getTime() + HOUR), notesReadThrough: 2 })
      expect(await moveAfterYes(await t.matchRow(yes), t.db, new Date(t.clock.getTime() + HOUR))).toBe(false)
      expect(await t.db.select().from(dateChats)).toHaveLength(1)
    })

    it("brings a lead who was over back: the phone reads them there and the AI writes, but not after No spark", async () => {
      const whatsapp = await t.chatApp()
      const over: Record<string, Partial<typeof dateMatches.$inferInsert>> = {
        Ended: { endedAt: T0, endedLine: "Not looking any more" },
        "Moved to text": { movedToTextAt: T0 },
        Unmatched: { unmatchedAt: T0, unmatchedBy: "them" },
      }
      let number = 10
      for (const [name, values] of Object.entries(over)) {
        const id = await t.chat([["in", "Hello", 1]], { theirName: name, notesReadThrough: 1, ...values })
        number += 1
        await moveTo(t.account, id, "whatsapp", `+141655501${number}`, t.db, t.clock)
        const [chat] = await t.db.select().from(dateChats).where(eq(dateChats.matchId, id))
        await t.db.update(dateChats).set({ needsRead: true }).where(eq(dateChats.id, chat.id))
        expect((await chatsToRead(whatsapp, null, t.db)).map((each) => each.id), name).toContain(chat.id)
        t.answers.push(draft("Hey, it's Tyler"))
        expect(await draftReply(id, t.db, t.clock, { ask: t.ask }), name).toMatchObject({ status: "done" })
        expect(await t.matchRow(id)).toMatchObject({ endedAt: null, movedToTextAt: null, draft: "Hey, it's Tyler" })
      }
      const noSpark = await t.chat([["in", "Hello"]], { dateAcceptedAt: T0, dateOutcome: "no_spark" })
      await expect(moveTo(t.account, noSpark, "whatsapp", "+14165550199", t.db, t.clock)).rejects.toThrow("no spark with Noor")
    })

    it("opens the chat, drafts the first message there, and goes back with nothing left behind", async () => {
      const whatsapp = await t.chatApp("whatsapp", AUTO)
      const id = await t.chat([["out", "Hi"], ["in", "Hello, I climb"]], { notesReadThrough: 2 })
      await expect(moveTo(t.account, id, "whatsapp", "", t.db, t.clock)).rejects.toThrow("Type Noor's number with its country")
      await moveTo(t.account, id, "whatsapp", "416 555 0134", t.db, t.clock)
      t.answers.push(draft("Hey, it's Tyler from Tinder. Still climbing?"))
      await t.pass()
      const row = await t.matchRow(id)
      expect(row).toMatchObject({ draftKind: "first", movedToTextAt: null, theirNumber: NOOR })
      expect((await chatRow(row.draftChatId!)).address).toBe(NOOR)
      expect(t.drafts()[0].text).toContain("I climb")
      // Part 10: automate is on, and the first message still waits for Send.
      await t.pass(2 * HOUR)
      expect(await t.walksOf(whatsapp, "send-message")).toEqual([])
      await backOnDatingApp(t.account, id, t.db, t.clock)
      expect(await t.db.select().from(dateChats)).toEqual([])
      expect((await t.matchRow(id)).draft).toBe("")
      expect((await replyPlace(await t.matchRow(id), t.db)).chat).toBeNull()
    })

    it("refuses an app that was never tested", async () => {
      await t.chatApp("whatsapp", {}, { testedAt: null })
      const id = await t.chat([["in", "Hello"]], { theirNumber: NOOR })
      await expect(moveTo(t.account, id, "whatsapp", "", t.db, t.clock)).rejects.toThrow("WhatsApp has not been tested")
    })

    it("writes nothing to a lead moved the old way, and Move to brings them back", async () => {
      await t.settings({ automate: true, replyDelayMin: 5, replyDelayMax: 5 })
      await t.chatApp()
      const id = await t.chat([["in", "Hi", 6], ["out", "Hey", 4]], { movedToTextAt: new Date(t.clock.getTime() - 4 * DAY), notesReadThrough: 2, theirNumber: NOOR })
      await t.pass()
      await t.pass(HOUR)
      expect(t.asked).toEqual([])
      expect(await t.walks("send-message")).toEqual([])
      await moveTo(t.account, id, "whatsapp", "", t.db, t.clock)
      expect((await t.matchRow(id)).movedToTextAt).toBeNull()
    })
  })

  describe("part 8, where they wrote last", () => {
    it("answers on Tinder when a moved lead writes there, knowing what was said on WhatsApp", async () => {
      const { id } = await moved(await t.chatApp())
      t.clock = new Date(t.clock.getTime() + HOUR)
      await t.message(id, "in", "Back on here for a sec", 3)
      t.answers.push(draft("Welcome back"))
      await t.pass()
      expect(await t.matchRow(id)).toMatchObject({ draft: "Welcome back", draftChatId: null })
      expect(t.drafts()[0].text).toContain("Hey you")
      expect(t.drafts()[0].text).toContain("WhatsApp")
    })
  })

  describe("Move to a second time", () => {
    /** They wrote on Tinder an hour later, after everything said on WhatsApp. */
    const writesOnTinder = async (id: string, text: string) => {
      t.clock = new Date(t.clock.getTime() + HOUR)
      await t.message(id, "in", text, 3)
      await t.db.update(dateMatches).set({ messagesFromThem: 2, notesReadThrough: 3 }).where(eq(dateMatches.id, id))
      t.clock = new Date(t.clock.getTime() + HOUR)
    }

    it("goes back to WhatsApp after Back on Tinder, with no second hello", async () => {
      const whatsapp = await t.chatApp("whatsapp", AUTO)
      const { id, chatId } = await moved(whatsapp)
      await backOnDatingApp(t.account, id, t.db, t.clock)
      await writesOnTinder(id, "Back here then")
      expect((await replyPlace(await t.matchRow(id), t.db)).chat).toBeNull()
      await moveTo(t.account, id, "whatsapp", "", t.db, t.clock)
      expect((await replyPlace(await t.matchRow(id), t.db)).chat?.id).toBe(chatId)
      t.answers.push(draft("Over here again"))
      await t.pass()
      expect(await t.matchRow(id)).toMatchObject({ draft: "Over here again", draftChatId: chatId })
      expect(t.drafts().at(-1)!.text).not.toContain("the first message to them")
      // Once they write on Tinder after that, it is answered there again.
      t.clock = new Date(t.clock.getTime() + HOUR)
      await t.message(id, "in", "Tinder is easier", 4)
      expect((await replyPlace(await t.matchRow(id), t.db)).chat).not.toBeNull()
      await t.message(id, "out", "Hello again", 9, { chatId })
      expect((await replyPlace(await t.matchRow(id), t.db)).chat).toBeNull()
    })

    it("goes to the new number a lead sent on Tinder", async () => {
      const whatsapp = await t.chatApp("whatsapp", AUTO)
      const { id, chatId } = await moved(whatsapp)
      await writesOnTinder(id, "New number: +1 416 555 0177")
      await moveTo(t.account, id, "whatsapp", "+14165550177", t.db, t.clock)
      expect((await replyPlace(await t.matchRow(id), t.db)).chat).toMatchObject({ id: chatId, address: "+14165550177" })
    })
  })

  describe("parts 9 to 12, numbers and the move", () => {
    const yes = { dateProposedAt: T0, dateAcceptedAt: new Date(T0.getTime() + 1), dateAcceptedLine: "Yes!", eveningsOfferedAt: T0 }

    it("refuses a draft that holds a number nobody typed in Chat apps, and asks again", async () => {
      await t.chatApp("whatsapp", { giveAddress: "+14165550100" })
      const id = await t.chat([["in", "Hello"]], { notesReadThrough: 1 })
      t.answers.push(draft("Text me on 647 555 0199"), draft("Hello yourself"))
      await draftReply(id, t.db, t.clock, { ask: t.ask })
      expect((await t.matchRow(id)).draft).toBe("Hello yourself")
      expect(t.drafts()[1].text).toContain("647 555 0199")
      t.answers.push(draft("Call 647 555 0199"), draft("Or 647 555 0199"))
      const again = await draftReply(id, t.db, t.clock, { ask: t.ask }, { anyTurn: true })
      expect(again).toMatchObject({ status: "failed", words: expect.stringContaining("held a number or username that is not in your settings") })
    })

    it("offers the move after a yes to a lead at 85 and not to one at 75, and gives out no number before a yes", async () => {
      await t.chatApp("whatsapp", { giveAddress: "+14165550100" })
      const [high, low, before] = [await t.card({ aiScore: 85 }), await t.card({ aiScore: 75 }), await t.card({ aiScore: 95 })]
      const lead = (profileId: string, extra = {}) => t.chat([["out", "Drinks?"], ["in", "Yes!"]], { profileId, notesReadThrough: 2, ...extra })
      const [a, b, c] = [await lead(high, yes), await lead(low, yes), await lead(before)]
      for (const id of [a, b, c]) {
        t.answers.push(draft("Great"))
        await draftReply(id, t.db, t.clock, { ask: t.ask })
      }
      const [first, second, third] = t.drafts()
      expect(first.text).toContain("+14165550100")
      expect(second.text).not.toContain("+14165550100")
      expect(third.text).not.toContain("+14165550100")
      // One that offers the move is the member's to send.
      expect((await t.matchRow(a)).draftWaits).toBe(true)
      expect((await t.matchRow(b)).draftWaits).toBe(false)
    })

    it("flags a number at message 2, asks the member about one at message 12, and moves after a yes", async () => {
      const whatsapp = await t.chatApp("whatsapp", AUTO)
      const line = "Text me on +1 416 555 0134"
      const note = { ...NO_NOTES, phoneNumber: "+1 416 555 0134", wantsToMove: true, wantsToMoveLine: line }
      const early = await t.chat([["out", "Hi"], ["in", line]], { notesReadThrough: 1 })
      t.notes.push(note)
      await readChatNotes(early, t.db, t.clock, { ask: t.ask })
      expect(await t.matchRow(early)).toMatchObject({ flaggedReason: "scam", wantsMoveAt: null })

      const talk = Array.from({ length: 11 }, (_, index) => [index % 2 ? "in" : "out", `Line ${index}`] as ["in" | "out", string])
      const late = await t.chat([...talk, ["in", line]], { notesReadThrough: 11 })
      t.notes.push(note)
      await t.pass()
      expect(await t.matchRow(late)).toMatchObject({ flaggedReason: null, wantsMoveLine: line, draft: "" })
      expect((await t.matchRow(late)).wantsMoveAt).not.toBeNull()
      expect(t.drafts()).toEqual([])
      // Stay on Tinder: the AI answers there.
      await stayOnDatingApp(t.account, late, t.db, t.clock)
      t.answers.push(draft("Happy here for now"))
      await t.pass()
      expect(await t.matchRow(late)).toMatchObject({ draft: "Happy here for now", draftChatId: null })

      const agreed = await t.chat([...talk, ["in", line]], { ...yes, notesReadThrough: 11, dateAcceptedAt: new Date(T0.getTime() + MINUTE) })
      t.notes.push(note)
      t.answers.push(draft("Hey, it's Tyler from Tinder"))
      await t.pass()
      const [chat] = await t.db.select().from(dateChats).where(eq(dateChats.matchId, agreed))
      expect(chat).toMatchObject({ app: "whatsapp", address: NOOR, accountId: whatsapp.id })
      expect(await t.matchRow(agreed)).toMatchObject({ draftKind: "first", draftChatId: chat.id, wantsMoveAt: null })
      await t.pass(3 * HOUR)
      expect(await t.walksOf(whatsapp, "send-message")).toEqual([])
    })
  })

  describe("a corrected number", () => {
    it("leaves nothing of the wrong person on the lead, and the contact Date saved for them goes", async () => {
      const whatsapp = await t.chatApp("whatsapp", AUTO)
      await t.db.update(datePhones).set({ can: ["open-link", "contacts"] }).where(eq(datePhones.id, t.phoneId))
      const id = await t.chat([["out", "Hi"], ["in", "Hello, I climb"]], { notesReadThrough: 2 })
      const wrong = await t.chatIn(id, whatsapp, [["out", "Hey, it's Tyler"]], { address: "+14165550199", contactName: "Noor (Tinder)", contactSavedAt: t.clock, shownName: "Bob", lookedUpAt: t.clock })
      await t.db.update(dateMatches).set({ draft: "Hey?", draftChatId: wrong }).where(eq(dateMatches.id, id))
      await moveTo(t.account, id, "whatsapp", NOOR, t.db, t.clock)
      const chats = await t.db.select().from(dateChats)
      expect(chats).toMatchObject([{ address: NOOR, contactName: "", shownName: "", lookedUpAt: null, messagesFromUs: 0 }])
      expect(await t.db.select().from(dateMessages).where(eq(dateMessages.chatId, wrong))).toEqual([])
      expect((await t.walksOf(whatsapp)).map((walk) => [walk.kind, walk.input])).toEqual(expect.arrayContaining([["delete-contact", { name: "Noor (Tinder)" }], ["save-contact", { matchId: id, chatId: chats[0].id }]]))
    })

    it("keeps what a lead said from their old number, and waits for Send on the new one", async () => {
      const whatsapp = await t.chatApp("whatsapp", AUTO)
      const { id, chatId } = await moved(whatsapp)
      t.clock = new Date(t.clock.getTime() + HOUR)
      await moveTo(t.account, id, "whatsapp", "+14165550177", t.db, t.clock)
      expect(await chatRow(chatId)).toMatchObject({ address: "+14165550177", messagesFromThem: 1 })
      t.answers.push(draft("New number, who dis"))
      await t.pass()
      await t.pass(3 * HOUR)
      expect((await t.matchRow(id)).draft).toBe("New number, who dis")
      expect(await t.walksOf(whatsapp, "send-message")).toEqual([])
    })
  })

  describe("part 14, a new number", () => {
    it("asks only about a lead who was given the number, and joins only on the member's word", async () => {
      const whatsapp = await t.chatApp("whatsapp", { giveAddress: "+14165550100" })
      expect(await expectedIn(whatsapp, t.db, t.clock)).toEqual([])
      const given = async (name: string, days: number) => t.chat([["in", "Sure"], ["out", "I'm on +1 416 555 0100", days]], { theirName: name, moveSuggestedAt: new Date(T0.getTime() - days * DAY) })
      const [noor] = [await given("Noor", 3), await given("Ava", 1), await given("Long ago", 15)]
      const expected = await expectedIn(whatsapp, t.db, t.clock)
      expect(expected.map((lead) => lead.theirName)).toEqual(["Ava", "Noor"])
      expect(likeliest("~ Noor", expected)[0].matchId).toBe(noor)
      const stranger = (mark: string) => t.db.insert(dateStrangers).values({ id: mark, userId: t.userId, workspaceId: t.workspaceId, accountId: whatsapp.id, app: "whatsapp", senderMark: mark, sender: "+1 416 555 0134", words: "Hey it's me" } as typeof dateStrangers.$inferInsert)
      await stranger("one")
      await stranger("two")
      await joinStranger(t.account, "one", noor, "", t.db, t.clock)
      expect((await t.db.select().from(dateChats))[0]).toMatchObject({ matchId: noor, address: NOOR, needsRead: true })
      await notALead(t.account, "two", t.db, t.clock)
      const left = await t.db.select().from(dateStrangers)
      expect(left).toHaveLength(1)
      expect(left[0]).toMatchObject({ sender: "", words: "" })
      await expect(joinStranger(t.account, "two", noor, "", t.db, t.clock)).rejects.toThrow("answered already")
    })
  })

  it("part 15, goes to the next app in the order, with the same words waiting for Send again", async () => {
    const whatsapp = await t.chatApp("whatsapp")
    await t.chatApp("text")
    const zalo = await t.chatApp("zalo")
    const id = await t.chat([["in", "Hello"]], { theirNumber: NOOR, notesReadThrough: 1 })
    await moveTo(t.account, id, "whatsapp", "", t.db, t.clock)
    const [first] = await t.db.select().from(dateChats)
    await t.message(id, "out", "Hey, it's Tyler", 1, { chatId: first.id, status: "failed" })
    await t.db.update(dateChats).set({ unreachableAt: t.clock })
    await t.pass()
    const chats = await t.db.select().from(dateChats)
    const next = chats.find((chat) => !chat.leftAt)
    expect(next).toMatchObject({ app: "zalo", accountId: zalo.id })
    expect(await t.matchRow(id)).toMatchObject({ draft: "Hey, it's Tyler", draftKind: "first", draftChatId: next!.id })
    expect(await t.walksOf(whatsapp, "send-message")).toEqual([])
  })

  it("part 18, a lead added by hand has no dating app and is drafted for", async () => {
    await t.chatApp()
    const id = await addLead(t.account, { name: "Mia", app: "whatsapp", address: NOOR, about: "Met at Sam's party" }, t.db, t.clock)
    await expect(addLead(t.account, { name: "Mia again", app: "whatsapp", address: NOOR, about: "" }, t.db, t.clock)).rejects.toThrow("on your list")
    t.answers.push(draft("Hey Mia, it's Tyler"))
    await t.pass()
    expect(await t.matchRow(id)).toMatchObject({ draft: "Hey Mia, it's Tyler", draftKind: "first", fromApp: null })
    expect(t.drafts()[0].text).toContain("Met at Sam's party")
  })

  describe("part 20, never under five minutes", () => {
    it("with 0 saved, and a message that comes at minute 4, sends nothing before minute 9", async () => {
      const whatsapp = await t.chatApp("whatsapp", { ...AUTO, replyDelayMin: 0, replyDelayMax: 0 })
      const { id, chatId } = await moved(whatsapp)
      t.answers.push(draft("First answer"))
      await t.pass(0)
      expect((await t.matchRow(id)).draft).toBe("First answer")
      t.clock = new Date(T0.getTime() + 4 * MINUTE)
      await theyWrite(id, chatId, "Hey you", "One more thing")
      expect((await t.matchRow(id)).draft).toBe("")
      t.answers.push(draft("One answer to both"))
      await t.pass(0)
      for (let minute = 5; minute < 9; minute += 1) {
        await t.pass(MINUTE)
        expect(await t.walksOf(whatsapp, "send-message"), `minute ${minute}`).toEqual([])
      }
      await t.pass(MINUTE)
      expect(await t.walksOf(whatsapp, "send-message")).toHaveLength(1)
      expect((await outs(id)).at(-1)?.text).toBe("One answer to both")
    })

    it("takes the message back when they write while it waits for the phone", async () => {
      const whatsapp = await t.chatApp("whatsapp", AUTO)
      const { id, chatId } = await moved(whatsapp)
      t.answers.push(draft("Too late"))
      await t.pass(0)
      await t.pass(5 * MINUTE)
      // The pass that queued it also handed it to the pretend phone, so the wait is set up here.
      await t.db.update(dateWalks).set({ status: "waiting", finishedAt: null }).where(eq(dateWalks.kind, "send-message"))
      await t.db.update(dateMessages).set({ status: "sending", error: "" }).where(eq(dateMessages.text, "Too late"))
      await theyWrite(id, chatId, "Hey you", "Wait, one thing")
      expect(await claimNextWalk(t.phoneId, t.db, t.clock)).toBeNull()
      expect((await outs(id)).map((message) => message.text)).not.toContain("Too late")
    })
  })

  describe("part 22, silence after a date", () => {
    const onDate = { dateProposedAt: T0, dateAcceptedAt: T0, briefMadeAt: T0, briefDay: "2099-01-01", confirmDay: "2099-01-01" }

    it("writes and sends nothing to that lead until the member says how it went", async () => {
      const whatsapp = await t.chatApp("whatsapp", AUTO)
      const { id, chatId } = await moved(whatsapp, "Noor", { ...onDate, dateAt: new Date(T0.getTime() - HOUR) })
      await theyWrite(id, chatId, "Hey you", "That was fun")
      await t.pass()
      await t.pass(4 * HOUR)
      expect(t.drafts()).toEqual([])
      // A message picked for later is held; the member's own Send still goes.
      await sendFromMember(await t.matchRow(id), "Held one", t.db, t.clock, { chatId, at: new Date(t.clock.getTime() + HOUR) })
      await t.pass(2 * HOUR)
      expect((await outs(id)).find((message) => message.text === "Held one")).toMatchObject({ status: "later" })
      expect((await outs(id)).find((message) => message.text === "Held one")?.heldAt).not.toBeNull()
      await sendFromMember(await t.matchRow(id), "Home safe?", t.db, t.clock, { chatId })
      await t.pass(UNDO_MS)
      expect(await t.walksOf(whatsapp, "send-message")).toHaveLength(1)
      await t.db.delete(dateMessages).where(eq(dateMessages.direction, "out"))
      await setDateOutcome(t.account, id, "well", "", t.db, t.clock)
      t.answers.push(draft("It really was"))
      await t.pass()
      expect((await t.matchRow(id)).draft).toBe("It really was")
    })

    it("sends nothing to anybody else from the date's start until three hours after", async () => {
      const whatsapp = await t.chatApp("whatsapp", AUTO)
      await t.chat([["in", "See you there"]], { ...onDate, theirName: "Ava", dateAt: T0, notesReadThrough: 1 })
      const { id } = await moved(whatsapp)
      t.answers.push(draft("Hey back"))
      await t.pass()
      expect((await t.matchRow(id)).draft).toBe("Hey back")
      await t.pass(2 * HOUR)
      expect(await t.walksOf(whatsapp, "send-message")).toEqual([])
      await t.pass(HOUR)
      expect(await t.walksOf(whatsapp, "send-message")).toHaveLength(1)
    })
  })

  it("part 23, stays quiet until seven the next morning once the member answers on their own phone", async () => {
    const { id, chatId } = await moved(await t.chatApp())
    const box = { x: 0, y: 0, w: 1, h: 1 }
    await addToConversation(id, [{ direction: "in", text: "Hey you", kind: "text", box }, { direction: "out", text: "Typed by hand", kind: "text", box }] as never, t.db, t.clock, chatId)
    expect((await chatRow(chatId)).aiQuietUntil?.toISOString()).toBe("2099-01-02T07:00:00.000Z")
    t.clock = new Date(T0.getTime() + HOUR)
    await addToConversation(id, [{ direction: "out", text: "Typed by hand", kind: "text", box }, { direction: "in", text: "And another", kind: "text", box }] as never, t.db, t.clock, chatId)
    await t.pass()
    expect(t.drafts()).toEqual([])
    await startNow(t.account, id, t.db, t.clock)
    t.answers.push(draft("Back on it"))
    await t.pass()
    expect((await t.matchRow(id)).draft).toBe("Back on it")
  })

  it("part 24 and 25, a starred lead waits for Send, and the best goes first when the hour is nearly full", async () => {
    const whatsapp = await t.chatApp("whatsapp", { ...AUTO, messagesPerHour: 1 })
    const [plain, best, starred] = [await t.card({ aiScore: 60 }), await t.card({ aiScore: 90 }), await t.card({ aiScore: 99 })]
    const leads = [await moved(whatsapp, "Plain", { profileId: plain }), await moved(whatsapp, "Best", { profileId: best }), await moved(whatsapp, "Starred", { profileId: starred })]
    await starLead(t.account, [{ cardId: starred, matchId: leads[2].id }], true, t.db, t.clock)
    t.answers.push(draft("Hey back"), draft("Hey back"), draft("Hey back"))
    await t.pass()
    await t.pass(6 * MINUTE)
    const walks = await t.walksOf(whatsapp, "send-message")
    expect(walks.map((walk) => walk.input.matchId)).toEqual([leads[1].id])
  })

  describe("parts 28 and 29, Undo and Send later", () => {
    it("holds a Send for ten seconds, gives the draft back on Undo, and hands it over after", async () => {
      const whatsapp = await t.chatApp()
      const { id, chatId } = await moved(whatsapp)
      await t.db.update(dateMatches).set({ draft: "Hey back", draftMadeAt: T0, draftChatId: chatId }).where(eq(dateMatches.id, id))
      const sent = await sendFromMember(await t.matchRow(id), "Hey back", t.db, t.clock)
      await t.pass(UNDO_MS - 1_000)
      expect(await t.walksOf(whatsapp, "send-message")).toEqual([])
      expect(await takeBackWaiting(t.account, sent, t.db, t.clock)).toEqual([{ matchId: id, text: "Hey back" }])
      expect(await t.matchRow(id)).toMatchObject({ draft: "Hey back", draftWaits: true, draftChatId: chatId })
      await sendFromMember(await t.matchRow(id), "Hey back", t.db, t.clock)
      await t.pass(UNDO_MS)
      expect(await t.walksOf(whatsapp, "send-message")).toHaveLength(1)
      await expect(takeBackWaiting(t.account, sent, t.db, t.clock)).rejects.toThrow("already on its way")
    })

    it("holds one picked for later once they write first, until Send now", async () => {
      const whatsapp = await t.chatApp()
      const { id, chatId } = await moved(whatsapp)
      const later = await sendFromMember(await t.matchRow(id), "Good morning", t.db, t.clock, { at: new Date(t.clock.getTime() + 2 * HOUR) })
      t.clock = new Date(t.clock.getTime() + HOUR)
      await theyWrite(id, chatId, "Hey you", "You up?")
      await sendWaiting(whatsapp, t.db, new Date(t.clock.getTime() + 2 * HOUR))
      expect(await t.walksOf(whatsapp, "send-message")).toEqual([])
      await sendWaitingNow(t.account, { ...later, matchId: id }, t.db, t.clock)
      expect(await t.walksOf(whatsapp, "send-message")).toHaveLength(1)
    })
  })

  describe("what waits when its chat is gone", () => {
    it("gives back only the words when the chat the draft was for is gone, and never makes them a draft for Tinder", async () => {
      const whatsapp = await t.chatApp()
      const { id, chatId } = await moved(whatsapp)
      await t.db.update(dateMatches).set({ draft: "On WhatsApp", draftMadeAt: T0, draftChatId: chatId }).where(eq(dateMatches.id, id))
      const sent = await sendFromMember(await t.matchRow(id), "Written over the draft", t.db, t.clock, { chatId: null })
      await t.db.delete(dateChats).where(eq(dateChats.id, chatId))
      expect(await takeBackWaiting(t.account, sent, t.db, t.clock)).toEqual([{ matchId: id, text: "Written over the draft" }])
      expect(await t.matchRow(id)).toMatchObject({ draft: "", draftChatId: null })
      expect((await outs(id)).filter((message) => message.status === "later")).toEqual([])
    })

    it("says a message in an unmatched chat was not sent, held or not yet due, and the AI goes on in WhatsApp", async () => {
      const whatsapp = await t.chatApp()
      const { id, chatId } = await moved(whatsapp)
      await sendFromMember(await t.matchRow(id), "See you there", t.db, t.clock, { chatId: null, at: new Date(t.clock.getTime() + 2 * DAY) })
      await theyWrite(id, chatId, "Hey you", "You up?")
      expect((await outs(id)).find((message) => message.text === "See you there")?.heldAt).not.toBeNull()
      await endDatingChat(id, "them", t.db, t.clock)
      await sendWaiting(t.account, t.db, t.clock)
      expect((await outs(id)).find((message) => message.text === "See you there")).toMatchObject({ status: "failed", error: "Your chat with Noor on Tinder is over, so it was not sent." })
      t.answers.push(draft("Just about"))
      await t.pass()
      expect((await t.matchRow(id)).draft).toBe("Just about")
    })

    it("does the same for one that waited on Tinder when Tinder is deleted", async () => {
      const whatsapp = await t.chatApp()
      const { id } = await moved(whatsapp)
      await sendFromMember(await t.matchRow(id), "See you there", t.db, t.clock, { chatId: null, at: new Date(t.clock.getTime() + 2 * DAY) })
      await deleteApp(t.account, t.db, t.clock)
      expect((await outs(id)).find((message) => message.text === "See you there")).toMatchObject({ status: "failed", error: "Tinder was deleted before it went." })
      t.answers.push(draft("Hey back"))
      await t.pass()
      expect((await t.matchRow(id)).draft).toBe("Hey back")
    })

    it("keeps no photo that was refused or taken back", async () => {
      const whatsapp = await t.chatApp()
      const { id, chatId } = await moved(whatsapp)
      const photo = await sharp({ create: { width: 8, height: 8, channels: 3, background: "red" } }).png().toBuffer()
      await t.message(id, "out", "Look at this", 3, { chatId })
      await expect(sendFromMember(await t.matchRow(id), "Look at this", t.db, t.clock, { chatId, photo })).rejects.toThrow("exact words")
      // Neither half went: not the words, and not the photo before them.
      expect((await outs(id)).filter((message) => message.status === "later")).toEqual([])
      expect(await t.db.select().from(datePictures)).toEqual([])
      const sent = await sendFromMember(await t.matchRow(id), "And this", t.db, t.clock, { chatId, photo })
      expect(await t.db.select().from(datePictures)).toHaveLength(1)
      // The photo goes back in the box with its line (features/13, part 2), and Date keeps no copy.
      const [back] = await takeBackWaiting(t.account, sent, t.db, t.clock)
      expect(back).toMatchObject({ matchId: id, text: "And this" })
      expect((await sharp(Buffer.from(back.photo ?? "", "base64")).metadata()).width).toBe(8)
      expect(await t.db.select().from(datePictures)).toEqual([])
      // One that can't be read is said to be missing, and the words still come back.
      const other = await sendFromMember(await t.matchRow(id), "And this", t.db, t.clock, { chatId, photo })
      stored.clear()
      expect(await takeBackWaiting(t.account, other, t.db, t.clock)).toEqual([{ matchId: id, text: "And this", photo: null }])
    })
  })

  it("keeps It's them for the lead's own chats, until a wrong number is put right (features/13, part 6)", async () => {
    const whatsapp = await t.chatApp()
    const { id, chatId } = await moved(whatsapp)
    const other = await moved(whatsapp, "Ava")
    const seen = { address: NOOR, shownName: "Bob", shownPhotoId: null }
    await t.db.update(dateChats).set({ shownName: "Bob" })
    const warnings = async (matchId: string) => (await loadMatchDetail(t.account, matchId, t.db, t.clock)).moveWarnings
    expect(await warnings(id)).toHaveLength(1)
    await itsThem(t.account, id, [{ chatId, ...seen }, { chatId: other.chatId, ...seen }], t.db)
    expect(await warnings(id)).toEqual([])
    expect(await warnings(other.id)).toHaveLength(1)
    await t.db.update(dateChats).set({ unreachableAt: t.clock }).where(eq(dateChats.id, chatId))
    await moveTo(t.account, id, "whatsapp", "+14165550177", t.db, t.clock)
    expect((await chatRow(chatId)).itsThem).toBeNull()
  })

  it("says on the row why our newest line has not gone (features/13, part 11)", async () => {
    const whatsapp = await t.chatApp()
    const { id, chatId } = await moved(whatsapp)
    const row = async () => (await loadDashboard(t.account, t.db, t.clock)).leads[0]
    const goesAt = new Date(t.clock.getTime() + 2 * HOUR)
    await sendFromMember(await t.matchRow(id), "Good morning", t.db, t.clock, { chatId, at: goesAt })
    expect(await row()).toMatchObject({ lastLine: "Good morning", lastLineOurs: true, lastLineUnsent: { why: "waiting", at: goesAt } })
    // Held because they wrote first: no time is promised.
    await t.db.update(dateMessages).set({ heldAt: t.clock }).where(eq(dateMessages.text, "Good morning"))
    expect((await row()).lastLineUnsent).toEqual({ why: "waiting", at: null })
    await t.db.update(dateMessages).set({ status: "failed", heldAt: null, error: "The phone was off." }).where(eq(dateMessages.text, "Good morning"))
    expect((await row()).lastLineUnsent).toEqual({ why: "failed", at: null })
    // In its ten seconds a Send is going, and one that went is only a line.
    t.clock = new Date(t.clock.getTime() + MINUTE)
    await sendFromMember(await t.matchRow(id), "Second try", t.db, t.clock, { chatId })
    expect(await row()).toMatchObject({ lastLine: "Second try", lastLineUnsent: null })
  })

  it("names the app a draft goes out on, and the reads the phone has not done (features/13, parts 9 and 18)", async () => {
    const whatsapp = await t.chatApp()
    const { id, chatId } = await moved(whatsapp)
    await t.db.update(dateMatches).set({ draft: "Hey back", draftMadeAt: T0, draftChatId: chatId }).where(eq(dateMatches.id, id))
    await queueWalk({ userId: t.userId, accountId: whatsapp.id, phoneId: t.phoneId, kind: "read-conversation", askedBy: "member", input: { matchId: id, chatId } }, t.db, t.clock)
    await queueWalk({ userId: t.userId, accountId: t.account.id, phoneId: t.phoneId, kind: "read-matches", askedBy: "member" }, t.db, new Date(t.clock.getTime() + 1_000))
    const seen = await loadDashboard(t.account, t.db, t.clock)
    expect(seen.leads[0]).toMatchObject({ draft: "Hey back", draftApp: "whatsapp" })
    expect(seen.reads).toEqual(expect.arrayContaining([{ kind: "read-conversation", app: "whatsapp", running: false, matchId: id }, { kind: "read-matches", app: "tinder", running: false, matchId: null }]))
    await claimNextWalk(t.phoneId, t.db, t.clock)
    expect((await loadDashboard(t.account, t.db, t.clock)).reads).toContainEqual({ kind: "read-conversation", app: "whatsapp", running: true, matchId: id })
  })

  it("part 17, a click on Block stops what waits, and the AI writes to them no more, whether the block waits, fails or is called off", async () => {
    const whatsapp = await t.chatApp()
    const { id, chatId } = await moved(whatsapp)
    await sendFromMember(await t.matchRow(id), "On the list", t.db, t.clock, { chatId })
    t.clock = new Date(t.clock.getTime() + UNDO_MS)
    await sendWaiting(whatsapp, t.db, t.clock)
    await sendFromMember(await t.matchRow(id), "Tomorrow", t.db, t.clock, { chatId, at: new Date(t.clock.getTime() + DAY) })
    await blockInChatApp(t.account, id, "whatsapp", t.db, t.clock)
    expect((await outs(id)).slice(-2).map((message) => [message.text, message.status, message.error])).toEqual([
      ["On the list", "failed", "You clicked Block on WhatsApp, so it was not sent."],
      ["Tomorrow", "failed", "You clicked Block on WhatsApp, so it was not sent."],
    ])
    expect((await t.walksOf(whatsapp, "send-message")).map((walk) => walk.status)).toEqual(["cancelled"])
    for (const status of ["waiting", "failed", "cancelled"] as const) {
      await t.db.update(dateWalks).set({ status }).where(eq(dateWalks.kind, "block"))
      await theyWrite(id, chatId, "Hey you", `Hello? ${status}`)
      expect(await draftReply(id, t.db, t.clock, { ask: t.ask }), status).toMatchObject({ status: "skipped" })
      await t.pass(HOUR)
      expect((await t.matchRow(id)).draft, status).toBe("")
    }
    expect(t.drafts()).toEqual([])
  })

  describe("part 20, a message that comes while the AI is writing", () => {
    it("drops what was written to the older chat, with no draft and nothing sent, and answers both on the next pass", async () => {
      const whatsapp = await t.chatApp("whatsapp", AUTO)
      const { id, chatId } = await moved(whatsapp)
      const ask: typeof t.ask = async (question) => {
        await theyWrite(id, chatId, "Hey you", "Actually, are you free later?")
        return t.ask(question)
      }
      t.answers.push(draft("Only to the first one"))
      expect(await draftReply(id, t.db, t.clock, { ask })).toMatchObject({ status: "busy" })
      expect(await t.matchRow(id)).toMatchObject({ draft: "", draftSendAt: null, aiStartedAt: null, aiError: "" })
      t.answers.push(draft("To both"))
      await t.pass()
      expect((await t.matchRow(id)).draft).toBe("To both")
    })

    it("drops it as well after Move to, Back on Tinder, and a Send of the member's", async () => {
      const whatsapp = await t.chatApp()
      const meanwhile: Record<string, (id: string) => Promise<unknown>> = {
        "Move to": (id) => moveTo(t.account, id, "whatsapp", "+14165550111", t.db, t.clock),
        "Back on Tinder": async (id) => {
          await t.chatIn(id, whatsapp, [["in", "Hey"]], { address: "+14165550122" })
          await backOnDatingApp(t.account, id, t.db, t.clock)
        },
        Send: async (id) => sendFromMember(await t.matchRow(id), "My own words", t.db, t.clock),
      }
      for (const [name, change] of Object.entries(meanwhile)) {
        const id = await t.chat([["in", "Hi", 1]], { theirName: name, notesReadThrough: 1 })
        t.answers.push(draft("For the chat as it was"))
        const ask: typeof t.ask = async (question) => {
          await change(id)
          return t.ask(question)
        }
        await draftReply(id, t.db, t.clock, { ask })
        expect((await t.matchRow(id)).draft, name).toBe("")
      }
    })
  })

  it("part 40, a heart of the AI's is asked about again as the phone takes it, and one refused leaves no mark", async () => {
    const whatsapp = await t.chatApp("whatsapp", AUTO)
    const { id, chatId } = await moved(whatsapp)
    const theirs = (await t.db.select().from(dateMessages).where(eq(dateMessages.chatId, chatId))).find((message) => message.direction === "in")!
    await t.db.update(dateMessages).set({ reaction: REACTION_ON_ITS_WAY }).where(eq(dateMessages.id, theirs.id))
    await queueWalk({ userId: t.userId, accountId: whatsapp.id, phoneId: t.phoneId, kind: "react", input: { matchId: id, chatId, messageId: theirs.id }, askedBy: "ai" }, t.db, t.clock)
    await t.db.update(dateMatches).set({ starredAt: t.clock }).where(eq(dateMatches.id, id))
    expect(await claimNextWalk(t.phoneId, t.db, t.clock)).toBeNull()
    expect((await t.walksOf(whatsapp, "react")).map((walk) => walk.status)).toEqual(["cancelled"])
    expect((await t.db.select().from(dateMessages).where(eq(dateMessages.id, theirs.id)))[0].reaction).toBe("")
    expect((await t.matchRow(id)).draft).toBe("")
    // With nothing against it, the phone takes it.
    await t.db.update(dateMatches).set({ starredAt: null }).where(eq(dateMatches.id, id))
    await t.db.update(dateMessages).set({ reaction: REACTION_ON_ITS_WAY }).where(eq(dateMessages.id, theirs.id))
    await queueWalk({ userId: t.userId, accountId: whatsapp.id, phoneId: t.phoneId, kind: "react", input: { matchId: id, chatId, messageId: theirs.id }, askedBy: "ai" }, t.db, t.clock)
    t.clock = new Date(t.clock.getTime() + 6 * MINUTE)
    await t.db.update(datePhones).set({ lastSeenAt: t.clock })
    expect(await claimNextWalk(t.phoneId, t.db, t.clock)).toMatchObject({ kind: "react" })
  })

  it("part 31, one message at most between two of theirs: the interview wins over the follow-up", async () => {
    const line = (days: number): Array<["in" | "out", string, number]> => [["in", "Interview on Wednesday", days + 0.1], ["out", "Good luck", days]]
    const id = await t.chat(line(4), { notesReadThrough: 2, comingUp: [{ id: "one", what: "interview", day: "2098-12-31" }] })
    t.answers.push(draft("How did the interview go?"))
    await t.pass()
    expect(await t.matchRow(id)).toMatchObject({ draft: "How did the interview go?", draftKind: "event" })
    // It went and they stayed quiet: the follow-up is never written on top of it.
    await t.message(id, "out", "How did the interview go?", 3)
    await t.db.update(dateMatches).set({ draft: "" }).where(eq(dateMatches.id, id))
    await t.pass(5 * DAY)
    expect(t.drafts()).toHaveLength(1)
  })

  describe("part 32, their language", () => {
    const lead = { dateProposedAt: T0, dateAcceptedAt: T0, eveningsOfferedAt: T0, briefMadeAt: T0 }

    it("holds a draft that names a day in Vietnamese, by its English", async () => {
      await t.settings({ automate: true })
      const id = await t.chat([["out", "Cà phê nhé?"], ["in", "Dạ được"]], { ...lead, notesReadThrough: 2 })
      t.answers.push(draft("Thứ Năm nhé?", { english: "Thursday then?" }))
      await t.pass()
      expect(await t.matchRow(id)).toMatchObject({ draft: "Thứ Năm nhé?", draftEnglish: "Thursday then?", draftNamesDay: true, draftSendAt: null })
    })

    it("holds one with no English to check, and refuses a word the member never uses in either", async () => {
      await t.settings({ automate: true, neverWords: ["babe"] })
      const id = await t.chat([["out", "Cà phê nhé?"], ["in", "Dạ được"]], { ...lead, notesReadThrough: 2 })
      t.answers.push(draft("Được rồi em yêu", { english: "Alright babe" }), draft("Được rồi nhé"))
      await t.pass()
      expect(await t.matchRow(id)).toMatchObject({ draft: "Được rồi nhé", draftNamesDay: true })
    })
  })

  it("part 33, up to three short messages in a chat app, each its own and each counted, and one on Tinder", async () => {
    const whatsapp = await t.chatApp("whatsapp", { ...AUTO, messagesPerHour: 3 })
    const { id, chatId } = await moved(whatsapp)
    const second = await moved(whatsapp, "Ava")
    t.answers.push(draft("Ha\n\nYou win\n\nTacos it is"), draft("Same here"))
    await t.pass()
    await t.pass(6 * MINUTE)
    const sent = (await outs(id)).filter((message) => message.sentBy === "ai")
    expect(sent.map((message) => message.text)).toEqual(["Ha", "You win", "Tacos it is"])
    const [walk] = await t.walksOf(whatsapp, "send-message")
    expect(walk.input).toEqual({ matchId: id, chatId, messageId: sent[0].id, then: [sent[1].id, sent[2].id] })
    // Three used the hour up, so the second lead's waits.
    expect(await t.walksOf(whatsapp, "send-message")).toHaveLength(1)
    expect((await t.matchRow(second.id)).draft).toBe("Same here")
    await done(walk.id)
    const onTinder = await t.chat([["in", "Hi"]], { notesReadThrough: 1 })
    t.answers.push(draft("Ha\n\nYou win"))
    await draftReply(onTinder, t.db, t.clock, { ask: t.ask })
    expect((await t.matchRow(onTinder)).draft).not.toContain("\n\n")
  })

  it("part 61, says a contact stayed on the phone when its delete was called off, and keeps no name", async () => {
    await t.db.update(datePhones).set({ can: ["open-link", "contacts"] }).where(eq(datePhones.id, t.phoneId))
    const whatsapp = await t.chatApp()
    await queueWalk({ userId: t.userId, accountId: whatsapp.id, phoneId: t.phoneId, kind: "delete-contact", input: { name: "Noor (Tinder)" }, askedBy: "member" }, t.db, t.clock)
    await cancelAppWalks(whatsapp.id, "WhatsApp was paused.", t.db, t.clock)
    const [walk] = await t.walksOf(whatsapp)
    expect(walk).toMatchObject({ status: "cancelled", input: {}, error: "WhatsApp was paused. A contact Date made is still on the phone. Delete it there: its name ends in (Tinder)." })
  })

  describe("part 61, Forget this person", () => {
    const picture = async (what: string) => {
      const id = uuid()
      stored.set(id, Buffer.from(what))
      await t.db.insert(datePictures).values({ id, userId: t.userId, kind: "photo", objectKey: id, sha256: id, width: 1, height: 1, bytes: 1 })
      return id
    }

    it("deletes the card, every chat, their photos and the walks that name them, has the contact deleted, and does not read them back in", async () => {
      await t.db.update(datePhones).set({ can: ["open-link", "contacts"] }).where(eq(datePhones.id, t.phoneId))
      const whatsapp = await t.chatApp()
      const [face, inChat, shared] = [await picture("face"), await picture("chat"), await picture("shared")]
      const { id, chatId } = await moved(whatsapp, "Noor", { avatarHash: "0f0f0f0f0f0f0f0f" })
      const { profileId } = await t.matchRow(id)
      await t.db.update(dateProfiles).set({ photoIds: [face, shared] }).where(eq(dateProfiles.id, profileId!))
      await t.card({ name: "Ava", photoIds: [shared] })
      await t.message(id, "in", "Photo", 9, { chatId, kind: "photo", photoId: inChat })
      await t.db.update(dateChats).set({ contactName: "Noor Date" }).where(eq(dateChats.id, chatId))
      const other = await t.chat([["in", "Hi"]], { theirName: "Ava" })
      await sendFromMember(await t.matchRow(id), "Hey", t.db, t.clock, { chatId })
      await t.pass(UNDO_MS)
      expect(await t.walksOf(whatsapp, "send-message")).toHaveLength(1)

      expect(await forgetPerson(t.account, [{ cardId: profileId, matchId: id }], t.db, t.clock)).toEqual({ left: [] })
      expect(await t.matchRow(id)).toBeUndefined()
      expect(await t.cardRow(profileId!)).toBeUndefined()
      expect(await t.db.select().from(dateMessages).where(eq(dateMessages.matchId, id))).toEqual([])
      expect(await t.db.select().from(dateChats)).toEqual([])
      // The photo another card shows stays.
      expect((await t.db.select({ id: datePictures.id }).from(datePictures)).map((row) => row.id)).toEqual([shared])
      const [walk, ...rest] = await t.db.select().from(dateWalks)
      expect(rest).toEqual([])
      expect(walk).toMatchObject({ kind: "delete-contact", accountId: whatsapp.id, input: { name: "Noor Date" } })
      // What stays behind says nothing about them.
      expect(JSON.stringify(await t.db.select().from(dateForgotten))).not.toMatch(/Noor|0134/)

      const listed = (name: string, avatarHash: string) => ({ name, preview: "", avatarHash, photoId: null, isNew: false })
      await saveChatList({ userId: t.userId, workspaceId: t.workspaceId, accountId: t.account.id, phoneId: t.phoneId }, [listed("Noor", "0f0f0f0f0f0f0f0f"), listed("Ava", "")], t.db, t.clock)
      expect((await t.db.select({ id: dateMatches.id, name: dateMatches.theirName }).from(dateMatches)).map((row) => row.name)).toEqual(["Ava"])
      expect(await t.matchRow(other)).toBeDefined()
    })

    it("refuses while the phone is on a job with them, and deletes nothing", async () => {
      const whatsapp = await t.chatApp()
      const { id, chatId } = await moved(whatsapp)
      await sendFromMember(await t.matchRow(id), "Hey", t.db, t.clock, { chatId })
      t.clock = new Date(t.clock.getTime() + UNDO_MS)
      await sendWaiting(whatsapp, t.db, t.clock)
      await t.db.update(dateWalks).set({ status: "running" })
      await expect(forgetPerson(t.account, [{ cardId: null, matchId: id }], t.db, t.clock)).rejects.toThrow("The phone is busy with this lead now")
      expect(await t.matchRow(id)).toBeDefined()
    })

    describe("somebody who came round again", () => {
      const names = async () => (await t.db.select({ id: dateProfiles.id }).from(dateProfiles)).map((row) => row.id)
      const again = (first: string, over: Partial<typeof dateProfiles.$inferInsert> = {}) => t.card({ swipedBeforeId: first, swipedBefore: "passed", swipedBeforeAt: t.clock, ...over })

      it("deletes every card of them, whichever one it is asked on, and nobody else's", async () => {
        const stays = await t.card({ faceHash: "0000000000000000" })
        for (const asked of [0, 1, 2]) {
          const first = await t.card({ swipe: "pass", swipedAt: new Date(t.clock.getTime() - 9 * DAY) })
          // Both repeats name the first card, so they meet only there.
          const all = [first, await again(first, { swipe: "pass", swipedAt: new Date(t.clock.getTime() - DAY) }), await again(first, { swipe: "none", swipedAt: null })]
          const records = [{ cardId: all[asked], matchId: null }]
          expect((await forgottenToo(t.account, records, t.db)).map((card) => card.cardId).sort()).toEqual(all.filter((id) => id !== all[asked]).sort())
          expect(await forgetPerson(t.account, records, t.db, t.clock)).toEqual({ left: [] })
          expect(await names()).toEqual([stays])
        }
        expect(await forgottenToo(t.account, [{ cardId: stays, matchId: null }], t.db)).toEqual([])
      })

      it("takes the match, the chats, the photos and the contact of the other card too, and says so first", async () => {
        await t.db.update(datePhones).set({ can: ["open-link", "contacts"] }).where(eq(datePhones.id, t.phoneId))
        const whatsapp = await t.chatApp()
        const face = await picture("earlier face")
        // Both apps' messages, as the app keeps them on the match.
        const { id, chatId } = await moved(whatsapp, "Noor", { avatarHash: "0f0f0f0f0f0f0f0f", messagesFromThem: 2, messagesFromUs: 2 })
        const { profileId, matchedAt } = await t.matchRow(id)
        await t.db.update(dateProfiles).set({ photoIds: [face], age: 26 }).where(eq(dateProfiles.id, profileId!))
        await t.db.update(dateChats).set({ contactName: "Noor Date" }).where(eq(dateChats.id, chatId))
        const card = await again(profileId!, { name: "Noor", swipe: "none", swipedAt: null })

        expect(await forgottenToo(t.account, [{ cardId: card, matchId: null }], t.db)).toEqual([{ cardId: profileId, app: "tinder", name: "Noor", age: 26, photoId: face, photosForgotten: false, swipe: "like", matched: true, messages: 4, at: matchedAt }])
        expect(await forgetPerson(t.account, [{ cardId: card, matchId: null }], t.db, t.clock)).toEqual({ left: [] })
        expect(await names()).toEqual([])
        expect(await t.matchRow(id)).toBeUndefined()
        expect(await t.db.select().from(dateMessages)).toEqual([])
        expect(await t.db.select().from(dateChats)).toEqual([])
        expect(await t.db.select().from(datePictures)).toEqual([])
        expect(await t.walksOf(whatsapp, "delete-contact")).toMatchObject([{ input: { name: "Noor Date" } }])
        expect(await t.db.select().from(dateForgotten)).toMatchObject([{ app: "tinder", pictureMark: "0f0f0f0f0f0f0f0f" }])
      })

      it("takes the card the member joined to the other one, and leaves one they only might be", async () => {
        const [first, joined, maybe] = [await t.card(), await t.card(), await t.card()]
        await t.db.insert(dateSamePeople).values({ ...pairOf(first, joined), userId: t.userId, workspaceId: t.workspaceId, same: true })
        await t.db.update(dateProfiles).set({ seenOnProfileId: first, seenOnOutcome: "passed" }).where(eq(dateProfiles.id, maybe))
        await forgetPerson(t.account, [{ cardId: await again(first), matchId: null }], t.db, t.clock)
        expect(await names()).toEqual([maybe])
      })

      it("deletes nothing while the phone is on a job with the other card", async () => {
        const first = await t.card()
        const card = await again(first)
        await queueWalk({ userId: t.userId, accountId: t.account.id, phoneId: t.phoneId, kind: "like", input: { profileId: first }, askedBy: "member" }, t.db, t.clock)
        await t.db.update(dateWalks).set({ status: "running" })
        await expect(forgetPerson(t.account, [{ cardId: card, matchId: null }], t.db, t.clock)).rejects.toThrow("The phone is busy with this lead now")
        expect((await names()).sort()).toEqual([first, card].sort())
      })
    })
  })

  it("part 55, finds a lead by the words in any of their chats, their newest message with them", async () => {
    const { id, chatId } = await moved(await t.chatApp())
    await t.message(id, "in", "I play the CELLO on Mondays, 100% of them", 3, { chatId })
    const last = await t.message(id, "out", "Bring the cello", 4, { chatId, sentAt: new Date(t.clock.getTime() + MINUTE) })
    expect(await searchMessages(t.account, "cello", t.db)).toEqual([{ matchId: id, chatId, messageId: last, line: "Bring the cello" }])
    expect((await searchMessages(t.account, "100%", t.db)).map((found) => found.matchId)).toEqual([id])
    expect(await searchMessages(t.account, "1_0", t.db)).toEqual([])
    expect(await searchMessages(t.account, "c", t.db)).toEqual([])
  })

  describe("parts 14 and 19, what the phone tells Date", () => {
    const phone = () => ({ id: t.phoneId, userId: t.userId, workspaceId: t.workspaceId, key: "" })
    const hear = (sender: string, words = "", app: ChatApp = "whatsapp") => heard(phone(), { app, sender, words }, t.db, t.clock)
    const asked = () => t.db.select().from(dateStrangers)
    /** Noor was given the member's number on Tinder, and has no chat in WhatsApp yet. */
    const given = async () => {
      const id = await t.chat([["in", "Yes!"], ["out", "I'm on WhatsApp, +1 416 555 0100"]], { theirName: "Noor", moveSuggestedAt: t.clock })
      return id
    }

    it("hands the phone only the leads to listen for, by their contact, their name there and their number", async () => {
      expect(await listenFor(phone(), t.db, t.clock)).toEqual([])
      const whatsapp = await t.chatApp("whatsapp", { giveAddress: "+14165550100" })
      await t.chatApp("viber", {}, { testedAt: null })
      const { chatId } = await moved(whatsapp)
      await t.db.update(dateChats).set({ contactName: "Noor (Tinder)", shownName: "Noor S" }).where(eq(dateChats.id, chatId))
      const over = await moved(whatsapp, "Ava", { endedAt: t.clock })
      await t.db.update(dateChats).set({ address: "+14165550199" }).where(eq(dateChats.id, over.chatId))
      await addSamplesToApps([{ ...t.account, app: "tinder" }], t.db, t.clock)
      const listening = { app: "whatsapp", package: "com.whatsapp", names: ["Noor (Tinder)", "Noor S"], numbers: [NOOR], expected: [], expectedSince: null }
      expect(await listenFor(phone(), t.db, t.clock)).toEqual([listening])
      const noor = await given()
      const since = t.clock.getTime() - 2 * MINUTE
      expect(await listenFor(phone(), t.db, t.clock)).toEqual([{ ...listening, expected: ["Noor"], expectedSince: since }])
      // Given again from the member's own phone, and read an hour late: what they wrote in between is still theirs.
      t.clock = new Date(t.clock.getTime() + HOUR)
      await t.message(noor, "out", "It's +1 416 555 0100 again", 3)
      expect(await listenFor(phone(), t.db, t.clock)).toEqual([{ ...listening, expected: ["Noor"], expectedSince: since }])
      // Another phone of theirs, with nothing on it, is told nothing.
      expect(await listenFor({ ...phone(), id: uuid() }, t.db, t.clock)).toEqual([])
    })

    it("reads a lead's chat next, and keeps nothing the notification said", async () => {
      const whatsapp = await t.chatApp()
      const { chatId } = await moved(whatsapp)
      const before = (await t.db.select().from(dateMessages)).length
      await hear("+1 (416) 555-0134", "words the phone should not have sent")
      expect(await chatRow(chatId)).toMatchObject({ needsRead: true })
      expect(await t.db.select().from(dateMessages)).toHaveLength(before)
      expect(await asked()).toEqual([])
    })

    it("knows a sender by a lead's whole name, not by its first letters", () => {
      const goesBy = (sender: string, theirName: string) => hasTheirName(sender, { theirName })
      expect(["Anna", "~anna", "Anna S", "Anna🌸"].map((sender) => goesBy(sender, "Anna"))).toEqual([true, true, true, true])
      expect([goesBy("Annabelle", "Anna"), goesBy("Anna", ""), goesBy("Aunt Anna", "Anna")]).toEqual([false, false, false])
    })

    it("leaves no trace of a sender when nobody is expected", async () => {
      await t.chatApp("whatsapp", { giveAddress: "+14165550100" })
      await hear("+1 647 555 0188", "Hi, it's your landlord")
      await hear("Noor", "Hi")
      expect(await asked()).toEqual([])
      expect(await t.db.select().from(dateWalks)).toEqual([])
    })

    it("asks about an unknown number while a lead is expected, once, and about nobody the member knows", async () => {
      await t.chatApp("whatsapp", { giveAddress: "+14165550100" })
      const noor = await given()
      await hear("Aunt May", "Dinner on Sunday?")
      expect(await asked()).toEqual([])
      await hear("+1 647 555 0188", "Hey, it's Noor!")
      await hear("+16475550188", "You there?")
      const [question, ...more] = await asked()
      expect(more).toEqual([])
      expect(question).toMatchObject({ sender: "+1 647 555 0188", words: "Hey, it's Noor!" })
      expect(question.senderMark).not.toContain("0188")
      // Said to be no lead, the words go and the same number is never asked about again.
      await notALead(t.account, question.id, t.db, t.clock)
      await hear("+1 647 555 0188", "Hello?")
      expect(await asked()).toMatchObject([{ sender: "", words: "" }])
      // Two weeks after the number was given, nobody is expected any more.
      t.clock = new Date(t.clock.getTime() + 15 * DAY)
      await hear("~Noor", "Finally!")
      expect(await asked()).toHaveLength(1)
      expect((await t.matchRow(noor)).theirNumber).toBe("")
    })
  })

  describe("parts 4 and 59, an older Date app and the photo", () => {
    it("queues nothing the phone can't do, and says to update", async () => {
      const whatsapp = await t.chatApp()
      const { id, chatId } = await moved(whatsapp)
      await t.db.update(datePhones).set({ can: [] }).where(eq(datePhones.id, t.phoneId))
      await expect(sendFromMember(await t.matchRow(id), "Hi", t.db, t.clock, { chatId })).rejects.toThrow("Update the Date app on the phone.")
      await t.pass(HOUR)
      expect(await t.walksOf(whatsapp)).toEqual([])
      // The dating apps go on as they did.
      await sendFromMember(await t.matchRow(await t.chat([["in", "Hi"]], { theirName: "Bea" })), "Hey", t.db, t.clock)
    })

    it("gives a photo only to the phone it goes out on, only while it waits", async () => {
      const whatsapp = await t.chatApp()
      const { id, chatId } = await moved(whatsapp)
      const jpeg = await sharp({ create: { width: 8, height: 8, channels: 3, background: "red" } }).png().toBuffer()
      const phone = { id: t.phoneId, userId: t.userId, workspaceId: t.workspaceId, key: "" }
      await sendFromMember(await t.matchRow(id), "", t.db, t.clock, { chatId, photo: jpeg })
      const photoId = (await outs(id)).find((message) => message.photoId)!.photoId as string
      await expect(photoToShare(phone, photoId, t.db)).rejects.toThrow("That photo is not waiting to be sent.")
      await t.db.update(dateMessages).set({ status: "sending" }).where(eq(dateMessages.photoId, photoId))
      expect(Buffer.from((await photoToShare(phone, photoId, t.db)).jpeg, "base64").subarray(0, 2).toString("hex")).toBe("ffd8")
      await expect(photoToShare({ ...phone, id: uuid() }, photoId, t.db)).rejects.toThrow("not waiting")
      await t.db.update(dateMessages).set({ status: "sent" }).where(eq(dateMessages.photoId, photoId))
      await expect(photoToShare(phone, photoId, t.db)).rejects.toThrow("not waiting")
    })
  })

  it("shows a moved chat, Wants to move and a new number in the samples, and takes them all away again", async () => {
    const whatsapp = await t.chatApp()
    await addSamplesToApps([{ ...t.account, app: "tinder" }], t.db, t.clock)
    const samples = await t.db.select().from(dateMatches).where(eq(dateMatches.sample, true))
    const named = (name: string) => samples.find((match) => match.theirName === name)!
    expect(await t.db.select().from(dateChats)).toMatchObject([{ matchId: named("Sofia").id, app: "whatsapp", messagesFromThem: 2 }])
    expect(named("Maya").wantsMoveLine).toContain("Are you on WhatsApp?")
    // The Thursday after the clock's own Thursday, and a card that came round again (features/14).
    expect(named("Noor").datePick).toEqual({ day: "2099-01-08", time: "19:00", place: "Basecamp", line: "Thursday works! Meet at Basecamp at 7?" })
    const elle = await t.db.select().from(dateProfiles).where(eq(dateProfiles.name, "Elle"))
    expect(elle).toMatchObject([{ swipe: "pass", swipedBefore: "passed", swipedBeforeAt: new Date(T0.getTime() - 21 * 24 * HOUR) }])
    const asked = await strangerViews(t.account, [whatsapp], t.db, t.clock)
    expect(asked).toMatchObject([{ app: "whatsapp", sender: "~Noor", couldBe: [{ matchId: named("Noor").id, name: "Noor", from: "Tinder" }] }])
    // Nothing a sample holds goes to the phone, and a chat app set up is not a move of anybody's.
    await expect(joinStranger(t.account, asked[0].id, named("Noor").id, NOOR, t.db, t.clock)).rejects.toThrow("This is a sample")
    const real = await t.chat([["in", "Hi"]], { theirName: "Bea", notesReadThrough: 1, aiOff: true })
    await expect(joinStranger(t.account, asked[0].id, real, NOOR, t.db, t.clock)).rejects.toThrow("This is a sample")
    expect(await afterTheMove(t.account, t.db)).toEqual([])
    // With a phone paired and WhatsApp tested, a sample's chat there is still never read, answered or counted.
    await saveDatingRules(whatsapp, { ...DEFAULT_CHAT_RULES, ...AUTO }, t.db, t.clock)
    await t.db.update(dateMatches).set({ needsRead: false })
    const before = await t.db.select().from(dateMessages)
    for (let round = 0; round < 3; round += 1) {
      await t.pass()
      t.clock = new Date(t.clock.getTime() + 2 * HOUR)
    }
    const walks = await t.db.select().from(dateWalks).where(eq(dateWalks.accountId, whatsapp.id))
    expect(walks).toEqual([])
    expect(t.asked).toEqual([])
    expect(await t.db.select().from(dateMessages)).toHaveLength(before.length)
    expect((await recentMessages(whatsapp.id, t.db, t.clock)).lastHour).toBe(0)
    await removeSamples({ ...t.account, app: "tinder" }, t.db)
    expect(await t.db.select().from(dateStrangers)).toEqual([])
    expect(await t.db.select().from(dateChats)).toEqual([])
  })

  it("sets up a chat app with no phone paired, and Test it says what is missing", async () => {
    const nobody = { userId: t.account.userId, workspaceId: t.account.workspaceId }
    await t.db.update(dateAccounts).set({ phoneId: null }).where(eq(dateAccounts.id, t.account.id))
    const viber = await setUpChatApp(nobody, "viber", t.db, t.clock)
    expect(viber.phoneId).toBeNull()
    await expect(testChatApp(nobody, "viber", NOOR, t.db, t.clock)).rejects.toThrow("Viber has no phone. Pick one under Phone and profile.")
    expect(await t.db.select().from(dateWalks)).toEqual([])
    expect((await t.db.select().from(dateAccounts).where(eq(dateAccounts.id, viber.id)))[0]).toMatchObject({ testedAt: null, testAddress: "" })
  })

  it("counts a lead added by hand as no match, and their date as a date", async () => {
    const whatsapp = await t.chatApp()
    await t.chat([["in", "Hi"]], { theirName: "Bea", matchedAt: t.clock })
    const mai = await addLead(t.account, { name: "Mai", app: "whatsapp", address: NOOR, about: "" }, t.db, t.clock)
    await t.db.update(dateMatches).set({ dateAcceptedAt: t.clock }).where(eq(dateMatches.id, mai))
    const ids = [t.account.id, whatsapp.id]
    expect(await monthMatchCost(10, ids, t.db, t.clock)).toMatchObject({ matches: 1, dates: 1 })
    expect((await dailyTally(ids, "", t.db, t.clock))[0].matches).toBe(1)
  })

  it("part 57, counts who moved, who wrote there and who had a date, and no one added by hand", async () => {
    const whatsapp = await t.chatApp()
    await moved(whatsapp)
    await moved(whatsapp, "Ava", { dateOutcome: "well" })
    const quiet = await t.chat([["in", "Hi"]], { theirName: "Bea" })
    await t.chatIn(quiet, whatsapp, [["out", "Hey"]])
    await addLead(t.account, { name: "Mai", app: "whatsapp", address: "+14165550177", about: "" }, t.db, t.clock)
    expect(await afterTheMove(t.account, t.db)).toEqual([{ app: "whatsapp", moved: 3, answered: 2, dates: 1 }])
  })

  it("parts 9 and 11, keeps the order of the chat apps and Move at score beside what is under You", async () => {
    await saveMoving(t.account, { chatAppOrder: ["zalo", "text"], moveAtScore: 60 }, t.db, t.clock)
    const kept = await readMemberSettings(t.account, t.db)
    expect(kept.chatAppOrder.slice(0, 3)).toEqual(["zalo", "text", "whatsapp"])
    expect(kept).toMatchObject({ moveAtScore: 60, aboutMe: "I'm a designer." })
  })

  it("part 9, checks the number the AI gives out for its app, and gives a dating app none", async () => {
    const whatsapp = await t.chatApp()
    const rules = await readDatingRules(whatsapp.id, t.db)
    await expect(saveDatingRules(whatsapp, { ...rules, giveAddress: "tyler" }, t.db, t.clock)).rejects.toThrow()
    expect((await saveDatingRules(whatsapp, { ...rules, giveAddress: "+1 416 555 0100" }, t.db, t.clock)).giveAddress).toBe("+14165550100")
    expect((await saveDatingRules(t.account, { ...rules, giveAddress: "+1 416 555 0100" }, t.db, t.clock)).giveAddress).toBe("")
  })
})
