import type { PGlite } from "@electric-sql/pglite"
import { getTableColumns, getTableName, is, Table } from "drizzle-orm"
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import type { TestDatabase } from "@/server/test-support"

/** Who is signed in, and on which site: every server function below runs as them. */
const here = vi.hoisted(() => ({ userId: "", workspaceId: "" }))
/** The Google Calendar sign-in the browser started, and what was connected in the end. */
const google = vi.hoisted(() => ({ startedBy: null as null | { userId: string; workspaceId: string }, connected: [] as unknown[] }))

// The server functions called straight through, with the signed-in member the guard would have put there.
vi.mock("@tanstack/react-start", async (importOriginal) => {
  type Handler = (ctx: { data: unknown; context: { user: { id: string } } }) => unknown
  const builder = (parse: (value: unknown) => unknown = (value) => value) => ({
    inputValidator: (schema: { parse: (value: unknown) => unknown }) => builder((value) => schema.parse(value)),
    middleware: () => builder(parse),
    handler:
      (fn: Handler) =>
      async (ctx: { data?: unknown } = {}) =>
        fn({ data: parse(ctx.data), context: { user: { id: here.userId } } }),
  })
  return { ...(await importOriginal<typeof import("@tanstack/react-start")>()), createServerFn: () => builder(), createServerOnlyFn: (fn: unknown) => fn }
})
vi.mock("@/server/workspaces/for-request", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/workspaces/for-request")>()),
  workspaceIdForRequest: async () => here.workspaceId,
}))
vi.mock("@/server/auth/security", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/auth/security")>()),
  findCurrentUser: async () => ({ id: here.userId }),
}))
vi.mock("@/server/dating/google-calendar", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/dating/google-calendar")>()),
  takeCalendarHandshake: () => (google.startedBy ? { ...google.startedBy, verifier: "verifier" } : null),
  finishCalendarConnect: async (member: unknown) => {
    google.connected.push(member)
  },
}))
vi.mock("@/server/media/storage", () => ({
  R2StorageNotConfiguredError: class extends Error {},
  uploadToR2: vi.fn(async () => {}),
  getFromR2: vi.fn(async () => ({ Body: undefined })),
  deleteFromR2: vi.fn(async () => {}),
}))

import * as apps from "@/lib/api/dating/apps"
import * as chats from "@/lib/api/dating/chats"
import * as dashboard from "@/lib/api/dating/dashboard"
import * as leads from "@/lib/api/dating/leads"
import * as moves from "@/lib/api/dating/moves"
import * as ownProfile from "@/lib/api/dating/own-profile"
import * as page from "@/lib/api/dating/page"
import * as phone from "@/lib/api/dating/phone"
import * as settings from "@/lib/api/dating/settings"
import { DEFAULT_DATING_RULES, DEFAULT_DATING_YOU } from "@/lib/dating/settings"
import { uuid } from "@/server/auth/security"
import { readPicture } from "@/server/phone/pictures"
import { Route as GoogleCallback } from "@/routes/api/dating/google-calendar_.callback"
import { Route as PictureRoute } from "@/routes/api/dating/picture.$pictureId"
import * as phoneSchema from "@/server/phone/schema"
import { insertAccount } from "@/server/tinder/fixtures/accounts"
import * as tinderSchema from "@/server/tinder/schema"
import { createTestDatabase, insertUser, insertWorkspace } from "@/server/test-support"

import type { DatingMember } from "./members"
import { datingSavedViewScreen } from "./saved-views"
import * as datingSchema from "./schema"

/**
 * Nothing is "open" for a member on the server any more (task
 * "features/09-one-dashboard-for-all-apps"), so every server function proves
 * for itself that what the browser named is that member's, on the site they
 * are on. Every one that takes an id is called here with somebody else's, and
 * with the member's own from their other site.
 */

const T0 = new Date("2099-01-01T12:00:00Z")
const DATE_TABLES = [datingSchema, tinderSchema, phoneSchema].flatMap((module) => Object.values(module as Record<string, unknown>)).filter((value): value is Table => is(value, Table) && getTableName(value).startsWith("date_"))

