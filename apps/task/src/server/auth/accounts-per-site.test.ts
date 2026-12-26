import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"

import type { PGlite } from "@electric-sql/pglite"
import { and, eq, sql } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { signInWithGoogle } from "@/server/auth/google"
import { createWorkspaceAuthToken } from "@/server/auth/link-expiry"
import { accountSignsInOn, emailTakenFor, findUserByEmail } from "@/server/auth/security"
import { consumeSignInLink, createSignInLinkToken } from "@/server/auth/sign-in-link"
import { createAccountByAdmin, listAccounts, updateUserRole } from "@/server/people/accounts"
import { userBelongsToWorkspaceCondition } from "@/server/people/workspace-users"
import { memberSiteFor } from "@/server/workspaces/for-request"
import { customShellOauthAccounts, customShellUsers, type CustomShellWorkspace } from "@/server/schema"
import { createTestDatabase, insertUser, insertWorkspace, type TestDatabase } from "@/server/test-support"

/**
 * An account belongs to the site it was made on (directory task 50, Part 1;
 * Tyler, 13 Dec 2026: "Members only", "Most used site"). Two sites
 * throughout, because a lookup missing its site passes every one-site test.
 */

let client: PGlite
let database: TestDatabase
let alpha: CustomShellWorkspace
let beta: CustomShellWorkspace
const origin = { userAgent: null, ipAddress: null }

beforeEach(async () => {
  // Several sites served, as on Directory. The single-site tests unset it.
  vi.stubEnv("CUSTOM_SHELL_WORKSPACE_BASE_DOMAIN", "sites.example.test")
  const testDb = await createTestDatabase()
  client = testDb.client
  database = testDb.db
  alpha = await insertWorkspace(database, { name: "Alpha", createdAt: new Date("2026-01-01T00:00:00Z") })
  beta = await insertWorkspace(database, { name: "Beta", createdAt: new Date("2026-02-01T00:00:00Z") })
})

afterEach(async () => {
  vi.unstubAllEnvs()
  await client.close()
})

function member(email: string, siteId: string | null) {
  return insertUser(database, { email, role: "member", siteId })
}

describe("one address, one account on each site", () => {
  it("keeps the same address on two sites as two accounts", async () => {
    const onAlpha = await member("sam@example.test", alpha.id)
    const onBeta = await member("sam@example.test", beta.id)
    expect(onAlpha.id).not.toBe(onBeta.id)
    expect((await findUserByEmail("sam@example.test", alpha.id, database))?.id).toBe(onAlpha.id)
    expect((await findUserByEmail("sam@example.test", beta.id, database))?.id).toBe(onBeta.id)
  })

  it("never finds another site's account", async () => {
    await member("sam@example.test", alpha.id)
    expect(await findUserByEmail("sam@example.test", beta.id, database)).toBeNull()
  })

  it("refuses a second account with one address on one site", async () => {
    await member("sam@example.test", alpha.id)
    await expect(member("sam@example.test", alpha.id)).rejects.toThrow()
  })

  it("finds an admin's account on every site, and refuses two admins on one address", async () => {
    const admin = await insertUser(database, { email: "boss@example.test", role: "admin", siteId: null })
    for (const site of [alpha.id, beta.id]) {
      expect((await findUserByEmail("boss@example.test", site, database))?.id).toBe(admin.id)
    }
    await expect(insertUser(database, { email: "boss@example.test", role: "admin", siteId: null })).rejects.toThrow()
  })

  it("prefers the admin when an admin and a member share an address on a site", async () => {
    await member("pat@example.test", alpha.id)
    const admin = await insertUser(database, { email: "pat@example.test", role: "admin", siteId: null })
    expect((await findUserByEmail("pat@example.test", alpha.id, database))?.id).toBe(admin.id)
  })

  it("counts an address as taken on its own site and by an admin, never on another site", async () => {
    await member("sam@example.test", alpha.id)
    await insertUser(database, { email: "boss@example.test", role: "admin", siteId: null })
    const newcomer = { id: "", siteId: beta.id }
    expect(await emailTakenFor(newcomer, "sam@example.test", database)).toBe(false)
    expect(await emailTakenFor(newcomer, "boss@example.test", database)).toBe(true)
    expect(await emailTakenFor({ id: "", siteId: alpha.id }, "sam@example.test", database)).toBe(true)
    // An admin's address must be free everywhere.
    expect(await emailTakenFor({ id: "", siteId: null }, "sam@example.test", database)).toBe(true)
  })
})

