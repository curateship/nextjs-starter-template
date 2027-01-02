import { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

// A server function only runs inside the real server, so here it calls its
// handler straight through its input check.
vi.mock("@tanstack/react-start", async (importOriginal) => {
  type Handler = (ctx: { data: unknown }) => unknown
  const builder = (parse: (value: unknown) => unknown = (value) => value) => ({
    inputValidator: (schema: { parse: (value: unknown) => unknown }) =>
      builder((value) => schema.parse(value)),
    middleware: () => builder(parse),
    handler:
      (fn: Handler) =>
      (ctx: { data?: unknown } = {}) =>
        fn({ data: parse(ctx.data) }),
  })
  return {
    ...(await importOriginal<typeof import("@tanstack/react-start")>()),
    createServerFn: () => builder(),
    createServerOnlyFn: (fn: unknown) => fn,
  }
})
vi.mock("@/server/auth/origin", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/auth/origin")>()),
  requireAppOrigin: () => undefined,
  requestIp: () => "test",
}))

const emails = vi.hoisted(() => [] as { actionUrl: string }[])
vi.mock("@/server/email/send", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/email/send")>()),
  sendAuthEmail: async (email: { actionUrl: string }) => void emails.push(email),
}))

import { resendVerification, verifyEmail } from "@/lib/api/auth/auth"
import { createAuthToken } from "@/server/auth/security"
import { customShellAuthTokens, customShellUsers } from "@/server/schema"
import {
  createTestDatabase,
  insertUser,
  type TestDatabase,
} from "@/server/test-support"

/**
 * The verification link says whether it verified the address just now or found
 * it verified already, so the page can show "Email already verified" and a
 * Sign in link instead of the dead-link form (Tyler, 14 Dec 2026).
 */

let client: PGlite
let database: TestDatabase

beforeEach(async () => {
  const testDb = await createTestDatabase()
  client = testDb.client
  database = testDb.db
})

afterEach(async () => {
  await client.close()
})

async function unverifiedUser() {
  const user = await insertUser(database, { role: "member" })
  await database
    .update(customShellUsers)
    .set({ emailVerifiedAt: null })
    .where(eq(customShellUsers.id, user.id))
  return user
}

async function verifiedAt(userId: string) {
  const [row] = await database
    .select({ at: customShellUsers.emailVerifiedAt })
    .from(customShellUsers)
    .where(eq(customShellUsers.id, userId))
  return row!.at
}

describe("verifyEmail", () => {
  it("verifies a new address and says it was not verified before", async () => {
    const user = await unverifiedUser()
    const token = await createAuthToken(user.id, "verify_email", database)

    expect(await verifyEmail(token)).toEqual({ alreadyVerified: false })
    expect(await verifiedAt(user.id)).toBeInstanceOf(Date)
  })

  it("says already verified when the same link is opened again", async () => {
    const user = await unverifiedUser()
    const token = await createAuthToken(user.id, "verify_email", database)
    await verifyEmail(token)

    expect(await verifyEmail(token)).toEqual({ alreadyVerified: true })
  })

  it("says already verified for a second link to a verified address", async () => {
    const user = await unverifiedUser()
    const first = await createAuthToken(user.id, "verify_email", database)
    const second = await createAuthToken(user.id, "verify_email", database)
    await verifyEmail(first)
    const before = await verifiedAt(user.id)

    expect(await verifyEmail(second)).toEqual({ alreadyVerified: true })
    expect(await verifiedAt(user.id)).toEqual(before)
  })

  it("still refuses an expired link while the address is unverified", async () => {
    const user = await unverifiedUser()
    const token = await createAuthToken(user.id, "verify_email", database)
    await database
      .update(customShellAuthTokens)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(customShellAuthTokens.userId, user.id))

    await expect(verifyEmail(token)).rejects.toThrow("INVALID_OR_EXPIRED_TOKEN")
    expect(await verifiedAt(user.id)).toBeNull()
  })

  it("refuses a link that belongs to no account", async () => {
    await expect(verifyEmail("x".repeat(43))).rejects.toThrow(
      "INVALID_OR_EXPIRED_TOKEN"
    )
  })
})

describe("the link in the email", () => {
  it("carries the page the sign-up started from, and nothing outside the app", async () => {
    const user = await unverifiedUser()
    emails.length = 0
    await resendVerification(user.email, "/room/night-owls?from=invite")
    await resendVerification(user.email, "https://evil.com")
    await resendVerification(user.email)
    // Too long to carry is dropped, and the email still goes out.
    await resendVerification(user.email, `/room/${"x".repeat(600)}`)
    const redirects = emails.map((email) => new URL(email.actionUrl).searchParams.get("redirect"))
    expect(redirects).toEqual(["/room/night-owls?from=invite", null, null, null])
  })
})