let client: PGlite
let db: TestDatabase
let owner: DatingMember
let ids: Record<"card" | "match" | "message" | "waiting" | "batch" | "chat" | "stranger" | "phone" | "picture", string>
/** The two people who may touch none of it. */
let others: Array<{ who: string; as: DatingMember }>

beforeAll(async () => {
  vi.stubEnv("CUSTOM_SHELL_SECRET_ENCRYPTION_KEY", "a key for these tests only")
  const made = await createTestDatabase()
  client = made.client
  db = made.db
  owner = { userId: (await insertUser(db)).id, workspaceId: (await insertWorkspace(db)).id }
  const stranger = { userId: (await insertUser(db)).id, workspaceId: owner.workspaceId }
  const elsewhere = { userId: owner.userId, workspaceId: (await insertWorkspace(db)).id }
  others = [
    { who: "another member", as: stranger },
    { who: "the same member on another site", as: elsewhere },
  ]
  ids = { card: uuid(), match: uuid(), message: uuid(), waiting: uuid(), batch: uuid(), chat: uuid(), stranger: uuid(), phone: uuid(), picture: uuid() }
  await db.insert(phoneSchema.datePhones).values({ id: ids.phone, ...owner, name: "Pixel 8a", keyEncrypted: "paired", timeZone: "UTC", lastSeenAt: T0 })
  const account = await insertAccount(db, { ...owner, phoneId: ids.phone, app: "facebook" })
  await insertAccount(db, owner)
  await db.insert(phoneSchema.datePictures).values({ id: ids.picture, userId: owner.userId, kind: "photo", sha256: "a".repeat(64) })
  await db.insert(tinderSchema.dateProfiles).values({ id: ids.card, ...owner, accountId: account.id, phoneId: ids.phone, name: "Ruth", swipe: "pass", photoIds: [ids.picture], readAt: T0 })
  await db.insert(tinderSchema.dateMatches).values({ id: ids.match, ...owner, accountId: account.id, phoneId: ids.phone, theirName: "Ruth", draft: "Hi", flaggedReason: "scam", dateAcceptedAt: T0, unreadCount: 1 })
  const whatsapp = await insertAccount(db, { ...owner, phoneId: ids.phone, app: "whatsapp" as never })
  await db.insert(tinderSchema.dateChats).values({ id: ids.chat, ...owner, matchId: ids.match, accountId: whatsapp.id, app: "whatsapp", address: "+16475550111", startedAt: T0, unreadCount: 1 })
  await db.insert(tinderSchema.dateStrangers).values({ id: ids.stranger, ...owner, accountId: whatsapp.id, senderMark: "m", sender: "Ruth", words: "Hey" })
  await db.insert(tinderSchema.dateMessages).values({ id: ids.message, userId: owner.userId, matchId: ids.match, direction: "out", sentBy: "member", text: "Hi", hash: "h", status: "sent", position: 1, createdAt: T0 })
  await db.insert(tinderSchema.dateMessages).values({ id: ids.waiting, userId: owner.userId, matchId: ids.match, direction: "out", sentBy: "member", text: "Said something later", hash: "w", status: "later", sendAt: new Date(T0.getTime() + 86_400_000), batchId: ids.batch, position: 2, createdAt: T0 })
})

afterAll(async () => {
  vi.unstubAllEnvs()
  await client.close()
})

beforeEach(() => {
  Object.assign(here, owner)
})

/** Every row of every Date table, so a refusal that wrote something first is caught. */
async function everything() {
  const rows = await Promise.all(DATE_TABLES.map(async (table) => [getTableName(table), await db.select(getTableColumns(table)).from(table)]))
  return JSON.stringify(rows)
}

const refusedAs = async (as: DatingMember, call: () => Promise<unknown>) => {
  Object.assign(here, as)
  return call().then(
    () => "let through",
    (error: Error) => error.message
  )
}

