import type { PGlite } from "@electric-sql/pglite"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { uuid } from "@/server/auth/security"
import { listRedditAccounts } from "@/server/social/account-list"
import { createProject } from "@/server/social/projects"
import { redditAccountResults, removalWarning } from "@/server/social/reddit/account-results"
import { promoAccounts, promoComments, promoFinds, promoKeywords } from "@/server/social/schema"
import { createTestDatabase, insertUser, type TestDatabase } from "@/server/test-support"

describe("how a Reddit account's comments did (Features task Part 5)", () => {
  let client: PGlite
  let db: TestDatabase
  let userId: string
  let accountId: string
  let keywordId: string

  beforeEach(async () => {
    ;({ client, db } = await createTestDatabase())
    userId = (await insertUser(db, { role: "admin" })).id
    accountId = uuid()
    await db.insert(promoAccounts).values({ id: accountId, userId, handle: "birch" })
    keywordId = uuid()
    await db.insert(promoKeywords).values({ id: keywordId, userId, projectId: await createProject(userId, "A project", db), term: "a term" })
  })

  afterEach(async () => {
    await client.close()
  })

  async function comment(subreddit: string, reading: Partial<typeof promoComments.$inferInsert> = {}) {
    const findId = uuid()
    await db.insert(promoFinds).values({ id: findId, userId, keywordId, redditId: `t3_${findId.slice(0, 6)}`, permalink: `/r/${subreddit}/comments/x/`, subreddit, title: "A post", status: "commented" })
    await db.insert(promoComments).values({ id: uuid(), userId, findId, accountId, text: "Words", commentUrl: "https://reddit.com/c", ...reading })
  }
  const read = (stillVisible: boolean, upvotes = 3, replyCount = 1) => ({ stillVisible, upvotes, replyCount, checkedAs: "stranger" as const, checkedAt: new Date() })

  it("adds up only the comments read, and counts removals by subreddit", async () => {
    await comment("SaaS", read(true, 10, 2))
    await comment("SaaS", read(false))
    await comment("SaaS", read(false))
    await comment("startups", read(false))
    await comment("startups")
    await comment("startups", { ...read(false), deletedAt: new Date() })
    await comment("startups", { status: "failed", commentUrl: "" })

    const results = (await redditAccountResults(userId, [accountId], db)).get(accountId)
    expect(results).toMatchObject({ sent: 6, checked: 4, upvotes: 19, replies: 5, removed: 3 })
    expect(results?.removedIn).toEqual([
      { subreddit: "SaaS", removed: 2, checked: 3 },
      { subreddit: "startups", removed: 1, checked: 1 },
    ])
    expect(removalWarning(results)).toBe("2 of 3 checked comments removed in r/SaaS")
  })

  it("puts the warning on the account's row, and none for a single removal", async () => {
    await comment("SaaS", read(false))
    let [row] = await listRedditAccounts(userId, { retired: false }, db)
    expect(row.status.warning).toBeNull()
    expect(row.results).toMatchObject({ sent: 1, removed: 1 })

    await comment("SaaS", read(false))
    ;[row] = await listRedditAccounts(userId, { retired: false }, db)
    expect(row.status.warning).toBe("2 of 2 checked comments removed in r/SaaS")
  })
})