describe("signing in", () => {
  it("mails a sign-in link only for this site's account", async () => {
    await member("sam@example.test", alpha.id)
    expect(await createSignInLinkToken("sam@example.test", beta.id, database)).toBeNull()
    expect(await createSignInLinkToken("sam@example.test", alpha.id, database)).not.toBeNull()
  })

  it("refuses one site's sign-in link opened on another site's address", async () => {
    const sam = await member("sam@example.test", alpha.id)
    const token = await createWorkspaceAuthToken(sam.id, "login", database)
    await expect(consumeSignInLink(token, origin, beta.id, database)).rejects.toThrow("INVALID_OR_EXPIRED_TOKEN")
    const again = await createWorkspaceAuthToken(sam.id, "login", database)
    const { user } = await consumeSignInLink(again, origin, alpha.id, database)
    expect(user.id).toBe(sam.id)
  })

  it("makes a Google sign-in on a second site its own account, linked separately", async () => {
    const identity = { subject: "google-1", email: "sam@example.test", emailVerified: true, name: "Sam" }
    const first = await signInWithGoogle(identity, origin, alpha.id, database)
    const second = await signInWithGoogle(identity, origin, beta.id, database)
    expect(first.user.id).not.toBe(second.user.id)
    expect([first.user.siteId, second.user.siteId]).toEqual([alpha.id, beta.id])
    // The second sign-in on each site finds its own account again.
    expect((await signInWithGoogle(identity, origin, beta.id, database)).user.id).toBe(second.user.id)
    const links = await database
      .select({ userId: customShellOauthAccounts.userId })
      .from(customShellOauthAccounts)
      .where(eq(customShellOauthAccounts.providerAccountId, "google-1"))
    expect(links).toHaveLength(2)
  })

  it("lets an account with no site sign in anywhere, and a member on its own site only", () => {
    expect(accountSignsInOn({ siteId: null }, beta.id)).toBe(true)
    expect(accountSignsInOn({ siteId: alpha.id }, alpha.id)).toBe(true)
    expect(accountSignsInOn({ siteId: alpha.id }, beta.id)).toBe(false)
  })
})

describe("accounts an admin makes or changes", () => {
  const siteOf = async (id: string) =>
    (await database.select({ siteId: customShellUsers.siteId }).from(customShellUsers).where(eq(customShellUsers.id, id)))[0]
      ?.siteId

  it("puts a member made on the People page on the admin's open site, and the oldest when none is open", async () => {
    const made = await createAccountByAdmin("new@example.test", "New", "member", beta.id, database, undefined, "a-long-password")
    expect(await siteOf(made.id)).toBe(beta.id)
    const unplaced = await createAccountByAdmin("other@example.test", "Other", "member", null, database, undefined, "a-long-password")
    expect(await siteOf(unplaced.id)).toBe(alpha.id)
    const admin = await createAccountByAdmin("boss@example.test", "Boss", "admin", beta.id, database, undefined, "a-long-password")
    expect(await siteOf(admin.id)).toBeNull()
  })

  it("lets the same address be made by hand on a second site", async () => {
    await createAccountByAdmin("sam@example.test", "Sam", "member", alpha.id, database, undefined, "a-long-password")
    await expect(
      createAccountByAdmin("sam@example.test", "Sam", "member", alpha.id, database, undefined, "a-long-password")
    ).rejects.toThrow("ACCOUNT_EXISTS")
    await expect(
      createAccountByAdmin("sam@example.test", "Sam", "member", beta.id, database, undefined, "a-long-password")
    ).resolves.toBeTruthy()
    // An admin's address must be free on every site.
    await expect(
      createAccountByAdmin("sam@example.test", "Sam", "admin", null, database, undefined, "a-long-password")
    ).rejects.toThrow("ACCOUNT_EXISTS")
  })

  it("clears the site of a member made an admin, and gives a demoted admin the open site", async () => {
    await insertUser(database, { email: "keeper@example.test", role: "admin", siteId: null })
    const sam = await member("sam@example.test", alpha.id)
    await updateUserRole(sam.id, "admin", beta.id, database)
    expect(await siteOf(sam.id)).toBeNull()
    await updateUserRole(sam.id, "member", beta.id, database)
    expect(await siteOf(sam.id)).toBe(beta.id)
  })

  it("puts every member on the oldest site when the deployment serves one site", async () => {
    vi.stubEnv("CUSTOM_SHELL_WORKSPACE_BASE_DOMAIN", "")
    // Every address is the oldest site there, so an admin working in a
    // second site record must not strand the people they add or demote.
    const made = await createAccountByAdmin("new@example.test", "New", "member", beta.id, database, undefined, "a-long-password")
    expect(await siteOf(made.id)).toBe(alpha.id)
    await insertUser(database, { email: "keeper@example.test", role: "admin", siteId: null })
    const boss = await insertUser(database, { email: "boss@example.test", role: "admin", siteId: null })
    await updateUserRole(boss.id, "member", beta.id, database)
    expect(await siteOf(boss.id)).toBe(alpha.id)
  })

  it("refuses to make a member an admin while another site has the address", async () => {
    await insertUser(database, { email: "keeper@example.test", role: "admin", siteId: null })
    const sam = await member("sam@example.test", alpha.id)
    await member("sam@example.test", beta.id)
    await expect(updateUserRole(sam.id, "admin", alpha.id, database)).rejects.toThrow("EMAIL_ON_ANOTHER_SITE")
    expect(await siteOf(sam.id)).toBe(alpha.id)
  })
})