/** Every server function given a card, a chat or a phone, with what refuses it. */
const NAMED: Record<string, { call: () => Promise<unknown>; words: string }> = {
  loadDatingProfile: { call: () => dashboard.loadDatingProfile(ids.card), words: "That card is gone." },
  swipeCard: { call: () => dashboard.swipeCard(ids.card, "like"), words: "That card is gone." },
  likeFromSecondLook: { call: () => dashboard.likeFromSecondLook(ids.card), words: "That card is gone." },
  readCardAgain: { call: () => dashboard.readCardAgain(ids.card), words: "That card is gone." },
  answerSame: { call: () => dashboard.answerSame(ids.card, true), words: "That card is gone." },
  separateThem: { call: () => dashboard.separateThem(ids.card), words: "That card is gone." },
  loadDatingMatch: { call: () => dashboard.loadDatingMatch(ids.match), words: "That match is gone." },
  refreshConversation: { call: () => dashboard.refreshConversation(ids.match, null), words: "That match is gone." },
  unmatchOnPhone: { call: () => dashboard.unmatchOnPhone(ids.match), words: "That match is gone." },
  reportScam: { call: () => dashboard.reportScam(ids.match), words: "That match is gone." },
  sendFromPhone: { call: () => dashboard.sendFromPhone(ids.match, null, "Hi"), words: "That match is gone." },
  regenerateDraft: { call: () => dashboard.regenerateDraft(ids.match), words: "That match is gone." },
  answerAiQuestion: { call: () => dashboard.answerAiQuestion(ids.match, "Yes"), words: "That match is gone." },
  letAiDraftAgain: { call: () => dashboard.letAiDraftAgain(ids.match), words: "That match is gone." },
  redraftWithTone: { call: () => chats.redraftWithTone(ids.match, "shorter"), words: "That match is gone." },
  showThreeDrafts: { call: () => chats.showThreeDrafts(ids.match), words: "That match is gone." },
  tidyMyReply: { call: () => chats.tidyMyReply(ids.match, "hey"), words: "That match is gone." },
  saveMatchFact: { call: () => chats.saveMatchFact(ids.match, null, "Has a dog"), words: "That match is gone." },
  deleteMatchFact: { call: () => chats.deleteMatchFact(ids.match, "f1"), words: "That match is gone." },
  restoreMatchFact: { call: () => chats.restoreMatchFact(ids.match, "f1"), words: "That match is gone." },
  saveMatchNote: { call: () => chats.saveMatchNote(ids.match, "Note"), words: "That match is gone." },
  setAiDraftsHere: { call: () => chats.setAiDraftsHere(ids.match, false), words: "That match is gone." },
  sendItNow: { call: () => dashboard.sendItNow(ids.match, ids.batch), words: "It is already on its way to the phone." },
  undoSend: { call: () => dashboard.undoSend(ids.batch), words: "It is already on its way to the phone." },
  reactWithHeart: { call: () => dashboard.reactWithHeart(ids.match), words: "That match is gone." },
  saveMatchJoke: { call: () => chats.saveMatchJoke(ids.match, "j1", ""), words: "That match is gone." },
  restoreMatchJoke: { call: () => chats.restoreMatchJoke(ids.match, "j1"), words: "That match is gone." },
  saveLeadZone: { call: () => chats.saveLeadZone(ids.match, "Asia/Saigon"), words: "That match is gone." },
  deletePhotoFromChat: { call: () => chats.deletePhotoFromChat(ids.match, ids.message), words: "That match is gone." },
  askWhatTheyMeant: { call: () => chats.askWhatTheyMeant(ids.match, ids.message), words: "That match is gone." },
  catchUpOnChat: { call: () => chats.catchUpOnChat(ids.match), words: "That match is gone." },
  sayYesToMeeting: { call: () => chats.sayYesToMeeting(ids.match), words: "That match is gone." },
  moveLeadTo: { call: () => moves.moveLeadTo(ids.match, "whatsapp", "+14165550134"), words: "That match is gone." },
  moveLeadBack: { call: () => moves.moveLeadBack(ids.match), words: "That match is gone." },
  keepLeadHere: { call: () => moves.keepLeadHere(ids.match), words: "That match is gone." },
  letAiStartNow: { call: () => moves.letAiStartNow(ids.match), words: "That match is gone." },
  blockLead: { call: () => moves.blockLead(ids.match, "whatsapp"), words: "That match is gone." },
  takeBackMessage: { call: () => moves.takeBackMessage(ids.match, ids.message), words: "That match is gone." },
  answerStranger: { call: () => moves.answerStranger(ids.stranger, ids.match), words: "That question is answered already." },
  sayItsThem: { call: () => moves.sayItsThem(ids.match, [{ chatId: ids.chat, address: "+16475550111", shownName: "", shownPhotoId: null }]), words: "That match is gone." },
  strangerIsNoLead: { call: () => moves.strangerIsNoLead(ids.stranger), words: "That question is answered already." },
  loadForgottenToo: { call: () => leads.loadForgottenToo([{ cardId: ids.card, matchId: ids.match }]), words: "That match is gone." },
  forgetLead: { call: () => leads.forgetLead([{ cardId: ids.card, matchId: ids.match }]), words: "That match is gone." },
  markNotOver: { call: () => chats.markNotOver(ids.match), words: "That match is gone." },
  markLeadOver: { call: () => chats.markLeadOver(ids.match), words: "That match is gone." },
  dismissAiDraft: { call: () => chats.dismissAiDraft(ids.match), words: "That match is gone." },
  bringDraftBack: { call: () => chats.bringDraftBack(ids.match), words: "That match is gone." },
  saveDateOutcome: { call: () => chats.saveDateOutcome(ids.match, "well"), words: "That match is gone." },
  writeBriefAgain: { call: () => chats.writeBriefAgain(ids.match), words: "That match is gone." },
  dropLearned: { call: () => chats.dropLearned(ids.message), words: "That match is gone." },
  learnFromAgain: { call: () => chats.learnFromAgain(ids.message), words: "That match is gone." },
  putOffLead: { call: () => leads.putOffLead([{ cardId: ids.card, matchId: ids.match }], true), words: "That card is gone." },
  setLeadStar: { call: () => leads.setLeadStar([{ cardId: ids.card, matchId: ids.match }], true), words: "That card is gone." },
  renameLead: { call: () => leads.renameLead([{ cardId: ids.card, matchId: ids.match }], "Mine"), words: "That card is gone." },
  setLeadScore: { call: () => leads.setLeadScore([{ cardId: ids.card, matchId: ids.match }], 50), words: "That card is gone." },
  setWrongCall: { call: () => leads.setWrongCall(ids.card, true), words: "That card is gone." },
  saveDatePlan: { call: () => chats.saveDatePlan(ids.match, T0, "Bar Raval"), words: "That match is gone." },
  unpair: { call: () => phone.unpair(ids.phone), words: "That phone does not exist." },
  switchDateInControl: { call: () => phone.switchDateInControl(ids.phone, false), words: "That phone does not exist." },
  takePicture: { call: () => phone.takePicture(ids.phone), words: "That phone does not exist." },
  watchPhoneScreen: { call: () => phone.watchPhoneScreen(ids.phone), words: "That phone does not exist." },
  closePhoneScreen: { call: () => phone.closePhoneScreen(ids.phone), words: "That phone does not exist." },
  tapPhoneScreen: { call: () => phone.tapPhoneScreen(ids.phone, 1, 1), words: "That phone does not exist." },
  pressPhoneKey: { call: () => phone.pressPhoneKey(ids.phone, "back"), words: "That phone does not exist." },
}

