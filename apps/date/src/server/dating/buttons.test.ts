import { describe, expect, it, vi } from "vitest"

// R2, in memory: kept pictures are written and read through it.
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

import { fakeProfile, FakeFacebook } from "@/server/facebook/fixtures/fake-facebook"
import { FACEBOOK_SCREENS } from "@/server/facebook/screen-words"
import { TINDER_SCREENS } from "@/server/tinder/app-screens"
import { fakeCard, FakeTinder } from "@/server/tinder/fixtures/fake-tinder"
import { claimNextWalk, queueWalk, resumeApp, runWalk } from "@/server/tinder/jobs"
import { dateProfiles } from "@/server/tinder/schema"
import { createOutgoingMessage } from "@/server/tinder/store"

import { appButtons, forgetButton, teachButton } from "./buttons"
import { datingTest, goodCard, MINUTE } from "./fixtures/dating-test"

type Kind = Parameters<typeof queueWalk>[0]["kind"]

function runner(t: ReturnType<typeof datingTest>) {
  /** Puts a walk on the list and runs the list until it has run. */
  return async (kind: Kind, input: Record<string, unknown> = {}) => {
    t.clock = new Date(t.clock.getTime() + 20_000)
    const id = await queueWalk({ userId: t.userId, accountId: t.account.id, phoneId: t.phoneId, kind, input, askedBy: "member" }, t.db, t.clock)
    return finish(id)
  }
  async function finish(id: string) {
    for (let tries = 0; tries < 10; tries += 1) {
      const walk = await claimNextWalk(t.phoneId, t.db, t.clock)
      if (!walk) break
      await runWalk(walk, t.db, { drive: t.drive, now: () => t.clock })
      if (walk.id === id) break
    }
    return (await t.walks()).find((walk) => walk.id === id)!
  }
}

