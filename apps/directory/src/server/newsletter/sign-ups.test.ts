import { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { confirmNewsletterSignUp, createNewsletterSignUp } from "@/server/newsletter/sign-ups"
import { newsletterSignUps } from "@/server/newsletter/schema"
import { upsertWorkspaceContact } from "@/server/people/contacts"
import { customShellContacts } from "@/server/schema"
import { createTestDatabase, insertWorkspace, type TestDatabase } from "@/server/test-support"

/** Typing an email puts nobody on a list. The link in the message does, once, for three days. */

let client: PGlite
let database: TestDatabase
let site: string

beforeEach(async () => {
  const testDb = await createTestDatabase()
  client = testDb.client
  database = testDb.db
  site = (await insertWorkspace(database, { name: "Alpha" })).id
})

afterEach(async () => {
  await client.close()
})

const people = () => database.select().from(customShellContacts).where(eq(customShellContacts.workspaceId, site))
const signUp = (email: string) => createNewsletterSignUp(site, { email, source: "Post: Best patios" }, database)

describe("a newsletter sign-up", () => {
  it("adds the person only when the link is clicked, and only once", async () => {
    const { token } = await signUp(" Ann@Example.com ")
    expect(await people()).toEqual([])
    expect(await confirmNewsletterSignUp(token, database)).toBe("joined")
    expect(await people()).toMatchObject([
      { email: "ann@example.com", status: "subscribed", tags: ["Newsletter"], source: "Post: Best patios" },
    ])
    expect(await confirmNewsletterSignUp(token, database)).toBe("already")
    expect(await confirmNewsletterSignUp("made-up", database)).toBe("unknown")
  })

  it("keeps the tags a person has, and puts back somebody who had opted out", async () => {
    await upsertWorkspaceContact(site, { email: "ann@example.com", tags: ["Owner"], status: "unsubscribed" }, database)
    const { token } = await signUp("ann@example.com")
    await confirmNewsletterSignUp(token, database)
    const [ann] = await people()
    expect(ann?.status).toBe("subscribed")
    expect([...(ann?.tags ?? [])].sort()).toEqual(["Newsletter", "Owner"])
  })

  it("runs out after three days, and refuses what is not an email", async () => {
    const { token } = await signUp("ann@example.com")
    await database.update(newsletterSignUps).set({ expiresAt: new Date(Date.now() - 1000) })
    expect(await confirmNewsletterSignUp(token, database)).toBe("expired")
    expect(await people()).toEqual([])
    await expect(signUp("not an email")).rejects.toThrow("does not look like an email")
  })
})