describe("whose people a site has", () => {
  it("puts a member in its own site's audience only", async () => {
    const sam = await member("sam@example.test", beta.id)
    const admin = await insertUser(database, { email: "boss@example.test", role: "admin", siteId: null })
    const inSite = async (siteId: string) =>
      (
        await database
          .select({ id: customShellUsers.id })
          .from(customShellUsers)
          .where(await userBelongsToWorkspaceCondition(siteId, database))
      ).map((row) => row.id)
    expect(await inSite(beta.id)).toEqual([sam.id])
    // The admin, with no site open, counts on the oldest site, as before.
    expect(await inSite(alpha.id)).toEqual([admin.id])
  })

  it("lists a site's members and the admins on its People list", async () => {
    await member("a@example.test", alpha.id)
    await member("b@example.test", beta.id)
    await insertUser(database, { email: "boss@example.test", role: "admin", siteId: null })
    const list = await listAccounts(
      { search: "", role: "all", status: "all", page: 1, pageSize: 50, sort: "created", direction: "asc", siteId: beta.id },
      database
    )
    expect(list.accounts.map((row) => row.email).sort()).toEqual(["b@example.test", "boss@example.test"])
  })

  it("lists every member for an admin in a second site record when the deployment serves one site", async () => {
    vi.stubEnv("CUSTOM_SHELL_WORKSPACE_BASE_DOMAIN", "")
    await member("a@example.test", alpha.id)
    const list = await listAccounts(
      { search: "", role: "all", status: "all", page: 1, pageSize: 50, sort: "created", direction: "asc", siteId: await memberSiteFor(beta.id, database) },
      database
    )
    expect(list.accounts.map((row) => row.email)).toEqual(["a@example.test"])
  })
})

