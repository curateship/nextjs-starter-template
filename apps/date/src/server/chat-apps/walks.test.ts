import { eq } from "drizzle-orm"
import { describe, expect, it, vi } from "vitest"

// R2, in memory: a kept picture would show here.
const r2 = vi.hoisted(() => new Map<string, Uint8Array>())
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

import { CHAT_APPS, type ChatApp } from "@/lib/dating/options"
import type { ChatAccount } from "@/server/dating/accounts"
import { dateAccounts } from "@/server/dating/schema"
import { datingTest } from "@/server/dating/fixtures/dating-test"
import { callPhone, type PhoneAnswer } from "@/server/phone/actions"
import { finishAction, nextAction } from "@/server/phone/link"
import { datePhoneActions, datePhones, datePictures } from "@/server/phone/schema"
import { appHasWalk, claimNextWalk, queueWalk, runWalk } from "@/server/tinder/jobs"
import { dateChats, dateMessages } from "@/server/tinder/schema"
import { createOutgoingMessage, inTimeOrder } from "@/server/tinder/store"

import { FakeChatApp, type FakeBubble } from "./fixtures/fake-chat-app"

const NOOR = "+14165550134"
const FAMILY = [
  { name: "Mum", preview: "Call me when you land" },
  { name: "Dentist", preview: "Your appointment is on 4 March" },
  { name: "Omar Work", preview: "The contract is signed" },
]
const ADDRESS: Record<ChatApp, string> = { whatsapp: NOOR, zalo: NOOR, viber: NOOR, text: NOOR, instagram: "noor.reads", telegram: "noor_reads" }

type Kind = Parameters<typeof queueWalk>[0]["kind"]

