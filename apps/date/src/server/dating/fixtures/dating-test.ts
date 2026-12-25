import type { PGlite } from "@electric-sql/pglite"
import { asc, eq } from "drizzle-orm"
import { afterEach, beforeEach, vi } from "vitest"

import { appName, type ChatApp, type DatingApp, type PhoneActionKind } from "@/lib/dating/options"
import { DEFAULT_CHAT_RULES, type DatingRules, type DatingSettings } from "@/lib/dating/settings"
import { uuid } from "@/server/auth/security"
import type { PhoneAnswer } from "@/server/phone/actions"
import { datePhones } from "@/server/phone/schema"
import { createTestDatabase, insertUser, insertWorkspace, type TestDatabase } from "@/server/test-support"
import { insertAccount, saveTestSettings } from "@/server/tinder/fixtures/accounts"
import { dateChats, dateMatches, dateMessages, dateProfiles, dateWalks } from "@/server/tinder/schema"
import { messageHash } from "@/server/tinder/store"

import type { ChatAccount, DatingAccount } from "../accounts"
import type { AiAsk } from "../ai"
import { dateAccounts } from "../schema"
import { saveDatingRules } from "../settings"
import { runDatingPass } from "../worker"

/**
 * One member with one app on one phone, for the tests of the background pass:
 * a database of its own, a pretend phone the test hands over, and Claude
 * stood in for by answers the test queues. Notes answers wait in a line of
 * their own, because a pass reads a chat for notes before it drafts.
 *
 * Call it at the top of a `describe`. A test file still mocks
 * `@/server/media/storage` itself, because a mock belongs to its file.
 */

/** Noon on a Thursday, on a phone whose clock is UTC. */
export const T0 = new Date("2099-01-01T12:00:00Z")
export const MINUTE = 60_000
export const HOUR = 60 * MINUTE
export const DAY = 24 * HOUR

export const NO_NOTES = { newFacts: [], memberOffered: false, dateAccepted: false, acceptedLine: "", phoneNumber: "" }
export const draft = (text: string, extra: Record<string, unknown> = {}) => ({ kind: "draft", text, question: "", flag: "none", proposesDate: false, ...extra })
export const goodCard = { score: 82, read: ["A climber who bakes."], flags: [], dealbreakers: [] }

type WalkRow = typeof dateWalks.$inferSelect
type Drive = (kind: PhoneActionKind, payload: Record<string, unknown>) => Promise<PhoneAnswer>
type Asked = { system: string; text: string; label: string }
type Line = ["in" | "out", string] | ["in" | "out", string, number]

/** Written out, because the functions below read the object they are part of. */
type DatingTest = {
  client: PGlite
  db: TestDatabase
  userId: string
  workspaceId: string
  phoneId: string
  account: DatingAccount
  clock: Date
  drive: Drive
  asked: Asked[]
  answers: Array<Record<string, unknown> | "refuse">
  notes: Array<Record<string, unknown>>
  ask: AiAsk
  drafts: () => Asked[]
  settings: (change?: Partial<DatingSettings>, account?: DatingAccount) => Promise<void>
  pass: (step?: number) => Promise<void>
  accountRow: () => Promise<DatingAccount>
  matchRow: (id: string) => Promise<typeof dateMatches.$inferSelect>
  cardRow: (id: string) => Promise<typeof dateProfiles.$inferSelect>
  walks: (kind?: WalkRow["kind"]) => Promise<WalkRow[]>
  card: (overrides?: Partial<typeof dateProfiles.$inferInsert>) => Promise<string>
  chat: (lines: Line[], overrides?: Partial<typeof dateMatches.$inferInsert>, by?: "member" | "ai") => Promise<string>
  message: (matchId: string, direction: "in" | "out", text: string, position: number, overrides?: Partial<typeof dateMessages.$inferInsert>) => Promise<string>
  chatApp: (app?: ChatApp, rules?: Partial<DatingRules>, overrides?: Partial<typeof dateAccounts.$inferInsert>) => Promise<ChatAccount>
  chatIn: (matchId: string, account: ChatAccount, lines: Line[], overrides?: Partial<typeof dateChats.$inferInsert>, by?: "member" | "ai") => Promise<string>
  walksOf: (account: { id: string }, kind?: WalkRow["kind"]) => Promise<WalkRow[]>
}