/** Task "features/10", Parts 15, 16 and 32, against the hand-made screens of both apps. */
describe("on Tinder", () => {
  const t = datingTest()
  const run = runner(t)
  const chats = [{ name: "Noor", preview: "Hey", isNew: false, bubbles: [{ direction: "in" as const, text: "Hey" }], profile: fakeCard("Noor", { photos: 3 }) }]

  describe("part 15, a match's profile read from the chat", () => {
    it("gives a chat with no card one, scores it, and a second pass asks for nothing", async () => {
      const fake = new FakeTinder({ cards: [fakeCard("Maya")], chats })
      t.drive = fake.drive
      const id = await t.chat([["in", "Hey"]], { profileId: null, notesReadThrough: 1, draft: "Hi" })
      t.answers.push(goodCard)
      await t.pass()
      await t.pass()
      const card = await t.cardRow((await t.matchRow(id)).profileId!)
      expect(card).toMatchObject({ name: "Noor", age: 27, source: "chat", swipe: "none", distance: "3 kilometres away", verified: true, job: "Graphic designer at Studio North", aiScore: 82 })
      expect(card.photoIds).toHaveLength(3)
      expect(card.sections.map((section) => section.heading)).toContain("Interests")
      // Nobody was swiped, and the phone is back on the chat list.
      expect([fake.liked, fake.passed, fake.sent]).toEqual([[], [], []])
      expect(fake.screen).toBe("chats")
      for (let passes = 0; passes < 3; passes += 1) await t.pass(MINUTE)
      expect(await t.walks("read-match-profile")).toHaveLength(1)
    })

    it("ties the chat to the card Date already liked, by name, age and face, instead of a new one", async () => {
      const fake = new FakeTinder({ cards: [fakeCard("Noor", { photos: 3 })], chats })
      t.drive = fake.drive
      await run("read-card")
      const [liked] = await t.db.select().from(dateProfiles)
      expect((await run("like", { profileId: liked.id })).status).toBe("done")
      const id = await t.chat([["in", "Hey"]], { profileId: null })
      expect((await run("read-match-profile", { matchId: id })).status).toBe("done")
      expect((await t.matchRow(id)).profileId).toBe(liked.id)
      expect(await t.db.select().from(dateProfiles)).toHaveLength(1)
    })

    it("keeps nothing when the tap opens no profile, and tries again a day later, three times at most", async () => {
      const fake = new FakeTinder({ cards: [fakeCard("Maya")], chats: [{ ...chats[0], profile: undefined }] })
      t.drive = fake.drive
      const id = await t.chat([["in", "Hey"]], { profileId: null, notesReadThrough: 1, draft: "Hi" })
      for (let day = 0; day < 5; day += 1) {
        await t.pass()
        await t.pass(24 * 60 * MINUTE)
      }
      const walks = await t.walks("read-match-profile")
      expect(walks).toHaveLength(3)
      expect(walks[0]).toMatchObject({ status: "failed", error: "Could not open Noor's profile from the chat on Tinder. The words for it may have changed." })
      expect((await t.matchRow(id)).profileId).toBeNull()
      expect(await t.db.select().from(dateProfiles)).toHaveLength(0)
    })
  })

  it("part 16, types at a person's pace, with the time that takes", async () => {
    const fake = new FakeTinder({ chats })
    t.drive = fake.drive
    const id = await t.chat([["in", "Hey"]])
    const words = "Best bakery in the city, go. I will judge you on the answer."
    expect(words).toHaveLength(60)
    const messageId = await createOutgoingMessage(id, words, "member", { proposesDate: false }, t.db, t.clock)
    expect((await run("send-message", { matchId: id, messageId })).status).toBe("done")
    expect(fake.sent).toEqual([words])
    const typed = fake.steps.find((step) => step.kind === "type")!.payload
    expect(typed).toMatchObject({ text: words, letterMs: 165 })
    // 60 letters in about ten seconds.
    expect((Number(typed.letterMs) * words.length) / 1_000).toBeCloseTo(9.9)
  })

  describe("part 32, a missing button", () => {
    it("is found again by one click and one check, with no code change", async () => {
      const fake = new FakeTinder({ cards: [fakeCard("Maya")], chats, sendLabel: "Paper plane" })
      t.drive = fake.drive
      await run("check-labels", { version: "15.1" })
      expect(await t.accountRow()).toMatchObject({ stoppedReason: "app_changed", stoppedWords: "Can't find: Send button" })
      const { missing } = await appButtons(t.account.id, TINDER_SCREENS, t.db)
      expect(missing).toMatchObject([{ button: "send", name: "Send button", pictureId: expect.any(String) }])
      const box = missing[0].screen.boxes.findIndex((one) => one.label === "Paper plane")
      expect(await teachButton(t.account.id, "send", box, t.db, t.clock)).toEqual({ stillMissing: false })
      const check = await resumeApp(await t.accountRow(), t.db, t.clock)
      expect(check).toBeTruthy()
      const walk = await claimNextWalk(t.phoneId, t.db, t.clock)
      await runWalk(walk!, t.db, { drive: t.drive, now: () => t.clock })
      expect((await t.accountRow()).stoppedReason).toBeNull()
      // What was taught is used by the walk that sends.
      const id = await t.chat([["in", "Hey"]])
      const messageId = await createOutgoingMessage(id, "Hello there", "member", { proposesDate: false }, t.db, t.clock)
      expect((await run("send-message", { matchId: id, messageId })).status).toBe("done")
      expect(fake.sent).toEqual(["Hello there"])
      expect((await appButtons(t.account.id, TINDER_SCREENS, t.db))).toMatchObject({ missing: [], learned: [{ button: "send", words: "Paper plane" }] })
      await forgetButton(t.account.id, "send", t.db)
      expect((await appButtons(t.account.id, TINDER_SCREENS, t.db)).learned).toEqual([])
    })

    it("keeps the screen of a send that failed for its button, sends nothing, and never keeps words from the message box", async () => {
      const fake = new FakeTinder({ cards: [fakeCard("Maya")], chats, sendLabel: "Paper plane" })
      t.drive = fake.drive
      const id = await t.chat([["in", "Hey"]])
      const messageId = await createOutgoingMessage(id, "My private words", "member", { proposesDate: false }, t.db, t.clock)
      expect((await run("send-message", { matchId: id, messageId })).status).toBe("failed")
      const { missing } = await appButtons(t.account.id, TINDER_SCREENS, t.db)
      expect(missing.map((one) => one.button)).toEqual(["send"])
      expect(JSON.stringify(missing[0].screen)).not.toContain("My private words")
      expect(fake.sent).toEqual([])
      // Every button is looked for right after it, out of the conversation the send left open, and one still missing stops the app.
      const check = await claimNextWalk(t.phoneId, t.db, t.clock)
      expect(check).toMatchObject({ kind: "check-labels", askedBy: "ai" })
      await runWalk(check!, t.db, { drive: t.drive, now: () => t.clock })
      expect(await t.accountRow()).toMatchObject({ stoppedReason: "app_changed", stoppedWords: "Can't find: Send button" })
      expect(await claimNextWalk(t.phoneId, t.db, t.clock)).toBeNull()
    })

    it("lets go of the picture when the check finds every button after all", async () => {
      const fake = new FakeTinder({ cards: [fakeCard("Maya")], chats, sendLabel: "Paper plane" })
      t.drive = fake.drive
      const id = await t.chat([["in", "Hey"]])
      const messageId = await createOutgoingMessage(id, "Hello there", "member", { proposesDate: false }, t.db, t.clock)
      expect((await run("send-message", { matchId: id, messageId })).status).toBe("failed")
      t.drive = new FakeTinder({ cards: [fakeCard("Maya")], chats }).drive
      const check = await claimNextWalk(t.phoneId, t.db, t.clock)
      await runWalk(check!, t.db, { drive: t.drive, now: () => t.clock })
      expect((await t.accountRow()).stoppedReason).toBeNull()
      expect((await appButtons(t.account.id, TINDER_SCREENS, t.db)).missing).toEqual([])
    })

    it("refuses a box with nothing to find it by, a box like another one, and a click with no picture", async () => {
      const fake = new FakeTinder({ cards: [fakeCard("Maya")], chats, sendLabel: "" })
      t.drive = fake.drive
      await run("check-labels", { version: "15.1" })
      const { missing } = await appButtons(t.account.id, TINDER_SCREENS, t.db)
      const nameless = missing[0].screen.boxes.findIndex((one) => !one.text && !one.label && !one.name)
      await expect(teachButton(t.account.id, "send", nameless, t.db, t.clock)).rejects.toThrow("no words and no label")
      await expect(teachButton(t.account.id, "send", 999, t.db, t.clock)).rejects.toThrow("That picture is gone.")
      await expect(teachButton(t.account.id, "like", 0, t.db, t.clock)).rejects.toThrow("That picture is gone.")
    })
  })
})