/** Every server function given only an app: somebody with none of their own is told so, and the owner's is never reached. */
const BY_APP: Record<string, () => Promise<unknown>> = {
  pauseDatingApp: () => apps.pauseDatingApp("tinder", true),
  loadAppCounts: () => apps.loadAppCounts("tinder"),
  deleteDatingApp: () => apps.deleteDatingApp("tinder"),
  readCardInFront: () => dashboard.readCardInFront("tinder"),
  readMatchesNow: () => dashboard.readMatchesNow("tinder"),
  readMyProfile: () => dashboard.readMyProfile(),
  reviewMyProfile: () => dashboard.reviewMyProfile(),
  startSwiping: () => dashboard.startSwiping("tinder"),
  stopSwiping: () => dashboard.stopSwiping("tinder"),
  saveDatingRulesNow: () => settings.saveDatingRulesNow("tinder", DEFAULT_DATING_RULES),
  makePairCode: () => phone.makePairCode("tinder"),
  resume: () => phone.resume("tinder"),
  teachAppButton: () => phone.teachAppButton("tinder", "send", 0),
  forgetAppButton: () => phone.forgetAppButton("tinder", "send"),
  sharePhone: () => phone.sharePhone("tinder", ids.phone),
  applyProfileSuggestion: () => ownProfile.applyProfileSuggestion({ kind: "photos" }),
  undoProfileApply: () => ownProfile.undoProfileApply(),
  startFirstPhotoTest: () => ownProfile.startFirstPhotoTest(),
  stopFirstPhotoTest: () => ownProfile.stopFirstPhotoTest(),
}

