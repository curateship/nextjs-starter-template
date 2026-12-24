import type { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { createEmail, updateEmail } from "@/server/account-emails/emails"
import { uuid } from "@/server/auth/security"
import { accountHistory } from "@/server/bans/history"
import { createTestDatabase, insertUser, type TestDatabase } from "@/server/test-support"

import { listRedditAccounts } from "./account-list"
import { passwordFingerprint, removeAccountPassword, revealAccountPassword, samePasswordNames, saveAccountPassword } from "./account-passwords"
import { createProject, readProjectView } from "./projects"
import { promoAccounts } from "./schema"

const ENCRYPTED = /^[A-Za-z0-9+/=]+\.[A-Za-z0-9+/=]+\.[A-Za-z0-9+/=]+$/
const NOW = new Date("2099-06-15T12:00:00Z")
const LATER = new Date("2099-06-16T12:00:00Z")

/**
 * An account's own password (Features/16, Parts 7, 10 and 12): kept
 * encrypted, shown only through the eye, compared by a fingerprint, and never
 * part of what a guest reads.
 */
describe("an account's password", () => {
  let client: PGlite
  let db: TestDatabase
  let userId: string

  beforeEach(async () => {
    vi.stubEnv("CUSTOM_SHELL_SECRET_ENCRYPTION_KEY", "a key for these tests only")
    const made = await createTestDatabase()
    client = made.client
    db = made.db
    userId = (await insertUser(db, { role: "admin" })).id
  })

  afterEach(async () => {
    vi.unstubAllEnvs()
    await client.close()
  })

  async function account(handle: string, patch: Partial<typeof promoAccounts.$inferInsert> = {}) {
    const id = uuid()
    await db.insert(promoAccounts).values({ id, userId, handle, ...patch })
    return id
  }
  const stored = async (id: string) => (await db.select().from(promoAccounts).where(eq(promoAccounts.id, id)))[0]
  const row = async (id: string) => (await listRedditAccounts(userId, { retired: true }, db, NOW)).find((each) => each.id === id)!

  it("is saved encrypted, shown through the eye and removed, and its history never holds it", async () => {
    const id = await account("sample_birch")
    await saveAccountPassword(userId, id, "correct horse 9!", db, NOW)

    const saved = await stored(id)
    expect(saved.passwordEncrypted).toMatch(ENCRYPTED)
    expect(saved.passwordEncrypted).not.toContain("correct horse 9!")
    expect(saved.passwordFingerprint).toMatch(/^[0-9a-f]{64}$/)
    expect(saved.passwordFingerprint).not.toContain("correct")
    expect(await revealAccountPassword(userId, id, db)).toBe("correct horse 9!")
    expect((await row(id)).password).toEqual({ kept: "own", saved: true })

    await removeAccountPassword(userId, id, db, LATER)
    const removed = await stored(id)
    expect(removed.passwordEncrypted).toBe("")
    expect(removed.passwordFingerprint).toBe("")
    expect(await revealAccountPassword(userId, id, db)).toBe("")
    expect((await row(id)).password).toEqual({ kept: "own", saved: false })

    const history = await accountHistory(userId, id, db)
    expect(history.map((line) => line.kind)).toEqual(["password_removed", "password_saved"])
    expect(JSON.stringify(history)).not.toContain("correct horse")
  })

  it("carries no password in the list, only whether one is saved", async () => {
    const id = await account("sample_birch")
    await saveAccountPassword(userId, id, "correct horse 9!", db, NOW)
    const saved = await stored(id)
    const listed = await row(id)

    expect(Object.keys(listed)).not.toContain("passwordEncrypted")
    expect(Object.keys(listed)).not.toContain("passwordFingerprint")
    const sent = JSON.stringify(listed)
    expect(sent).not.toContain("correct horse")
    expect(sent).not.toContain(saved.passwordEncrypted)
    expect(sent).not.toContain(saved.passwordFingerprint)
  })

  it("refuses another person's account, an empty box, Medium and a YouTube channel", async () => {
    const id = await account("sample_birch")
    const stranger = (await insertUser(db, { role: "admin" })).id
    await saveAccountPassword(userId, id, "correct horse 9!", db, NOW)

    await expect(saveAccountPassword(stranger, id, "another one", db)).rejects.toThrow("not there any more")
    await expect(revealAccountPassword(stranger, id, db)).rejects.toThrow("not there any more")
    await expect(removeAccountPassword(stranger, id, db)).rejects.toThrow("not there any more")
    expect(await revealAccountPassword(userId, id, db)).toBe("correct horse 9!")

    await expect(saveAccountPassword(userId, id, "   ", db)).rejects.toThrow("Type the password first")
    // Too long is refused, never cut short, and the saved one stays.
    await expect(saveAccountPassword(userId, id, "x".repeat(501), db)).rejects.toThrow("500 characters at most")
    expect(await revealAccountPassword(userId, id, db)).toBe("correct horse 9!")
    const medium = await account("sample_writer", { platform: "medium" })
    await expect(saveAccountPassword(userId, medium, "anything", db)).rejects.toThrow("has no password to keep")
    expect((await row(medium)).password).toEqual({ kept: "none", saved: false })
    const channel = await account("SampleChannel", { platform: "youtube" })
    await expect(saveAccountPassword(userId, channel, "anything", db)).rejects.toThrow("Save the password on that email")
  })

  it("refuses to keep one with no encryption key on the server", async () => {
    const id = await account("sample_birch")
    vi.stubEnv("CUSTOM_SHELL_SECRET_ENCRYPTION_KEY", "")
    await expect(saveAccountPassword(userId, id, "correct horse 9!", db)).rejects.toThrow("ENCRYPTION_NOT_CONFIGURED")
    expect((await stored(id)).passwordEncrypted).toBe("")
  })

  it("reads a YouTube channel's password from its Google email, and keeps no copy", async () => {
    const channel = await account("SampleChannel", { platform: "youtube" })
    expect(await revealAccountPassword(userId, channel, db)).toBe("")
    expect((await row(channel)).password).toEqual({ kept: "email", saved: false })
    expect((await row(channel)).missing).toEqual(["password", "authenticator", "email"])

    const emailId = await createEmail(userId, "sample.channel@gmail.com", db, NOW)
    await db.update(promoAccounts).set({ emailId }).where(eq(promoAccounts.id, channel))
    expect((await row(channel)).password).toEqual({ kept: "email", saved: false })
    expect((await row(channel)).missing).toEqual(["password", "authenticator"])

    await updateEmail(userId, emailId, { password: "the google one", totpSecret: "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ" }, db, NOW)
    expect(await revealAccountPassword(userId, channel, db)).toBe("the google one")
    expect((await row(channel)).password).toEqual({ kept: "email", saved: true })
    expect((await row(channel)).missing).toEqual([])
    expect((await stored(channel)).passwordEncrypted).toBe("")
  })

  it("says what an account is missing, and a ban or Signed out says its own line instead", async () => {
    // Signed in (a handle) and past its warm-up, so no other line is in the way.
    const old = new Date(NOW.getTime() - 400 * 86_400_000)
    const id = await account("sample_birch", { redditCreatedAt: old })
    expect((await row(id)).missing).toEqual(["password", "authenticator", "email"])
    expect((await row(id)).detailsLine).toBe("No password saved, no authenticator, no email linked")

    await saveAccountPassword(userId, id, "correct horse 9!", db, NOW)
    expect((await row(id)).detailsLine).toBe("No authenticator, no email linked")

    // Nobody signed in: "Signed out" is the line, and Filter still finds what is missing.
    const signedOut = await account("", { redditCreatedAt: old })
    expect((await row(signedOut)).status.warning).toBe("Signed out")
    expect((await row(signedOut)).detailsLine).toBeNull()
    expect((await row(signedOut)).missing).toEqual(["password", "authenticator", "email"])

    // Stopped by a ban screen: the ban is the line.
    await db.update(promoAccounts).set({ banScreenAt: NOW, statusOverride: "ready" }).where(eq(promoAccounts.id, id))
    expect((await row(id)).detailsLine).toBeNull()

    // Medium has no password or authenticator to miss, and a retired account is missing nothing.
    const medium = await account("sample_writer", { platform: "medium" })
    expect((await row(medium)).missing).toEqual(["email"])
    await db.update(promoAccounts).set({ retiredAt: NOW }).where(eq(promoAccounts.id, medium))
    expect((await row(medium)).missing).toEqual([])
    expect((await row(medium)).detailsLine).toBeNull()
  })

  it("says Still seller's password on a bought account until its password changes", async () => {
    const id = await account("sample_birch", { source: "bought", seller: "A seller", redditCreatedAt: new Date(NOW.getTime() - 400 * 86_400_000) })
    expect((await row(id)).missing).not.toContain("seller_password")

    await saveAccountPassword(userId, id, "the seller's", db, NOW)
    expect((await row(id)).missing).toContain("seller_password")
    expect((await row(id)).detailsLine).toBe("No authenticator, no email linked, still seller's password")
    // The same one typed again is not a change.
    await saveAccountPassword(userId, id, "the seller's", db, LATER)
    expect((await stored(id)).passwordChangedAt).toBeNull()
    expect((await row(id)).missing).toContain("seller_password")

    await saveAccountPassword(userId, id, "my own now", db, LATER)
    expect((await stored(id)).passwordChangedAt).toEqual(LATER)
    expect((await row(id)).missing).not.toContain("seller_password")

    // Removing the first one counts as a change too, so the next one saved is not called the seller's.
    const other = await account("sample_oak", { source: "bought" })
    await saveAccountPassword(userId, other, "the seller's too", db, NOW)
    await removeAccountPassword(userId, other, db, LATER)
    await saveAccountPassword(userId, other, "typed again", db, LATER)
    expect((await row(other)).missing).not.toContain("seller_password")

    // An account he made never says it.
    const made = await account("sample_elm", { source: "made" })
    await saveAccountPassword(userId, made, "first one", db, NOW)
    expect((await row(made)).missing).not.toContain("seller_password")
  })

  it("warns on both rows when two accounts have one password, and counts three or more", async () => {
    const old = new Date(NOW.getTime() - 400 * 86_400_000)
    const birch = await account("sample_birch", { redditCreatedAt: old })
    const oak = await account("sample_oak", { platform: "x", xJoinedAt: old, signedInAt: old })
    await saveAccountPassword(userId, birch, "shared one", db, NOW)
    expect((await row(birch)).samePassword).toEqual([])

    await saveAccountPassword(userId, oak, "shared one", db, NOW)
    expect(await revealAccountPassword(userId, oak, db)).toBe("shared one")
    expect((await row(birch)).samePassword).toEqual(["@sample_oak"])
    expect((await row(birch)).detailsLine).toBe("Same password as @sample_oak")
    expect((await row(oak)).samePassword).toEqual(["u/sample_birch"])
    expect((await row(oak)).detailsLine).toBe("Same password as u/sample_birch")

    // One whose name was never read is named by its network.
    const unnamed = await account("", { platform: "linkedin" })
    await saveAccountPassword(userId, unnamed, "shared one", db, NOW)
    expect((await row(birch)).samePassword).toEqual(["@sample_oak", "a LinkedIn account"])
    expect((await row(birch)).detailsLine).toBe("Same password as 2 other accounts")

    // Changing one clears it from every row that named it; removing another clears the rest.
    await saveAccountPassword(userId, unnamed, "its own", db, LATER)
    expect((await row(birch)).detailsLine).toBe("Same password as @sample_oak")
    await removeAccountPassword(userId, oak, db, LATER)
    expect((await row(birch)).samePassword).toEqual([])
    expect((await row(oak)).samePassword).toEqual([])
    expect((await row(birch)).detailsLine).toBe("No authenticator, no email linked")
  })

  it("never compares an account with its own email, or with another person's account", async () => {
    const birch = await account("sample_birch")
    const emailId = await createEmail(userId, "sample.birch@gmail.com", db, NOW)
    await db.update(promoAccounts).set({ emailId }).where(eq(promoAccounts.id, birch))
    await updateEmail(userId, emailId, { password: "shared one" }, db, NOW)
    await saveAccountPassword(userId, birch, "shared one", db, NOW)
    expect((await row(birch)).samePassword).toEqual([])

    const stranger = (await insertUser(db, { role: "admin" })).id
    const theirs = uuid()
    await db.insert(promoAccounts).values({ id: theirs, userId: stranger, handle: "someone_else" })
    await saveAccountPassword(stranger, theirs, "shared one", db, NOW)
    expect(await samePasswordNames(userId, db)).toEqual(new Map())
    expect(await samePasswordNames(stranger, db)).toEqual(new Map())
  })

  it("gives one password one fingerprint, and another key a different one", () => {
    expect(passwordFingerprint("shared one")).toBe(passwordFingerprint("shared one"))
    expect(passwordFingerprint("shared one")).not.toBe(passwordFingerprint("shared one "))
    const first = passwordFingerprint("shared one")
    vi.stubEnv("CUSTOM_SHELL_SECRET_ENCRYPTION_KEY", "a different key")
    expect(passwordFingerprint("shared one")).not.toBe(first)
  })

  it("gives a guest's read of the project no password, no name and no line", async () => {
    const projectId = await createProject(userId, "A project", db)
    const birch = await account("sample_birch", { projectId, redditCreatedAt: new Date(NOW.getTime() - 400 * 86_400_000) })
    // In another project, so the first project's page has no reason of its own to name it.
    const oak = await account("sample_oak", { projectId: await createProject(userId, "Another project", db) })
    await saveAccountPassword(userId, birch, "shared one", db, NOW)
    await saveAccountPassword(userId, oak, "shared one", db, NOW)
    const saved = await stored(birch)

    // The project's page is all a guest sent from Project ever reads of an account.
    const view = await readProjectView(userId, projectId, db, NOW)
    expect(view.accounts.map((each) => each.id)).toEqual([birch])
    const sent = JSON.stringify(view)
    expect(sent).not.toMatch(/password/i)
    expect(sent).not.toContain("shared one")
    expect(sent).not.toContain(saved.passwordEncrypted)
    expect(sent).not.toContain(saved.passwordFingerprint)
    expect(sent).not.toContain("sample_oak")
    expect(sent).not.toMatch(/Same password|No authenticator|No email linked/)
  })
})