/** Task "features/12", parts 1, 3, 5 and 6, against the pretend screens. */
describe("the chat apps' walks", () => {
  const t = datingTest()

  async function moved(app: ChatApp, bubbles: FakeBubble[], header = "Noor", known: FakeBubble[] = bubbles) {
    const account = await t.chatApp(app)
    const matchId = await t.chat([["in", "Hi on Tinder", 2]])
    const chatId = await t.chatIn(matchId, account, known.map((bubble) => [bubble.direction, bubble.text] as ["in" | "out", string]), { address: ADDRESS[app] })
    const fake = new FakeChatApp(app, [{ address: ADDRESS[app], header, bubbles: [...bubbles] }], FAMILY)
    t.drive = fake.drive
    return { account, matchId, chatId, fake }
  }

  async function run(account: ChatAccount, kind: Kind, input: Record<string, unknown>) {
    t.clock = new Date(t.clock.getTime() + 20_000)
    const id = await queueWalk({ userId: t.userId, accountId: account.id, phoneId: t.phoneId, kind, input, askedBy: "member" }, t.db, t.clock)
    const walk = await claimNextWalk(t.phoneId, t.db, t.clock)
    await runWalk(walk!, t.db, { drive: t.drive, now: () => t.clock })
    return (await t.walksOf(account)).find((row) => row.id === id)!
  }

  const messages = async (matchId: string) => t.db.select().from(dateMessages).where(eq(dateMessages.matchId, matchId)).orderBy(dateMessages.position)
  const write = (matchId: string, chatId: string, text: string, by: "ai" | "member" = "member") => createOutgoingMessage(matchId, text, by, { proposesDate: false, chatId }, t.db, t.clock)

  it("part 1: a lead with messages in Tinder and WhatsApp keeps each in its own order", async () => {
    const { account, matchId, chatId, fake } = await moved("whatsapp", [
      { direction: "out", text: "Hey, it's Tyler" },
      { direction: "in", text: "Found you" },
    ])
    fake.chats[0].bubbles.push({ direction: "in", text: "How was the climb?" })
    expect((await run(account, "read-conversation", { matchId, chatId })).status).toBe("done")
    const rows = await messages(matchId)
    expect(rows.filter((row) => row.chatId === null).map((row) => [row.position, row.text])).toEqual([[1, "Hi on Tinder"]])
    expect(rows.filter((row) => row.chatId === chatId).map((row) => [row.position, row.text])).toEqual([
      [1, "Hey, it's Tyler"],
      [2, "Found you"],
      [3, "How was the climb?"],
    ])
    expect(inTimeOrder(rows).map((row) => row.text)).toEqual(["Hi on Tinder", "Hey, it's Tyler", "Found you", "How was the climb?"])
    const [chat] = await t.db.select().from(dateChats).where(eq(dateChats.id, chatId))
    expect([chat.unreadCount, (await t.matchRow(matchId)).unreadCount]).toEqual([1, 0])
  })

  it("part 5: every app opens a lead's chat by its link, reads it and sends in it", async () => {
    for (const app of CHAT_APPS) {
      const { account, matchId, chatId, fake } = await moved(app, [{ direction: "in", text: "Found you" }])
      const messageId = await write(matchId, chatId, `Hello on ${app}`)
      const sent = await run(account, "send-message", { matchId, chatId, messageId })
      expect([app, sent.status, sent.error]).toEqual([app, "done", ""])
      expect(fake.sent).toEqual([`Hello on ${app}`])
      expect((await messages(matchId)).find((row) => row.id === messageId)?.status).toBe("sent")
      fake.chats[0].bubbles.push({ direction: "in", text: "Nice" })
      expect((await run(account, "read-conversation", { matchId, chatId })).result).toMatchObject({ newFromThem: 1 })
      expect(fake.steps.some((step) => step.kind === "open-app")).toBe(false)
      expect(appHasWalk(app, "read-matches")).toBe(false)
    }
  })

  it("part 5: they wrote again before the AI's message was typed, so nothing is typed and it is taken away", async () => {
    const { account, matchId, chatId, fake } = await moved("whatsapp", [{ direction: "in", text: "Found you" }])
    const messageId = await write(matchId, chatId, "Hey!", "ai")
    fake.chats[0].bubbles.push({ direction: "in", text: "Actually, are you free Friday?" })
    const walk = await run(account, "send-message", { matchId, chatId, messageId })
    expect(walk.result).toMatchObject({ sent: false, theyWroteAgain: true })
    expect(fake.sent).toEqual([])
    expect((await messages(matchId)).filter((row) => row.chatId === chatId).map((row) => row.text)).toEqual(["Found you", "Actually, are you free Friday?"])
  })

  it("part 5: the member's own message waits for them to read what came first", async () => {
    const { account, matchId, chatId, fake } = await moved("whatsapp", [{ direction: "in", text: "Found you" }])
    const messageId = await write(matchId, chatId, "Hey!")
    fake.chats[0].bubbles.push({ direction: "in", text: "Wait" })
    await run(account, "send-message", { matchId, chatId, messageId })
    expect(fake.sent).toEqual([])
    const kept = (await messages(matchId)).find((row) => row.id === messageId)
    expect([kept?.status, kept?.error]).toEqual(["failed", "Noor wrote again before this was typed. Read it first, then send yours if it still fits."])
  })

  it("part 33: short messages go one after another, and the rest stop when they write in between", async () => {
    const { account, matchId, chatId, fake } = await moved("whatsapp", [{ direction: "in", text: "Found you" }])
    const ids: string[] = []
    for (const text of ["Ha", "So the bakery was closed", "Again"]) ids.push(await write(matchId, chatId, text, "ai"))
    fake.before = ({ kind }) => {
      if (kind === "read-screen" && fake.sent.length === 2) fake.chats[0].bubbles.push({ direction: "in", text: "No way" })
    }
    const walk = await run(account, "send-message", { matchId, chatId, messageId: ids[0], then: ids.slice(1) })
    expect(fake.sent).toEqual(["Ha", "So the bakery was closed"])
    expect(walk.result).toMatchObject({ sent: false, messages: 2, theyWroteAgain: true })
    const waits = fake.steps.filter((step) => step.kind === "read-screen").map((step) => Number(step.payload.settleMs))
    expect(waits.every((wait) => wait >= 5_000 && wait <= 20_000)).toBe(true)
    expect((await messages(matchId)).filter((row) => row.chatId === chatId).map((row) => [row.text, row.status])).toEqual([
      ["Found you", "sent"],
      ["Ha", "sent"],
      ["So the bakery was closed", "sent"],
      ["No way", "sent"],
    ])
  })

  it("part 3: a chat that is not theirs is not read, not typed in, and the app's search finds only the saved contact", async () => {
    const { account, matchId, chatId, fake } = await moved("whatsapp", [], "Layla")
    const messageId = await write(matchId, chatId, "Hey, it's Tyler")
    const walk = await run(account, "send-message", { matchId, chatId, messageId })
    expect(walk.status).toBe("failed")
    expect(walk.error).toContain("WhatsApp shows Layla for this number, not Noor")
    expect(fake.sent).toEqual([])
    // Part 16: the name is on the lead, and the member's second Send goes there.
    expect((await t.db.select().from(dateChats).where(eq(dateChats.id, chatId)))[0].shownName).toBe("Layla")
    const again = await write(matchId, chatId, "Hey, it's Tyler!")
    expect((await run(account, "send-message", { matchId, chatId, messageId: again })).status).toBe("done")

    fake.linkBroken = true
    fake.chats[0].header = "Noor (Tinder)"
    await t.db.update(dateChats).set({ contactName: "Noor (Tinder)" }).where(eq(dateChats.id, chatId))
    expect((await run(account, "read-conversation", { matchId, chatId })).status).toBe("done")
  })

  it("part 3: a list with a lead and three other people leaves no trace of the three", async () => {
    const { account, matchId, chatId, fake } = await moved("whatsapp", [{ direction: "in", text: "Found you" }], "Noor (Tinder)")
    await t.db.update(dateChats).set({ contactName: "Noor (Tinder)" }).where(eq(dateChats.id, chatId))
    fake.linkBroken = true
    r2.clear()
    // Through the real queue, where the phone's answers are written down, and not a stand-in for it.
    const phone = { id: t.phoneId, userId: t.userId, workspaceId: t.workspaceId, key: "k", name: "Pixel 8a" }
    const answered: string[] = []
    const drive = async (kind: Parameters<typeof callPhone>[2], payload: Record<string, unknown>, limit: number): Promise<PhoneAnswer> => {
      const asked = callPhone(phone, walkId, kind, payload, limit, t.db, { pollMs: 5 })
      let handed = (await nextAction(phone, { waitSeconds: 0, watching: false }, t.db)).action
      while (!handed) handed = (await nextAction(phone, { waitSeconds: 0, watching: false }, t.db)).action
      const { answer, screenshot } = await fake.drive(handed.kind, handed.payload)
      answered.push(JSON.stringify(answer))
      await finishAction(phone, { id: handed.id, ok: true, answer, error: "", screenshot }, t.db)
      return asked
    }
    let walkId = ""
    const listed = async (kind: Kind, input: Record<string, unknown>) => {
      await queueWalk({ userId: t.userId, accountId: account.id, phoneId: t.phoneId, kind, input, askedBy: "member" }, t.db, t.clock)
      const walk = (await claimNextWalk(t.phoneId, t.db, t.clock))!
      walkId = walk.id
      await runWalk(walk, t.db, { drive, now: () => t.clock })
      return (await t.walksOf(account)).find((row) => row.id === walk.id)!
    }
    expect((await listed("read-conversation", { matchId, chatId })).status).toBe("done")
    expect((await listed("who-is-signed-in", {})).status).toBe("done")
    // One that fails with the list on the screen keeps its reason and no picture.
    fake.chats[0].header = "Somebody else"
    expect((await listed("read-conversation", { matchId, chatId })).status).toBe("failed")
    fake.signedIn = false
    expect((await listed("who-is-signed-in", {})).status).toBe("failed")

    expect(answered.some((answer) => answer.includes("Dentist"))).toBe(true)
    const everything: string[] = []
    const tables = await t.client.query<{ name: string }>("select tablename as name from pg_tables where schemaname = 'public'")
    for (const { name } of tables.rows) everything.push(JSON.stringify((await t.client.query(`select * from "${name}"`)).rows))
    const kept = everything.join("\n")
    for (const { name, preview } of FAMILY) {
      expect(kept).not.toContain(name)
      expect(kept).not.toContain(preview)
    }
    expect((await t.db.select().from(datePhoneActions)).every((row) => row.answer === null && row.screenshot === null)).toBe(true)
    expect(await t.db.select().from(datePictures)).toEqual([])
    expect(r2.size).toBe(0)
  }, 20_000)

  it("a signed-out screen stops that chat app only", async () => {
    const { account, matchId, chatId, fake } = await moved("whatsapp", [])
    fake.signedIn = false
    await run(account, "read-conversation", { matchId, chatId })
    const [stopped] = await t.db.select().from(dateAccounts).where(eq(dateAccounts.id, account.id))
    expect(stopped.stoppedReason).toBe("not_signed_in")
    expect((await t.accountRow()).stoppedReason).toBeNull()
  })

  it("their words in a chat never stop the app", async () => {
    const { account, matchId, chatId } = await moved("whatsapp", [{ direction: "in", text: "ugh my account was banned" }], "Noor", [])
    expect((await run(account, "read-conversation", { matchId, chatId })).status).toBe("done")
  })

  it("part 6: the test passes once its message is read back in the member's own chat, and nowhere else", async () => {
    const account = await t.chatApp("whatsapp", {}, { testedAt: null })
    const fake = new FakeChatApp("whatsapp", [{ address: "+14165550100", header: "Tyler (You)", bubbles: [] }], FAMILY)
    t.drive = fake.drive
    expect((await run(account, "test-chat", { address: "+14165550100", version: "2.26.1" })).status).toBe("done")
    const [row] = await t.db.select().from(dateAccounts).where(eq(dateAccounts.id, account.id))
    expect([row.testedAt?.getTime(), row.versionChecked]).toEqual([t.clock.getTime(), "2.26.1"])

    fake.chats[0].header = "Aunt May"
    const other = await run(account, "test-chat", { address: "+14165550100", version: "2.26.2" })
    expect([other.status, other.error.includes("Aunt May")]).toEqual(["failed", false])
    expect(fake.sent).toHaveLength(1)
  })

  it("part 15: a number that is not on the app is marked, and the message says so", async () => {
    const { account, matchId, chatId, fake } = await moved("whatsapp", [])
    fake.chats = []
    const messageId = await write(matchId, chatId, "Hey, it's Tyler")
    expect((await run(account, "send-message", { matchId, chatId, messageId })).error).toBe("Noor is not on WhatsApp.")
    expect((await t.db.select().from(dateChats).where(eq(dateChats.id, chatId)))[0].unreachableAt).not.toBeNull()
    expect((await messages(matchId)).find((row) => row.id === messageId)?.status).toBe("failed")
  })

  it("parts 14, 17, 30, 37, 40, 58 and 59: a contact, a block, a message taken back, their photo, a heart, Seen and a photo of ours", async () => {
    await t.db.update(datePhones).set({ can: ["open-link", "contacts", "share-photo"] }).where(eq(datePhones.id, t.phoneId))
    const { account, matchId, chatId, fake } = await moved("whatsapp", [{ direction: "in", text: "Look" }, { direction: "in", text: "", photo: true }, { direction: "out", text: "Lovely dog" }], "Noor", [])
    fake.chats[0].seen = "Seen 9:16 PM"
    fake.contacts.add("Noor (Tinder)")
    await run(account, "save-contact", { matchId, chatId })
    expect((await t.db.select().from(dateChats).where(eq(dateChats.id, chatId)))[0].contactName).toBe("Noor 2 (Tinder)")

    expect((await run(account, "read-conversation", { matchId, chatId })).result).toMatchObject({ photos: 1 })
    const [look, photo, ours] = (await messages(matchId)).filter((row) => row.chatId === chatId)
    expect([photo.text, photo.photoId !== null, ours.seenWords]).toEqual(["Sent a photo", true, "Seen 9:16 PM"])

    expect((await run(account, "react", { matchId, chatId, messageId: look.id })).status).toBe("done")
    expect(fake.chats[0].bubbles[0].reaction).toBe("❤️")
    expect((await run(account, "take-back", { matchId, chatId, messageId: ours.id })).status).toBe("done")
    expect(fake.chats[0].bubbles.map((bubble) => bubble.text)).toEqual(["Look", ""])

    const sending = await t.message(matchId, "out", "Sent a photo", 9, { chatId, kind: "photo", photoId: "my-photo", status: "sending", sentAt: null })
    const before = await t.matchRow(matchId)
    t.clock = new Date(t.clock.getTime() + 60_000)
    expect((await run(account, "send-photo", { matchId, chatId, messageId: sending })).status).toBe("done")
    // A photo is a message like any other: the lead moved on, and it is counted.
    const after = await t.matchRow(matchId)
    expect([after.lastMessageAt, after.messagesFromUs]).toEqual([t.clock, before.messagesFromUs + 1])
    expect(fake.steps.find((step) => step.kind === "share-photo")?.payload).toMatchObject({ photo: "my-photo", address: NOOR })

    // The app went back to the chat with no question asked: nobody knows whether they are blocked, so Date does not say so.
    fake.asksBeforeBlocking = false
    const unsure = await run(account, "block", { matchId, chatId })
    expect([unsure.status, unsure.error]).toEqual(["failed", "WhatsApp did not ask to confirm the block, so Noor may not be blocked. Look at the phone, then try again."])
    expect([(await t.matchRow(matchId)).endedAt, (await t.db.select().from(dateChats).where(eq(dateChats.id, chatId)))[0].blockedAt]).toEqual([null, null])
    fake.asksBeforeBlocking = true
    expect((await run(account, "block", { matchId, chatId })).status).toBe("done")
    expect(fake.chats[0].blocked).toBe(true)
    expect(appHasWalk("text", "take-back")).toBe(false)
    expect(appHasWalk("text", "react")).toBe(false)
  })

})