export function datingTest(app: DatingApp = "tinder"): DatingTest {
  const t: DatingTest = {
    client: undefined as unknown as PGlite,
    db: undefined as unknown as TestDatabase,
    userId: "",
    workspaceId: "",
    phoneId: "",
    account: undefined as unknown as DatingAccount,
    clock: T0,
    /** What the phone does. A test that never sets one has a phone that must not be touched. */
    drive: (async (kind) => {
      throw new Error(`The test gave the phone nothing to do for ${kind}.`)
    }) as Drive,
    asked: [] as Asked[],
    answers: [] as Array<Record<string, unknown> | "refuse">,
    notes: [] as Array<Record<string, unknown>>,

    ask: undefined as unknown as AiAsk,
    /** What Claude was asked while drafting. */
    drafts: (): Asked[] => t.asked.filter((question) => question.label.startsWith("Drafting")),

    settings: (change: Partial<DatingSettings> = {}, account: DatingAccount = t.account): Promise<void> => saveTestSettings(account, { aboutMe: "I'm a designer.", lookingFor: "Someone outdoorsy who reads", ...change }, t.db, t.clock),

    /** One pass of the background loop, `step` after the last, waiting for everything it started. */
    async pass(step = 15_000): Promise<void> {
      t.clock = new Date(t.clock.getTime() + step)
      await t.db.update(datePhones).set({ lastSeenAt: t.clock }).where(eq(datePhones.id, t.phoneId))
      const { work } = await runDatingPass(t.db, t.clock, { drive: t.drive, now: () => t.clock, ask: t.ask })
      await Promise.all(work)
    },

    accountRow: async (): Promise<DatingAccount> => (await t.db.select().from(dateAccounts).where(eq(dateAccounts.id, t.account.id)))[0] as DatingAccount,
    matchRow: async (id: string): Promise<typeof dateMatches.$inferSelect> => (await t.db.select().from(dateMatches).where(eq(dateMatches.id, id)))[0],
    cardRow: async (id: string): Promise<typeof dateProfiles.$inferSelect> => (await t.db.select().from(dateProfiles).where(eq(dateProfiles.id, id)))[0],
    /** The walks put on the phone's list, oldest first, of one kind when named. */
    walks: (kind?: WalkRow["kind"]): Promise<WalkRow[]> => t.walksOf(t.account, kind),
    async walksOf(account: { id: string }, kind?: WalkRow["kind"]): Promise<WalkRow[]> {
      const rows = await t.db.select().from(dateWalks).where(eq(dateWalks.accountId, account.id)).orderBy(asc(dateWalks.createdAt), asc(dateWalks.id))
      return kind ? rows.filter((row) => row.kind === kind) : rows
    },

    /** A chat app set up on the same phone, its test passed unless the test says otherwise. */
    async chatApp(app: ChatApp = "whatsapp", rules: Partial<DatingRules> = {}, overrides: Partial<typeof dateAccounts.$inferInsert> = {}): Promise<ChatAccount> {
      const [account] = await t.db
        .insert(dateAccounts)
        .values({ id: uuid(), userId: t.userId, workspaceId: t.workspaceId, phoneId: t.phoneId, name: appName(app), app, testedAt: t.clock, testAddress: "+14165550100", discoveryOwed: false, ...overrides })
        .returning()
      await saveDatingRules(account, { ...DEFAULT_CHAT_RULES, ...rules }, t.db, t.clock)
      return account as ChatAccount
    },

    /** A lead's chat in a chat app, and its messages, as `chat` has for the dating app's own. */
    async chatIn(matchId: string, account: ChatAccount, lines: Line[], overrides: Partial<typeof dateChats.$inferInsert> = {}, by: "member" | "ai" = "member"): Promise<string> {
      const id = uuid()
      await t.db.insert(dateChats).values({
        id,
        matchId,
        accountId: account.id,
        userId: t.userId,
        workspaceId: t.workspaceId,
        app: account.app,
        address: "+14165550134",
        startedAt: t.clock,
        messagesFromThem: lines.filter(([direction]) => direction === "in").length,
        messagesFromUs: lines.filter(([direction]) => direction === "out").length,
        ...overrides,
      })
      for (const [index, [direction, text, daysAgo]] of lines.entries()) {
        await t.message(matchId, direction, text, index + 1, { chatId: id, sentAt: new Date(t.clock.getTime() - (daysAgo ?? 0) * DAY + index), sentBy: direction === "in" ? "them" : by })
      }
      return id
    },

    async card(overrides: Partial<typeof dateProfiles.$inferInsert> = {}): Promise<string> {
      const id = uuid()
      await t.db.insert(dateProfiles).values({
        id,
        userId: t.userId,
        workspaceId: t.workspaceId,
        accountId: t.account.id,
        phoneId: t.phoneId,
        name: "Maya",
        age: 27,
        bio: "Climbing and baking.",
        aiRead: ["A climber who bakes."],
        aiScore: 80,
        aiReadAt: t.clock,
        swipe: "like",
        ...overrides,
      })
      return id
    },

    /** A match on a card of its own, and its messages. The third part of a line is how many days before the clock it came. */
    async chat(lines: Line[], overrides: Partial<typeof dateMatches.$inferInsert> = {}, by: "member" | "ai" = "member"): Promise<string> {
      const id = uuid()
      const theirName = overrides.theirName ?? "Noor"
      await t.db.insert(dateMatches).values({
        id,
        userId: t.userId,
        workspaceId: t.workspaceId,
        accountId: t.account.id,
        phoneId: t.phoneId,
        profileId: overrides.profileId === undefined ? await t.card({ name: theirName }) : overrides.profileId,
        theirName,
        matchedAt: new Date(t.clock.getTime() - 40 * DAY),
        messagesFromThem: lines.filter(([direction]) => direction === "in").length,
        messagesFromUs: lines.filter(([direction]) => direction === "out").length,
        lastMessageAt: lines.length ? t.clock : null,
        ...overrides,
      })
      for (const [index, [direction, text, daysAgo]] of lines.entries()) {
        await t.message(id, direction, text, index + 1, { sentAt: new Date(t.clock.getTime() - (daysAgo ?? 0) * DAY + index), sentBy: direction === "in" ? "them" : by })
      }
      return id
    },

    async message(matchId: string, direction: "in" | "out", text: string, position: number, overrides: Partial<typeof dateMessages.$inferInsert> = {}): Promise<string> {
      const id = uuid()
      const at = overrides.sentAt ?? t.clock
      await t.db.insert(dateMessages).values({
        id,
        userId: t.userId,
        matchId,
        direction,
        sentBy: direction === "in" ? "them" : "member",
        text,
        hash: messageHash(text),
        status: "sent",
        position,
        sentAt: at,
        createdAt: at,
        ...overrides,
      })
      return id
    },
  }

  t.ask = (async (question: Parameters<AiAsk>[0]) => {
    t.asked.push({ system: question.system, text: question.text, label: question.label })
    const next = question.label.endsWith("chat for notes") ? (t.notes.shift() ?? NO_NOTES) : t.answers.shift()
    if (!next) throw new Error(`The test gave Claude no answer for: ${question.label}`)
    if (next === "refuse") return { refused: true, inputTokens: 1_000, outputTokens: 10 }
    return { refused: false, value: question.schema.parse(next), inputTokens: 2_000, outputTokens: 300 }
  }) as AiAsk

  beforeEach(async () => {
    vi.stubEnv("CUSTOM_SHELL_SECRET_ENCRYPTION_KEY", "a key for these tests only")
    Object.assign(t, await createTestDatabase(), { clock: T0, asked: [], answers: [], notes: [] })
    t.userId = (await insertUser(t.db, { role: "admin" })).id
    t.workspaceId = (await insertWorkspace(t.db)).id
    t.phoneId = uuid()
    await t.db.insert(datePhones).values({ id: t.phoneId, userId: t.userId, workspaceId: t.workspaceId, name: "Pixel 8a", keyEncrypted: "paired", timeZone: "UTC", lastSeenAt: T0, can: ["open-link", "share-photo"] })
    t.account = await insertAccount(t.db, { userId: t.userId, workspaceId: t.workspaceId, phoneId: t.phoneId, app })
    // Swiping ended just now, so the chats are not read for another half hour unless a test lets it pass.
    await t.db.update(dateAccounts).set({ stopWhyAt: T0 }).where(eq(dateAccounts.id, t.account.id))
    await t.settings()
  })

  afterEach(async () => {
    vi.unstubAllEnvs()
    await t.client.close()
  })

  return t
}