describe("on Facebook Dating", () => {
  const t = datingTest("facebook")
  const run = runner(t)
  const chats = [{ name: "Ines", preview: "Hey", isNew: false, bubbles: [{ direction: "in" as const, text: "Hey" }], profile: fakeProfile("Ines") }]

  it("part 15, reads the long profile from the chat with no Like or Pass on it, and stays inside Dating", async () => {
    const fake = new FakeFacebook({ profiles: [fakeProfile("Maya")], chats })
    t.drive = fake.drive
    const id = await t.chat([["in", "Hey"]], { theirName: "Ines", profileId: null })
    const walk = await run("read-match-profile", { matchId: id })
    expect([walk.status, walk.error]).toEqual(["done", ""])
    const card = await t.cardRow((await t.matchRow(id)).profileId!)
    expect(card).toMatchObject({ name: "Ines", age: 29, source: "chat", swipe: "none", distance: "12 kilometres away", livesIn: "Toronto" })
    expect(card.photoIds).toHaveLength(3)
    expect(card.instagramPhotoIds).toHaveLength(2)
    expect(card.texts.join(" ")).toContain("Bakery crawl")
    expect([fake.liked, fake.passedNow, fake.outside, fake.screen]).toEqual([[], [], [], "matches"])
    expect((await t.accountRow()).stoppedReason).toBeNull()
  })

  it("part 32, checks every button after a send that failed for its own, out of the conversation it left open", async () => {
    t.drive = new FakeFacebook({ profiles: [fakeProfile("Maya")], chats, renamed: ["send"] }).drive
    const id = await t.chat([["in", "Hey"]], { theirName: "Ines" })
    const messageId = await createOutgoingMessage(id, "Hello there", "member", { proposesDate: false }, t.db, t.clock)
    expect(await run("send-message", { matchId: id, messageId })).toMatchObject({ status: "failed", error: expect.stringContaining("Send") })
    const check = await claimNextWalk(t.phoneId, t.db, t.clock)
    expect(check).toMatchObject({ kind: "check-labels", askedBy: "ai" })
    await runWalk(check!, t.db, { drive: t.drive, now: () => t.clock })
    expect(await t.accountRow()).toMatchObject({ stoppedReason: "app_changed", stoppedWords: "Can't find: Send button" })
  })

  it("part 32, names Facebook's own buttons and finds Send again after a click", async () => {
    const fake = new FakeFacebook({ profiles: [fakeProfile("Maya")], chats, renamed: ["send"] })
    t.drive = fake.drive
    await run("check-labels", { version: "500" })
    expect((await t.accountRow()).stoppedWords).toBe("Can't find: Send button")
    const { missing } = await appButtons(t.account.id, FACEBOOK_SCREENS, t.db)
    await teachButton(t.account.id, "send", missing[0].screen.boxes.findIndex((one) => one.label === "Arrow"), t.db, t.clock)
    await resumeApp(await t.accountRow(), t.db, t.clock)
    const walk = await claimNextWalk(t.phoneId, t.db, t.clock)
    await runWalk(walk!, t.db, { drive: t.drive, now: () => t.clock })
    expect((await t.accountRow()).stoppedReason).toBeNull()
  })
})