/** What takes no id and no app: it can only ever be about the member signed in. */
const THEIR_OWN = [
  "loadDatingDashboard", "loadGoogleCalendar", "disconnectGoogleCalendar", "askDate", "loadPhoneScreen", "addSampleData", "removeSampleData",
  "pauseEverything", "loadDatingSettings", "saveDatingYouNow", "saveSpendCapNow", "savePauseSwipingNow", "markDaysOffNow", "saveMovingNow", "loadLearnedMessages", "answerInMyVoice",
]

/** What takes a list and skips what is not the member's, rather than refusing, or adds a new app of their own. */
const CHECKED_BELOW = ["setUpChatAppNow", "testChatAppNow", "addLeadByHand", "searchEveryMessage", "clearDeadMatchesNow", "loadDeadMatches", "addDatingApp", "markDatingMatchSeen", "sendDraftsNow"]

describe("whose it is", () => {
  it("has every server function of the dashboard on one of these lists", () => {
    const known = new Set([...Object.keys(NAMED), ...Object.keys(BY_APP), ...THEIR_OWN, ...CHECKED_BELOW])
    const all = [apps, chats, dashboard, leads, moves, ownProfile, phone, settings].flatMap((module) => Object.entries(module).filter(([, value]) => typeof value === "function").map(([name]) => name))
    expect(all.filter((name) => !known.has(name))).toEqual([])
    expect([...known].filter((name) => !all.includes(name))).toEqual([])
    // The left page's functions take no id at all.
    expect(Object.values(page).filter((value) => typeof value === "function").length).toBeGreaterThan(5)
  })

  it("refuses a card, a chat or a phone that is another member's, or from the member's other site, and changes nothing", async () => {
    const before = await everything()
    for (const { who, as } of others) {
      for (const [name, { call, words }] of Object.entries(NAMED)) {
        expect([who, name, await refusedAs(as, call)]).toEqual([who, name, words])
      }
    }
    expect(await everything()).toBe(before)
  })

  it("never reaches the owner's app by its name", async () => {
    const before = await everything()
    for (const { who, as } of others) {
      for (const [name, call] of Object.entries(BY_APP)) {
        expect([who, name, await refusedAs(as, call)]).toEqual([who, name, "Tinder is not set up any more."])
      }
    }
    expect(await everything()).toBe(before)
  })

  it("never uses the owner's chat app, and finds none of the owner's messages", async () => {
    const before = await everything()
    for (const { as } of others) {
      expect(await refusedAs(as, () => moves.testChatAppNow("whatsapp", "+14165550134"))).toBe("WhatsApp is not set up any more.")
      expect(await refusedAs(as, () => moves.addLeadByHand({ name: "Mai", app: "whatsapp", address: "+14165550134", about: "" }))).toBe("WhatsApp is not set up any more.")
      expect(await leads.searchEveryMessage("something")).toEqual([])
    }
    expect(await everything()).toBe(before)
    Object.assign(here, owner)
    expect(await leads.searchEveryMessage("SOMETHING")).toEqual([{ matchId: ids.match, chatId: null, messageId: ids.waiting, line: "Said something later" }])
  })

  it("skips somebody else's chats in a mass unmatch and a mass send", async () => {
    const before = await everything()
    for (const { as } of others) {
      Object.assign(here, as)
      expect((await chats.clearDeadMatchesNow([ids.match])).queued).toEqual([])
      expect(await chats.loadDeadMatches([ids.match])).toEqual([])
      expect(await leads.sendDraftsNow([{ matchId: ids.match, text: "Hi" }])).toMatchObject({ sent: [] })
      await dashboard.markDatingMatchSeen(ids.match, null)
      await dashboard.markDatingMatchSeen(ids.match, ids.chat)
    }
    expect(await everything()).toBe(before)
  })

  it("shows neither of them anything of the owner's", async () => {
    for (const { as } of others) {
      Object.assign(here, as)
      expect(await dashboard.loadDatingDashboard()).toMatchObject({ siteId: as.workspaceId, apps: [], leads: [], phones: [] })
      expect((await settings.loadDatingSettings()).rules).toEqual({})
      expect(await phone.loadPhoneScreen()).toEqual({ phones: [], walks: {}, buttons: {}, stops: {}, hasSamples: false })
    }
  })

  it("keeps You, the cap, Pause everything and the left page to the member who saved them", async () => {
    await settings.saveDatingYouNow({ ...DEFAULT_DATING_YOU, aboutMe: "The owner's" })
    await settings.saveSpendCapNow(44)
    await apps.pauseEverything(true)
    for (const { as } of others) {
      Object.assign(here, as)
      expect(await dashboard.loadDatingDashboard()).toMatchObject({ everythingPaused: false, spend: { capDollars: 20 } })
      expect((await settings.loadDatingSettings()).you.aboutMe).toBe("")
    }
    Object.assign(here, owner)
    expect(await dashboard.loadDatingDashboard()).toMatchObject({ everythingPaused: true, spend: { capDollars: 44 } })
    await apps.pauseEverything(false)
  })

  it("opens a picture for its own member only", async () => {
    const stranger = others[0].as
    expect(await readPicture(stranger.userId, ids.picture, db)).toBeNull()
    Object.assign(here, stranger)
    const { GET } = PictureRoute.options.server!.handlers as unknown as { GET: (ctx: { params: { pictureId: string } }) => Promise<Response> }
    expect((await GET({ params: { pictureId: ids.picture } })).status).toBe(404)
  })

  it("connects a Google Calendar only to the member who asked, on the site they asked from", async () => {
    const { GET } = GoogleCallback.options.server!.handlers as unknown as { GET: (ctx: { request: Request }) => Promise<Response> }
    const back = async () => (await GET({ request: new Request("http://localhost/api/dating/google-calendar/callback?state=s&code=c") })).headers.get("location")
    google.startedBy = owner
    for (const { as } of others) {
      Object.assign(here, as)
      expect(await back()).toBe("/admin/dating?google=failed")
    }
    expect(google.connected).toEqual([])
    Object.assign(here, owner)
    expect(await back()).toBe("/admin/dating?google=connected")
    expect(google.connected).toEqual([owner])
    google.startedBy = null
    expect(await back()).toBe("/admin/dating?google=failed")
  })

  it("keeps saved views against the site the member is on", async () => {
    await expect(datingSavedViewScreen.authorize({ userId: owner.userId, recordId: owner.workspaceId, database: db })).resolves.toBeUndefined()
    await expect(datingSavedViewScreen.authorize({ userId: owner.userId, recordId: others[1].as.workspaceId, database: db })).rejects.toThrow("Those views belong to another site.")
  })

  it("lets the owner through where the others were refused", async () => {
    expect(await refusedAs(owner, NAMED.saveMatchNote.call)).toBe("let through")
    expect(await refusedAs(owner, NAMED.loadDatingProfile.call)).toBe("let through")
    expect(await refusedAs(owner, BY_APP.loadAppCounts)).toBe("let through")
  })
  it("sets up a chat app for the one who asked, and nobody else", async () => {
    Object.assign(here, others[0].as)
    await moves.setUpChatAppNow("viber")
    expect((await dashboard.loadDatingDashboard()).chatApps.map((app) => app.app)).toEqual(["viber"])
    Object.assign(here, owner)
    expect((await dashboard.loadDatingDashboard()).chatApps.map((app) => app.app)).not.toContain("viber")
  })
})