describe("placing the accounts that already exist", () => {
  // The placement half of the migration, run again over seeded accounts.
  // Found by name, because each app numbers the shell's migrations its own way.
  const folder = path.join(process.cwd(), "drizzle")
  const file = readdirSync(folder).find((name) => name.endsWith("_custom_shell_accounts_per_site.sql"))
  const migration = readFileSync(path.join(folder, file ?? "missing.sql"), "utf8")
  const placement = migration.slice(migration.indexOf("DO $$"), migration.indexOf("END $$;") + "END $$;".length)

  const runPlacement = async (multisite: "on" | "off") => {
    await database.execute(sql`select set_config('custom_shell.multisite', ${multisite}, false)`)
    await database.execute(sql.raw(placement))
  }

  it("puts every member on the oldest site, and signs nobody out, when the deployment serves one site", async () => {
    const busyOnBeta = await member("busy@example.test", null)
    await database.execute(sql`create table app_saves (id serial primary key, user_id varchar(36), workspace_id varchar(36))`)
    await database.execute(sql`insert into app_saves (user_id, workspace_id) values (${busyOnBeta.id}, ${beta.id})`)
    await database.execute(sql`
      insert into sessions (id, user_id, token_hash, expires_at, created_at)
      values (gen_random_uuid()::text, ${busyOnBeta.id}, 'one-site-session', now() + interval '1 day', now())
    `)

    await runPlacement("off")

    const [row] = await database.select({ siteId: customShellUsers.siteId }).from(customShellUsers).where(eq(customShellUsers.id, busyOnBeta.id))
    expect(row?.siteId).toBe(alpha.id)
    const sessions = await database.execute(sql`select 1 from sessions where token_hash = 'one-site-session'`)
    expect(sessions.rows).toHaveLength(1)
  })

  it("gives each member the site it did most on, the oldest when it did nothing, and admins none", async () => {
    const busyOnBeta = await member("busy@example.test", null)
    const idle = await member("idle@example.test", null)
    const tied = await member("tied@example.test", null)
    const admin = await insertUser(database, { email: "boss@example.test", role: "admin", siteId: null })
    // A table holding a person and a site, as an app's saved lists, claims
    // and follows do. The placement reads every such table it finds.
    await database.execute(sql`create table app_saves (id serial primary key, user_id varchar(36), workspace_id varchar(36))`)
    const note = (userId: string, workspaceId: string) =>
      database.execute(sql`insert into app_saves (user_id, workspace_id) values (${userId}, ${workspaceId})`)
    await note(busyOnBeta.id, alpha.id)
    await note(busyOnBeta.id, beta.id)
    await note(busyOnBeta.id, beta.id)
    await note(tied.id, alpha.id)
    await note(tied.id, beta.id)
    // A purchase counts too, though its person column is not named user_id.
    const buyer = await member("buyer@example.test", null)
    await database.execute(sql`create table app_purchases (id serial primary key, buyer_user_id varchar(36), workspace_id varchar(36))`)
    await database.execute(sql`insert into app_purchases (buyer_user_id, workspace_id) values (${buyer.id}, ${beta.id})`)

    const memberSession = sql`
      insert into sessions (id, user_id, token_hash, expires_at, created_at)
      values (gen_random_uuid()::text, ${idle.id}, 'member-session', now() + interval '1 day', now())
    `
    await database.execute(memberSession)
    await database.execute(sql`
      insert into sessions (id, user_id, token_hash, expires_at, created_at)
      values (gen_random_uuid()::text, ${admin.id}, 'admin-session', now() + interval '1 day', now())
    `)

    await runPlacement("on")

    // Members sign in once more, on their own site; admins stay signed in.
    const left = await database.execute(sql`select token_hash from sessions`)
    expect(left.rows.map((row) => (row as { token_hash: string }).token_hash)).toEqual(["admin-session"])

    const siteOf = async (id: string) =>
      (await database.select({ siteId: customShellUsers.siteId }).from(customShellUsers).where(eq(customShellUsers.id, id)))[0]
        ?.siteId
    expect(await siteOf(busyOnBeta.id)).toBe(beta.id)
    expect(await siteOf(idle.id)).toBe(alpha.id)
    expect(await siteOf(tied.id)).toBe(alpha.id)
    expect(await siteOf(buyer.id)).toBe(beta.id)
    expect(await siteOf(admin.id)).toBeNull()
  })
})

it("leaves a one-site app's sign-in as it was", async () => {
  // Before this change every account had no site and was found everywhere.
  // In a one-site app every member is placed on that site, and the site is
  // the only one a request can be on, so every lookup finds what it did.
  const only = alpha
  await database.delete(customShellUsers)
  const sam = await member("sam@example.test", only.id)
  expect((await findUserByEmail("sam@example.test", only.id, database))?.id).toBe(sam.id)
  const rows = await database
    .select({ id: customShellUsers.id })
    .from(customShellUsers)
    .where(and(eq(customShellUsers.email, "sam@example.test")))
  expect(rows).toHaveLength(1)
})
