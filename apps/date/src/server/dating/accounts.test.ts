import { readdir, readFile } from "node:fs/promises"

import { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { drizzle } from "drizzle-orm/pglite"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { uuid } from "@/server/auth/security"
import type { CustomShellDb } from "@/server/db"
import * as schema from "@/server/schema"
import { createTestDatabase, insertUser, insertWorkspace, type TestDatabase } from "@/server/test-support"

// Swiping starts on the hour here, with no breaks. When it does is `swiping-times.test.ts`'s to test.
vi.mock("@/server/dating/draw", () => import("@/server/dating/fixtures/no-draw"))
vi.mock("@/server/media/storage", () => ({
  R2StorageNotConfiguredError: class extends Error {},
  uploadToR2: vi.fn(async () => {}),
  getFromR2: vi.fn(async () => ({ Body: undefined })),
  deleteFromR2: vi.fn(async () => {}),
}))

import { leadHalves } from "@/lib/dating/leads"
import { DEFAULT_DATING_RULES, DEFAULT_DATING_YOU } from "@/lib/dating/settings"
import { datePhones, datePictures } from "@/server/phone/schema"
import { insertAccount, saveTestSettings } from "@/server/tinder/fixtures/accounts"
import { checkWalkAllowed } from "@/server/tinder/jobs"
import { dateMatches, dateMessages, dateOwnProfiles, dateProfiles, dateSamePeople, dateWalks } from "@/server/tinder/schema"
import { customShellAiUsageEvents } from "@/server/schema"

import { accountCounts, addApp, deleteApp, listAccounts, ownApp, setAppPaused, setEverythingPaused, type DatingAccount } from "./accounts"
import { askAboutMatches, tidyReply, type AiAsk } from "./ai"
import { loadDashboard } from "./dashboard"
import { pauseOn, type DatingMember } from "./members"
import { DATING_MODEL } from "./model"
import { answerSamePerson, pairOf, samePersonCards, separatePerson } from "./same-people"
import { dateAccounts, dateGoogleCalendars, dateMembers, dateSettings } from "./schema"
import { addToAboutMe, readDatingRules, readDatingSettings, readMemberSettings, saveDatingRules, saveDatingYou, saveSpendCap } from "./settings"
import { aiSpendStopped, memberSpendStopped, monthSpend } from "./spend"
import { runDatingPass, startLoop } from "./worker"

const T0 = new Date("2099-01-01T12:00:00Z")

/**
 * Task "features/09-one-dashboard-for-all-apps": a member has one Dating
 * dashboard for every app, one account per app, You and the AI cap once, and
 * Rules per app. Only its owner sees any of it.
 */

const MIGRATIONS = new URL("../../../drizzle/", import.meta.url)

/** A database as it stood before one migration, for proving what that migration does to saved records. */
async function databaseBefore(migration: string): Promise<PGlite> {
  const client = new PGlite()
  const files = (await readdir(MIGRATIONS)).filter((file) => file.endsWith(".sql") && file < migration).sort()
  for (const file of files) await client.exec(await readFile(new URL(file, MIGRATIONS), "utf8"))
  return client
}

async function migrate(client: PGlite, file: string) {
  await client.exec(await readFile(new URL(file, MIGRATIONS), "utf8"))
}

/** A person written straight to the table, since `insertUser` names columns an old database does not have yet. */
async function oldUser(client: PGlite): Promise<string> {
  const id = uuid()
  await client.query(`INSERT INTO users (id, email, name, role, status, password_hash, created_at, updated_at) VALUES ($1, $2, 'Test Person', 'member', 'active', 'not-a-real-hash', now(), now())`, [id, `${id}@example.test`])
  return id
}

describe("the move to profiles (drizzle/0108_date_profiles.sql)", () => {
  let client: PGlite

  beforeEach(async () => {
    client = await databaseBefore("0108")
  })

  afterEach(async () => {
    await client.close()
  })

  const rows = async <T,>(text: string, params: unknown[] = []) => (await client.query<T>(text, params)).rows

  it("makes a profile per phone and one for a member with no phone, and moves every record into its profile", async () => {
    const db = drizzle(client, { schema }) as unknown as CustomShellDb
    const tyler = await oldUser(client)
    const sam = await oldUser(client)
    const site = (await insertWorkspace(db)).id
    const pixel = uuid()
    const spare = uuid()
    await client.query(`INSERT INTO date_phones (id, user_id, workspace_id, name, created_at) VALUES ($1, $2, $3, 'Pixel', '2098-01-01'), ($4, $2, $3, 'Spare', '2098-02-01')`, [pixel, tyler, site, spare])
    await client.query(`INSERT INTO date_own_profile (phone_id, user_id, workspace_id, name) VALUES ($1, $2, $3, 'Tyler')`, [pixel, tyler, site])
    const onPixel = uuid()
    const onSpare = uuid()
    const sample = uuid()
    await client.query(
      `INSERT INTO date_profiles (id, user_id, workspace_id, phone_id, name, sample) VALUES ($1, $4, $5, $6, 'Maya', false), ($2, $4, $5, $7, 'Ana', false), ($3, $4, $5, NULL, 'Noor', true)`,
      [onPixel, onSpare, sample, tyler, site, pixel, spare]
    )
    const chat = uuid()
    await client.query(`INSERT INTO date_matches (id, user_id, workspace_id, phone_id, profile_id, their_name) VALUES ($1, $2, $3, $4, $5, 'Ana')`, [chat, tyler, site, spare, onSpare])
    await client.query(`INSERT INTO date_walks (id, user_id, workspace_id, phone_id, kind, asked_by) VALUES ($1, $2, $3, $4, 'read-card', 'ai')`, [uuid(), tyler, site, pixel])
    await client.query(`INSERT INTO date_settings (user_id, workspace_id, values) VALUES ($1, $3, '{"likeAbove": 70}'), ($2, $3, '{"likeAbove": 55}')`, [tyler, sam, site])
    await client.query(`INSERT INTO date_google_calendars (user_id, workspace_id, email, refresh_token_encrypted) VALUES ($1, $2, 'me@example.com', 'secret')`, [tyler, site])
    const aboutAna = uuid()
    const plain = uuid()
    await client.query(
      `INSERT INTO ai_usage_events (id, user_id, provider, model, feature, input_tokens, output_tokens, cost_cents, status, month_start, metadata, created_at)
       VALUES ($1, $3, 'anthropic', 'x', 'dating-read-card', 1, 1, 0, 'success', '2099-01-01', $4::jsonb, now()),
              ($2, $3, 'anthropic', 'x', 'dating-ask-matches', 1, 1, 0, 'success', '2099-01-01', '{}'::jsonb, now())`,
      [aboutAna, plain, tyler, JSON.stringify({ profileId: onSpare })]
    )

    await migrate(client, "0108_date_profiles.sql")

    const accounts = await rows<{ id: string; user_id: string; name: string; phone_id: string | null }>(`SELECT id, user_id, name, phone_id FROM date_accounts ORDER BY created_at`)
    const byPhone = (phone: string) => accounts.find((account) => account.phone_id === phone)
    expect(accounts.filter((account) => account.user_id === tyler).map((account) => account.name)).toEqual(["Tyler", "Tinder"])
    expect(accounts.filter((account) => account.user_id === sam)).toMatchObject([{ name: "Tinder", phone_id: null }])
    const first = byPhone(pixel)!.id
    const second = byPhone(spare)!.id

    const cards = await rows<{ id: string; account_id: string }>(`SELECT id, account_id FROM date_profiles`)
    expect(Object.fromEntries(cards.map((card) => [card.id, card.account_id]))).toEqual({ [onPixel]: first, [onSpare]: second, [sample]: first })
    expect(await rows(`SELECT account_id FROM date_matches`)).toEqual([{ account_id: second }])
    expect(await rows(`SELECT account_id FROM date_walks`)).toEqual([{ account_id: first }])
    expect(await rows(`SELECT account_id, name FROM date_own_profile`)).toEqual([{ account_id: first, name: "Tyler" }])

    // Settings are copied to each of the member's profiles; the calendar stays with the first, so no two share a Google sign-in.
    const settings = await rows<{ account_id: string; values: { likeAbove: number } }>(`SELECT account_id, values FROM date_settings WHERE user_id = $1`, [tyler])
    expect(settings.map((row) => [row.account_id, row.values.likeAbove]).sort()).toEqual([[first, 70], [second, 70]].sort())
    expect(await rows(`SELECT account_id FROM date_google_calendars`)).toEqual([{ account_id: first }])

    // This month's spend stays counted: by the card it was about, else the first profile.
    const spent = await rows<{ id: string; account: string }>(`SELECT id, metadata->>'accountId' AS account FROM ai_usage_events`)
    expect(Object.fromEntries(spent.map((row) => [row.id, row.account]))).toEqual({ [aboutAna]: second, [plain]: first })
  })
})

describe("the move to one dashboard (drizzle/0152 to 0154)", () => {
  let client: PGlite

  beforeEach(async () => {
    client = await databaseBefore("0152")
  })

  afterEach(async () => {
    await client.close()
  })

  const rows = async <T,>(text: string, params: unknown[] = []) => (await client.query<T>(text, params)).rows

  it("keeps each member's oldest account per app, and moves You, the cap, the calendar and saved views to the member", async () => {
    const db = drizzle(client, { schema }) as unknown as CustomShellDb
    const tyler = (await insertUser(db)).id
    const sam = (await insertUser(db)).id
    const site = (await insertWorkspace(db)).id
    const elsewhere = (await insertWorkspace(db)).id
    const [tinder, spare, facebook, sams, away] = [uuid(), uuid(), uuid(), uuid(), uuid()]
    const [pixel, old] = [uuid(), uuid()]
    await client.query(
      `INSERT INTO date_phones (id, user_id, workspace_id, name, created_at) VALUES ($1, $3, $4, 'Pixel', '2098-01-01'), ($2, $3, $4, 'Old phone', '2098-01-01')`,
      [pixel, old, tyler, site]
    )
    // Facebook Dating shares the Pixel; the spare Tinder has a phone of its own.
    await client.query(
      `INSERT INTO date_accounts (id, user_id, workspace_id, app, name, phone_id, created_at) VALUES
        ($1, $6, $8, 'tinder', 'Tyler', $10, '2098-01-01'),
        ($2, $6, $8, 'tinder', 'Weekends', $11, '2098-03-01'),
        ($3, $6, $8, 'facebook', 'Facebook', $10, '2098-02-01'),
        ($4, $7, $8, 'tinder', 'Sam', NULL, '2098-01-05'),
        ($5, $6, $9, 'tinder', 'Away', NULL, '2098-04-01')`,
      [tinder, spare, facebook, sams, away, tyler, sam, site, elsewhere, pixel, old]
    )
    await client.query(
      `INSERT INTO date_settings (account_id, user_id, workspace_id, values) VALUES
        ($1, $5, $6, '{"aboutMe": "I bake.", "ageMin": 25, "spendCapDollars": 35, "likeAbove": 80, "automate": true}'),
        ($2, $5, $6, '{"aboutMe": "Spare", "likeAbove": 40}'),
        ($3, $5, $6, '{"aboutMe": "Facebook me", "spendCapDollars": 5, "likeAbove": 60}'),
        ($4, $7, $6, '{"aboutMe": "Sam here"}')`,
      [tinder, spare, facebook, sams, tyler, site, sam]
    )
    await client.query(
      `INSERT INTO date_google_calendars (account_id, user_id, workspace_id, email, refresh_token_encrypted) VALUES ($1, $3, $4, 'first@example.com', 'a'), ($2, $3, $4, 'second@example.com', 'b')`,
      [tinder, facebook, tyler, site]
    )
    const [ana, anaFacebook, gone, twice1, twice2, twiceFacebook, metSpare] = Array.from({ length: 7 }, () => uuid())
    await client.query(
      `INSERT INTO date_profiles (id, user_id, workspace_id, account_id, name, seen_on_account_id, seen_on_outcome) VALUES
        ($1, $8, $9, $10, 'Ana', NULL, NULL),
        ($2, $8, $9, $11, ' ana ', $10, 'matched'),
        ($3, $8, $9, $12, 'Gone', NULL, NULL),
        ($4, $8, $9, $10, 'Bea', NULL, NULL),
        ($5, $8, $9, $10, 'Bea', NULL, NULL),
        ($6, $8, $9, $11, 'Bea', $10, 'passed'),
        ($7, $8, $9, $11, 'Gone', $12, 'liked')`,
      [ana, anaFacebook, gone, twice1, twice2, twiceFacebook, metSpare, tyler, site, tinder, facebook, spare]
    )
    const [onFirst, onSecond] = [uuid(), uuid()]
    await client.query(
      `INSERT INTO date_matches (id, user_id, workspace_id, account_id, their_name, google_event_id) VALUES ($1, $3, $4, $5, 'Ana', 'event-first'), ($2, $3, $4, $6, 'Ana', 'event-second')`,
      [onFirst, onSecond, tyler, site, tinder, facebook]
    )
    const spent = async (account: string, member: string) => {
      const id = uuid()
      await client.query(
        `INSERT INTO ai_usage_events (id, user_id, provider, model, feature, input_tokens, output_tokens, cost_cents, status, month_start, metadata, created_at)
         VALUES ($1, $2, 'anthropic', 'x', 'dating-read-card', 1, 1, 0, 'success', '2099-01-01', $3::jsonb, now())`,
        [id, member, JSON.stringify({ accountId: account })]
      )
      return id
    }
    const [spentTinder, spentSpare, spentFacebook] = [await spent(tinder, tyler), await spent(spare, tyler), await spent(facebook, tyler)]
    const view = async (member: string, account: string, name: string) => {
      await client.query(`INSERT INTO saved_views (id, user_id, screen, name, filters, created_at, updated_at) VALUES ($1, $2, $3, $4, '{"status": "waiting"}', now(), now())`, [uuid(), member, `dating:${account}`, name])
    }
    await view(tyler, tinder, "On Tinder")
    await view(tyler, facebook, "On Facebook")
    await view(tyler, spare, "On the spare")

    await migrate(client, "0152_date_one_account_per_app.sql")
    expect((await rows<{ id: string }>(`SELECT id FROM date_accounts`)).map((row) => row.id).sort()).toEqual([tinder, facebook, sams, away].sort())
    // The spare's cards and its own phone went with it; the shared phone stayed.
    expect(await rows(`SELECT id FROM date_profiles WHERE id = $1`, [gone])).toEqual([])
    expect(await rows(`SELECT name FROM date_phones`)).toEqual([{ name: "Pixel" }])
    expect(await rows(`SELECT seen_on_account_id, seen_on_outcome FROM date_profiles WHERE id = $1`, [metSpare])).toEqual([{ seen_on_account_id: null, seen_on_outcome: null }])
    // What it had already spent still counts against the one cap.
    const events = await rows<{ id: string; site: string; app: string }>(`SELECT id, metadata->>'workspaceId' AS site, metadata->>'app' AS app FROM ai_usage_events`)
    expect(Object.fromEntries(events.map((row) => [row.id, [row.site, row.app]]))).toEqual({ [spentTinder]: [site, "tinder"], [spentSpare]: [site, "tinder"], [spentFacebook]: [site, "facebook"] })
    await expect(client.query(`INSERT INTO date_accounts (id, user_id, workspace_id, app, name) VALUES ($1, $2, $3, 'tinder', 'Again')`, [uuid(), tyler, site])).rejects.toThrow(/ux_date_accounts_member_app/)

    await migrate(client, "0153_date_one_dashboard.sql")
    const members = await rows<{ user_id: string; workspace_id: string; values: Record<string, unknown>; paused_at: Date | null }>(`SELECT user_id, workspace_id, values, paused_at FROM date_members`)
    const own = (member: string, on: string) => members.find((row) => row.user_id === member && row.workspace_id === on)
    // The oldest account's, whole; nobody else's, and nothing mixed in.
    expect(own(tyler, site)).toMatchObject({ values: { aboutMe: "I bake.", ageMin: 25, spendCapDollars: 35 }, paused_at: null })
    expect(own(sam, site)?.values).toEqual({ aboutMe: "Sam here" })
    expect(own(tyler, elsewhere)?.values).toEqual({})
    expect(members).toHaveLength(3)
    const rules = await rows<{ account_id: string; values: Record<string, unknown> }>(`SELECT account_id, values FROM date_settings`)
    expect(Object.fromEntries(rules.map((row) => [row.account_id, row.values]))).toEqual({ [tinder]: { likeAbove: 80, automate: true }, [facebook]: { likeAbove: 60 }, [sams]: {} })
    expect(await rows(`SELECT user_id, workspace_id, email FROM date_google_calendars`)).toEqual([{ user_id: tyler, workspace_id: site, email: "first@example.com" }])
    // A date written to the calendar that went forgets its event, so the next change writes a new one.
    expect(Object.fromEntries((await rows<{ id: string; google_event_id: string }>(`SELECT id, google_event_id FROM date_matches`)).map((row) => [row.id, row.google_event_id]))).toEqual({ [onFirst]: "event-first", [onSecond]: "" })
    expect(await rows(`SELECT name, screen, filters FROM saved_views ORDER BY name`)).toEqual([
      { name: "On Facebook", screen: `dating:${site}`, filters: { status: "waiting", app: "facebook" } },
      { name: "On Tinder", screen: `dating:${site}`, filters: { status: "waiting", app: "tinder" } },
    ])

    await migrate(client, "0154_date_same_people.sql")
    const met = Object.fromEntries((await rows<{ id: string; seen_on_profile_id: string | null }>(`SELECT id, seen_on_profile_id FROM date_profiles`)).map((row) => [row.id, row.seen_on_profile_id]))
    expect(met[anaFacebook]).toBe(ana)
    // Two people there are called Bea, so which one is not guessed.
    expect(met[twiceFacebook]).toBeNull()
    expect(await rows(`SELECT * FROM date_same_people`)).toEqual([])
  })
})

describe("the member's apps", () => {
  let client: PGlite
  let db: TestDatabase
  let member: DatingMember
  let phoneId: string
  let tinder: DatingAccount
  let facebook: DatingAccount

  beforeEach(async () => {
    vi.stubEnv("CUSTOM_SHELL_SECRET_ENCRYPTION_KEY", "a key for these tests only")
    const made = await createTestDatabase()
    client = made.client
    db = made.db
    member = { userId: (await insertUser(db, { role: "admin" })).id, workspaceId: (await insertWorkspace(db)).id }
    phoneId = uuid()
    await db.insert(datePhones).values({ id: phoneId, ...member, name: "Pixel 8a", keyEncrypted: "paired", timeZone: "UTC", lastSeenAt: T0 })
    tinder = await insertAccount(db, { ...member, phoneId })
    facebook = await insertAccount(db, { ...member, name: "Facebook", app: "facebook" })
    // Made in the same instant the order of the two would be a coin toss; Facebook Dating is the later one.
    ;[facebook] = (await db.update(dateAccounts).set({ createdAt: new Date(tinder.createdAt.getTime() + 1_000) }).where(eq(dateAccounts.id, facebook.id)).returning()) as DatingAccount[]
  })

  afterEach(async () => {
    vi.unstubAllEnvs()
    await client.close()
  })

  async function card(account: DatingAccount, values: Partial<typeof dateProfiles.$inferInsert> = {}) {
    const id = uuid()
    await db.insert(dateProfiles).values({ id, userId: account.userId, workspaceId: account.workspaceId, accountId: account.id, phoneId: account.phoneId, name: "Maya", readAt: T0, ...values })
    return id
  }

  async function chat(account: DatingAccount, values: Partial<typeof dateMatches.$inferInsert> = {}) {
    const id = uuid()
    await db.insert(dateMatches).values({ id, userId: account.userId, workspaceId: account.workspaceId, accountId: account.id, phoneId: account.phoneId, theirName: "Noor", ...values })
    return id
  }

  /** An AI call on one app that cost this many dollars, at $4 a million tokens in. */
  async function spend(owner: DatingMember, app: string | null, dollars: number) {
    await db.insert(customShellAiUsageEvents).values({
      id: uuid(),
      userId: owner.userId,
      provider: "anthropic",
      model: DATING_MODEL,
      feature: "dating-read-card",
      inputTokens: (dollars / 4) * 1_000_000,
      outputTokens: 0,
      costCents: 0,
      status: "success",
      monthStart: "2099-01-01",
      metadata: { workspaceId: owner.workspaceId, ...(app ? { app } : {}) },
      createdAt: T0,
    })
  }

  const spendOwner = (account: DatingAccount) => ({ ...member, accountId: account.id })
  const fresh = (account: DatingAccount) => ownApp(member, account.app, db)

  describe("one dashboard", () => {
    it("shows every app's leads together, each app's Rules, and nothing of another member's or another site's", async () => {
      await card(tinder, { name: "Maya" })
      await chat(tinder, { theirName: "Ana" })
      await card(facebook, { name: "Ines" })
      await saveDatingRules(tinder, { ...DEFAULT_DATING_RULES, likeAbove: 80 }, db, T0)
      const stranger = await insertAccount(db, { userId: (await insertUser(db)).id, workspaceId: member.workspaceId })
      await card(stranger, { name: "Theirs" })
      const elsewhere = await insertAccount(db, { userId: member.userId, workspaceId: (await insertWorkspace(db)).id })
      await card(elsewhere, { name: "Other site" })

      const dashboard = await loadDashboard(member, db, T0)
      expect(dashboard.siteId).toBe(member.workspaceId)
      expect(dashboard.leads.map((lead) => [lead.name, lead.apps]).sort()).toEqual([
        ["Ana", ["tinder"]],
        ["Ines", ["facebook"]],
        ["Maya", ["tinder"]],
      ])
      expect(dashboard.apps.map((app) => [app.app, app.rules.likeAbove, app.phoneId])).toEqual([
        ["tinder", 80, phoneId],
        ["facebook", DEFAULT_DATING_RULES.likeAbove, null],
      ])
      expect(dashboard.phones.map((phone) => phone.id)).toEqual([phoneId])
    })

    it("counts what waits on the member per app, the way the lead list does", async () => {
      await chat(tinder, { flaggedReason: "scam" })
      await chat(tinder, { draft: "Hi!" })
      await chat(tinder, { draft: "Timed", draftSendAt: T0 })
      await chat(tinder, { draft: "Over", endedAt: T0 })
      await chat(tinder, { draft: "Taken over", aiOff: true })
      await chat(facebook, { draft: "Theirs" })
      const waiting = async () => {
        const halves = (await loadDashboard(member, db, T0)).leads.flatMap(leadHalves).filter((half) => half.waiting !== null && half.status !== "over")
        return { tinder: halves.filter((half) => half.app === "tinder").length, facebook: halves.filter((half) => half.app === "facebook").length }
      }
      expect(await waiting()).toEqual({ tinder: 3, facebook: 1 })
      // With automate on, a draft with a send time goes by itself.
      await saveDatingRules(tinder, { ...DEFAULT_DATING_RULES, automate: true }, db, T0)
      expect(await waiting()).toEqual({ tinder: 2, facebook: 1 })
    })

    it("is there for a member with no app at all", async () => {
      const nobody = { userId: (await insertUser(db)).id, workspaceId: member.workspaceId }
      expect(await loadDashboard(nobody, db, T0)).toMatchObject({ apps: [], phones: [], leads: [], own: null, everythingPaused: false })
      expect(await listAccounts(nobody, db)).toEqual([])
    })
  })

  describe("Add an app", () => {
    it("copies the first app's Rules at Facebook Dating's own pace, and never a second account for one app", async () => {
      const fresher = { userId: (await insertUser(db)).id, workspaceId: member.workspaceId }
      const first = await addApp(fresher, "tinder", db, T0)
      expect(first).toMatchObject({ app: "tinder", name: "Tinder", phoneId: null })
      await saveDatingRules(first, { ...DEFAULT_DATING_RULES, likeAbove: 77, swipesPerDay: 150, swipesPerHour: 60 }, db, T0)
      const second = await addApp(fresher, "facebook", db, T0)
      expect(await readDatingRules(second.id, db)).toMatchObject({ likeAbove: 77, swipesPerDay: 50, swipesPerHour: 20 })

      await expect(addApp(fresher, "tinder", db, T0)).rejects.toThrow("Tinder is set up already. Date runs one account per app.")
      await expect(addApp(fresher, "hinge", db, T0)).rejects.toThrow("Hinge isn't ready yet. Date runs Tinder and Facebook Dating for now.")
      expect(await listAccounts(fresher, db)).toHaveLength(2)
      // Another site is another dashboard, so the same app may be set up there.
      await expect(addApp({ ...fresher, workspaceId: (await insertWorkspace(db)).id }, "tinder", db, T0)).resolves.toMatchObject({ app: "tinder" })
    })

    it("starts Facebook Dating at its own pace as the first app too, and copies that to the next one", async () => {
      const fresher = { userId: (await insertUser(db)).id, workspaceId: member.workspaceId }
      const facebook = await addApp(fresher, "facebook", db, T0)
      expect(await readDatingRules(facebook.id, db)).toEqual({ ...DEFAULT_DATING_RULES, swipesPerDay: 50, swipesPerHour: 20 })
      const tinder = await addApp(fresher, "tinder", db, T0)
      expect(await readDatingRules(tinder.id, db)).toMatchObject({ swipesPerDay: 50, swipesPerHour: 20 })
    })

    it("makes one when Add an app is clicked twice at once", async () => {
      const fresher = { userId: (await insertUser(db)).id, workspaceId: member.workspaceId }
      const both = await Promise.allSettled([addApp(fresher, "tinder", db, T0), addApp(fresher, "tinder", db, T0)])
      expect(both.map((one) => one.status).sort()).toEqual(["fulfilled", "rejected"])
      expect(await listAccounts(fresher, db)).toHaveLength(1)
    })
  })

  describe("You once, Rules per app", () => {
    it("uses what is typed under You on both apps, and keeps each app's Rules its own", async () => {
      await saveDatingYou(member, { ...DEFAULT_DATING_YOU, aboutMe: "I'm a designer." }, db, T0)
      await saveDatingRules(tinder, { ...DEFAULT_DATING_RULES, likeAbove: 80 }, db, T0)
      expect(await readDatingSettings(tinder.id, db)).toMatchObject({ aboutMe: "I'm a designer.", likeAbove: 80 })
      expect(await readDatingSettings(facebook.id, db)).toMatchObject({ aboutMe: "I'm a designer.", likeAbove: DEFAULT_DATING_RULES.likeAbove })
    })

    it("owes both apps the new ages and distance, and neither one anything when they did not change", async () => {
      await saveDatingYou(member, { ...DEFAULT_DATING_YOU, aboutMe: "Hello" }, db, T0)
      expect((await listAccounts(member, db)).map((account) => account.discoveryOwed)).toEqual([false, false])
      await saveDatingYou(member, { ...DEFAULT_DATING_YOU, ageMax: DEFAULT_DATING_YOU.ageMax - 1 }, db, T0)
      expect((await listAccounts(member, db)).map((account) => account.discoveryOwed)).toEqual([true, true])
    })

    it("never drops You when the cap is saved at the same moment", async () => {
      await Promise.all([saveDatingYou(member, { ...DEFAULT_DATING_YOU, aboutMe: "Kept" }, db, T0), saveSpendCap(member, 45, db, T0)])
      expect(await readMemberSettings(member, db)).toMatchObject({ aboutMe: "Kept", spendCapDollars: 45 })
    })

    it("keeps both answers to the AI's questions when two are given at once", async () => {
      await Promise.all([addToAboutMe(member, "Do you cook?", "Every Sunday.", db, T0), addToAboutMe(member, "Any pets?", "A cat.", db, T0)])
      const { aboutMe } = await readMemberSettings(member, db)
      expect(aboutMe.split("\n").sort()).toEqual(["Any pets? A cat.", "Do you cook? Every Sunday."])
    })

    it("refuses swiping hours that overlap the other app's on the same phone, naming it", async () => {
      ;[facebook] = (await db.update(dateAccounts).set({ phoneId }).where(eq(dateAccounts.id, facebook.id)).returning()) as DatingAccount[]
      await saveDatingRules(tinder, { ...DEFAULT_DATING_RULES, scheduleStart: 19, scheduleEnd: 22 }, db, T0)
      await expect(saveDatingRules(facebook, { ...DEFAULT_DATING_RULES, scheduleStart: 21, scheduleEnd: 23 }, db, T0)).rejects.toThrow(
        "Tinder swipes on this phone from 7:00 PM to 10:00 PM. Pick hours that don't overlap it."
      )
      // Running past midnight into the other's start overlaps too.
      await expect(saveDatingRules(facebook, { ...DEFAULT_DATING_RULES, scheduleStart: 23, scheduleEnd: 20 }, db, T0)).rejects.toThrow(/7:00 PM to 10:00 PM/)
      await saveDatingRules(facebook, { ...DEFAULT_DATING_RULES, scheduleStart: 22, scheduleEnd: 23 }, db, T0)
      expect((await readDatingRules(facebook.id, db)).scheduleStart).toBe(22)
      // An app on another phone is never in the way.
      ;[facebook] = (await db.update(dateAccounts).set({ phoneId: null }).where(eq(dateAccounts.id, facebook.id)).returning()) as DatingAccount[]
      await saveDatingRules(facebook, { ...DEFAULT_DATING_RULES, scheduleStart: 19, scheduleEnd: 22 }, db, T0)
    })
  })

  describe("one cap for everything", () => {
    it("stops both apps once their spend together reaches it: $12 and $9 against $20", async () => {
      await saveSpendCap(member, 20, db, T0)
      await spend(member, "tinder", 12)
      expect(await aiSpendStopped(spendOwner(tinder), 20, db, T0)).toBeNull()
      expect(await aiSpendStopped(spendOwner(facebook), 20, db, T0)).toBeNull()
      await spend(member, "facebook", 9)
      expect(await monthSpend(member, db, T0)).toEqual({ dollars: 21, byApp: [{ app: "tinder", dollars: 12 }, { app: "facebook", dollars: 9 }] })
      for (const account of [tinder, facebook]) expect(await aiSpendStopped(spendOwner(account), 20, db, T0)).toMatch(/^Spend cap reached, \$20 this month across your apps\./)
      expect(await memberSpendStopped(member, 20, db, T0)).toMatch(/^Spend cap reached/)
      expect((await loadDashboard(member, db, T0)).spend).toMatchObject({ dollars: 21, capDollars: 20 })
      // The leads who moved cost AI too, and every app's part adds up to the total.
      await spend(member, "whatsapp", 2)
      expect(await monthSpend(member, db, T0)).toEqual({ dollars: 23, byApp: [{ app: "tinder", dollars: 12 }, { app: "facebook", dollars: 9 }, { app: "whatsapp", dollars: 2 }] })
    })

    it("counts a question about every app in the total, and never another member's or another site's spend", async () => {
      await spend(member, null, 3)
      await spend({ ...member, workspaceId: (await insertWorkspace(db)).id }, "tinder", 50)
      await spend({ userId: (await insertUser(db)).id, workspaceId: member.workspaceId }, "tinder", 50)
      expect(await monthSpend(member, db, T0)).toEqual({ dollars: 3, byApp: [] })
    })
  })

  describe("Pause", () => {
    it("stops one app's loop, calls off its walks, and leaves the other app running", async () => {
      await db.update(dateAccounts).set({ running: true, runningSince: T0 })
      await db.insert(dateWalks).values({ id: uuid(), ...member, accountId: tinder.id, phoneId, kind: "read-card", askedBy: "ai" })
      const unread = await card(tinder, { aiReadAt: null })
      await setAppPaused(tinder, true, db, T0)

      expect(await fresh(tinder)).toMatchObject({ running: false, stopWhy: "Tinder was paused." })
      expect(await fresh(facebook)).toMatchObject({ running: true, pausedAt: null })
      expect((await db.select().from(dateWalks)).map((walk) => walk.status)).toEqual(["cancelled"])

      const asked: string[] = []
      const ask: AiAsk = async (question) => {
        asked.push(question.label)
        throw new Error("A paused app must not reach the AI.")
      }
      const { work } = await runDatingPass(db, T0, { ask, drive: async () => ({ ok: true }) as never })
      await Promise.all(work)
      expect(asked).toEqual([])
      const [still] = await db.select().from(dateProfiles).where(eq(dateProfiles.id, unread))
      expect(still.aiStartedAt).toBeNull()

      // Clicked by hand too: nothing reaches the AI or spends while paused.
      const words = "Tinder is paused. Click Resume on its row in the Dating settings first."
      const match = await chat(tinder)
      await expect(tidyReply(match, "hey want to get a drink", db, T0, { ask })).resolves.toMatchObject({ words })
      expect(asked).toEqual([])
      await expect(startLoop(await fresh(tinder), db, T0)).rejects.toThrow(words)
      await expect(checkWalkAllowed({ userId: member.userId, accountId: tinder.id, phoneId, kind: "read-card" }, db, T0)).rejects.toThrow(words)

      await setAppPaused(await fresh(tinder), false, db, T0)
      expect((await fresh(tinder)).pausedAt).toBeNull()
    })

    it("Pause everything stops every app, and Resume everything leaves one paused by itself still paused", async () => {
      await db.update(dateAccounts).set({ running: true, runningSince: T0 })
      await setAppPaused(facebook, true, db, T0)
      await setEverythingPaused(member, true, db, T0)
      expect((await listAccounts(member, db)).map((account) => account.running)).toEqual([false, false])
      expect((await fresh(tinder)).stopWhy).toBe("Everything was paused.")
      expect(await loadDashboard(member, db, T0)).toMatchObject({ everythingPaused: true })
      const words = "Everything is paused. Click Resume everything in the Dating settings first."
      await expect(startLoop(await fresh(tinder), db, T0)).rejects.toThrow(words)
      await expect(askAboutMatches(member, "Who likes hiking?", db, T0, {})).rejects.toThrow(words)
      // Resume on one app's row does not get round it.
      await setAppPaused(await fresh(facebook), false, db, T0)
      expect(await pauseOn(facebook.id, db)).toBe("everything")
      await setAppPaused(await fresh(facebook), true, db, T0)

      await setEverythingPaused(member, false, db, T0)
      expect(await pauseOn(tinder.id, db)).toBeNull()
      expect(await pauseOn(facebook.id, db)).toBe("facebook")
    })

    it("refuses a walk for a phone the app does not run on", async () => {
      await expect(checkWalkAllowed({ userId: member.userId, accountId: facebook.id, phoneId, kind: "read-card" }, db, T0)).rejects.toThrow("Pixel 8a is not the phone Facebook Dating runs on.")
    })
  })

  describe("the same person on two apps", () => {
    async function metOnBoth() {
      const onTinder = await card(tinder, { name: "Ruth", swipe: "like" })
      const onFacebook = await card(facebook, { name: "Ruth", seenOnAccountId: tinder.id, seenOnProfileId: onTinder, seenOnOutcome: "matched", aiFlags: ["passed_elsewhere"] })
      return { onTinder, onFacebook }
    }
    const leads = async () => (await loadDashboard(member, db, T0)).leads.map((lead) => lead.apps.join("+")).sort()

    it("stays two rows until the member says so, joins into one, and Separate brings both back", async () => {
      const { onTinder, onFacebook } = await metOnBoth()
      expect(await leads()).toEqual(["facebook", "tinder"])
      await answerSamePerson(member, onFacebook, true, db, T0)
      expect(await leads()).toEqual(["tinder+facebook"])
      expect(await samePersonCards(onTinder, db)).toEqual([onFacebook])
      await separatePerson(member, onTinder, db)
      expect(await leads()).toEqual(["facebook", "tinder"])
      expect(await samePersonCards(onTinder, db)).toEqual([])
    })

    it("drops the mark and the pass it forced when they are not the same person", async () => {
      const { onFacebook } = await metOnBoth()
      await answerSamePerson(member, onFacebook, false, db, T0)
      expect(await leads()).toEqual(["facebook", "tinder"])
      const [answered] = await db.select().from(dateProfiles).where(eq(dateProfiles.id, onFacebook))
      expect(answered).toMatchObject({ seenOnAccountId: null, seenOnProfileId: null, seenOnOutcome: null, aiFlags: [] })
      await expect(separatePerson(member, onFacebook, db)).rejects.toThrow("Ruth is not joined to anyone.")
    })

    it("leaves the other app's half when one app is deleted", async () => {
      const { onTinder, onFacebook } = await metOnBoth()
      await answerSamePerson(member, onFacebook, true, db, T0)
      await deleteApp(await fresh(tinder), db, T0)
      expect(await leads()).toEqual(["facebook"])
      expect(await db.select().from(dateSamePeople)).toEqual([])
      expect(onTinder).not.toBe(onFacebook)
    })

    it("refuses another member's card, and a card nothing was noticed about", async () => {
      const { onFacebook } = await metOnBoth()
      const stranger = { userId: (await insertUser(db)).id, workspaceId: member.workspaceId }
      await expect(answerSamePerson(stranger, onFacebook, true, db, T0)).rejects.toThrow("That card is gone.")
      await expect(separatePerson(stranger, onFacebook, db)).rejects.toThrow("That card is gone.")
      const plain = await card(tinder, { name: "Zoe" })
      await expect(answerSamePerson(member, plain, true, db, T0)).rejects.toThrow("Zoe's card on the other app is gone, so there is nothing to answer.")
      expect(pairOf("b", "a")).toEqual(pairOf("a", "b"))
    })
  })

  describe("Delete", () => {
    it("takes the app's leads, chats, Rules and phone, keeps a picture the other app still shows, and leaves what is the member's own", async () => {
      const picture = async (sha: string) => {
        const id = uuid()
        await db.insert(datePictures).values({ id, userId: member.userId, kind: "photo", sha256: sha })
        return id
      }
      const onlyMine = await picture("a".repeat(64))
      const shared = await picture("b".repeat(64))
      await card(tinder, { photoIds: [onlyMine, shared] })
      await card(tinder, { name: "Ruth" })
      const match = await chat(tinder, { profileId: null })
      await db.insert(dateMessages).values({ id: uuid(), userId: member.userId, matchId: match, direction: "in", sentBy: "them", text: "Hi", hash: "h", position: 1 })
      // A photo sent in a chat goes with the app too.
      await db.insert(dateMessages).values({ id: uuid(), userId: member.userId, matchId: match, direction: "in", sentBy: "them", kind: "photo", text: "Sent a photo", hash: "p", position: 2, photoId: await picture("c".repeat(64)) })
      await saveTestSettings(tinder, { aboutMe: "I bake.", spendCapDollars: 33 }, db, T0)
      await card(facebook, { photoIds: [shared] })
      await chat(facebook)
      await db.insert(dateGoogleCalendars).values({ ...member, email: "me@example.com", refreshTokenEncrypted: "secret" })
      await db.insert(schema.customShellSavedViews).values({ id: uuid(), userId: member.userId, screen: `dating:${member.workspaceId}`, name: "Waiting", filters: { app: "tinder" }, createdAt: T0, updatedAt: T0 })

      expect(await accountCounts(tinder.id, db)).toEqual({ leads: 3, chats: 1, staying: 0 })
      await deleteApp(tinder, db, T0)

      expect(await db.select().from(dateAccounts)).toMatchObject([{ id: facebook.id }])
      expect((await db.select().from(dateProfiles)).every((row) => row.accountId === facebook.id)).toBe(true)
      expect((await db.select().from(dateMatches)).every((row) => row.accountId === facebook.id)).toBe(true)
      expect(await db.select().from(dateMessages)).toEqual([])
      expect(await db.select().from(dateSettings)).toEqual([])
      expect(await db.select().from(datePhones)).toEqual([])
      expect((await db.select().from(datePictures)).map((row) => row.id)).toEqual([shared])
      expect(await readMemberSettings(member, db)).toMatchObject({ aboutMe: "I bake.", spendCapDollars: 33 })
      expect(await db.select().from(dateGoogleCalendars)).toHaveLength(1)
      expect(await db.select().from(schema.customShellSavedViews)).toHaveLength(1)
      expect(await db.select().from(dateMembers)).toHaveLength(1)
      await expect(fresh(tinder)).rejects.toThrow("Tinder is not set up any more.")
    })

    it("keeps the phone while the other app still runs on it, and a photo of the member's own that is on both profiles", async () => {
      await db.update(dateAccounts).set({ phoneId }).where(eq(dateAccounts.id, facebook.id))
      const [onBoth, onTinder] = [uuid(), uuid()]
      await db.insert(datePictures).values([onBoth, onTinder].map((id) => ({ id, userId: member.userId, kind: "photo" as const, sha256: id })))
      const profile = (accountId: string, photoIds: string[]) => ({ accountId, phoneId, userId: member.userId, workspaceId: member.workspaceId, photoIds })
      await db.insert(dateOwnProfiles).values([profile(tinder.id, [onBoth, onTinder]), profile(facebook.id, [onBoth])])
      await deleteApp(tinder, db, T0)
      expect((await db.select().from(datePhones)).map((phone) => phone.id)).toEqual([phoneId])
      expect((await db.select().from(datePictures)).map((row) => row.id)).toEqual([onBoth])
    })
  })
})
