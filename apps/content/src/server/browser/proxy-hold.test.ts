import type { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { uuid } from "@/server/auth/security"
import { customShellNotifications } from "@/server/schema"
import { promoAccounts, promoProjects } from "@/server/social/schema"
import { createTestDatabase, insertUser, type TestDatabase } from "@/server/test-support"

import { recordBan } from "@/server/bans/record"
import { proxyBanCounts } from "@/server/bans/rules"
import { promoBans } from "@/server/bans/schema"

import { heldBy, refuseProxyOtherProject, releaseProxy, replaceProxy } from "./proxy-hold"
import { captchaIfNewlyBlocked } from "./proxy-quality"
import { readProxySettings, takeIpqsLookup } from "./proxy-settings"
import { promoProfiles, promoProxies, promoProxyCaptchas, promoProxySettings } from "./schema"

/** What a Bad proxy does to its accounts, and the IPQualityScore allowance (`workspace/docs/browser/proxy-quality.md`). */
describe("a proxy's quality, kept", () => {
  let client: PGlite
  let db: TestDatabase
  let userId: string

  beforeEach(async () => {
    ;({ client, db } = await createTestDatabase())
    userId = (await insertUser(db, { role: "admin" })).id
  })

  afterEach(async () => {
    await client.close()
  })

  async function proxy(id: string, change: Partial<typeof promoProxies.$inferInsert> = {}) {
    await db.insert(promoProxies).values({ id, userId, label: id, host: `${id}.example.test`, port: 8080, kind: "isp", country: "US", ...change })
  }

  async function profile(name: string, proxyId: string | null) {
    const id = uuid()
    await db.insert(promoProfiles).values({ id, userId, name, proxyId, volumeName: `promo-${id}` })
    return id
  }

  async function project(name: string) {
    const id = uuid()
    await db.insert(promoProjects).values({ id, userId, name })
    return id
  }

  async function account(profileId: string, projectId: string | null = null, platform = "reddit") {
    const id = uuid()
    await db.insert(promoAccounts).values({ id, userId, platform, profileId, projectId })
    return id
  }

  it("keeps a ban on a fixed address after the proxy is deleted and pasted again (part 36)", async () => {
    const fixed = { fixedAddress: true, grade: "bad" as const, lastTestResult: { ok: true, ip: "203.0.113.7", country: "US" } }
    await proxy("old", fixed)
    const accountId = await account(await profile("Main", "old"), null, "instagram")
    await recordBan(userId, { accountId, kind: "suspended", words: "Suspended" }, db)
    const [ban] = await db.select().from(promoBans)
    expect(ban.proxyIp).toBe("203.0.113.7")
    expect(ban.proxyGrade).toBe("bad")
    expect(ban.proxyKind).toBe("isp")

    await db.delete(promoProxies).where(eq(promoProxies.id, "old"))
    await proxy("again", fixed)
    expect((await proxyBanCounts(userId, ["again"], db)).get("again")).toEqual({ instagram: 1 })
    // A rotating proxy that happens to show the same address is not marked.
    await proxy("rotating", { lastTestResult: { ok: true, ip: "203.0.113.7", country: "US" } })
    expect((await proxyBanCounts(userId, ["rotating"], db)).get("rotating")).toBeUndefined()
  })

  it("counts a captcha once, when a sign-in look first finds the challenge (part 58)", async () => {
    await proxy("p")
    const accountId = await account(await profile("Main", "p"))
    await captchaIfNewlyBlocked(accountId, "reddit", true, db)
    await db.update(promoAccounts).set({ blocked: true }).where(eq(promoAccounts.id, accountId))
    await captchaIfNewlyBlocked(accountId, "reddit", true, db)
    await captchaIfNewlyBlocked(accountId, "reddit", false, db)
    expect(await db.select().from(promoProxyCaptchas)).toHaveLength(1)
  })

  it("holds an account's jobs while its proxy is Bad, until Release", async () => {
    await proxy("bad", { grade: "bad", badSince: new Date(Date.now() - 60_000) })
    const place = { profileId: await profile("Main", "bad"), phoneId: null }
    expect(await heldBy(place, db)).toEqual({ id: "bad", name: "bad" })
    await releaseProxy(userId, "bad", db)
    expect(await heldBy(place, db)).toBeNull()
    // Bad again later: held again.
    await db.update(promoProxies).set({ badSince: new Date(Date.now() + 60_000) }).where(eq(promoProxies.id, "bad"))
    expect(await heldBy(place, db)).not.toBeNull()
  })

  it("moves a Bad proxy's profiles to Good spares of its kind, one each, and names the gap", async () => {
    await proxy("bad", { grade: "bad" })
    await proxy("spare-isp", { grade: "good" })
    await proxy("spare-residential", { grade: "good", kind: "residential" })
    await proxy("watch-isp", { grade: "watch" })
    const first = await profile("One", "bad")
    await profile("Two", "bad")

    const outcome = await replaceProxy(userId, "bad", db)

    expect(outcome.moved).toEqual([{ profile: "One", to: "spare-isp" }])
    expect(outcome.gap).toContain("No Good ISP proxy nobody uses was left for 1 profile")
    expect(outcome.gap).toMatch(/Add an? .*ISP proxy/)
    const [moved] = await db.select({ proxyId: promoProfiles.proxyId }).from(promoProfiles).where(eq(promoProfiles.id, first))
    expect(moved.proxyId).toBe("spare-isp")
  })

  it("refuses an account of a second project on a proxy, and lets the same project share it", async () => {
    await proxy("line")
    const alpha = await project("Alpha")
    const beta = await project("Beta")
    await account(await profile("One", "line"), alpha)
    const second = await profile("Two", "line")

    await expect(refuseProxyOtherProject(userId, { id: null, projectId: beta }, { profileId: second, phoneId: null }, db)).rejects.toThrow(
      "The proxy line already carries accounts of the project Alpha, and this account is in Beta."
    )
    await expect(refuseProxyOtherProject(userId, { id: null, projectId: alpha }, { profileId: second, phoneId: null }, db)).resolves.toBeUndefined()
  })

  it("counts IPQualityScore lookups to the month's cap, starts again each month, and rings once at 9 in 10", async () => {
    await db.insert(promoProxySettings).values({ id: "default", ipqsMonthlyCap: 10 })
    const december = new Date("2026-12-10T12:00:00Z")
    for (let index = 0; index < 10; index += 1) expect(await takeIpqsLookup(db, december)).toBe(true)
    expect(await takeIpqsLookup(db, december)).toBe(false)
    expect((await readProxySettings(db, december)).ipqs.used).toBe(10)

    const bells = await db.select().from(customShellNotifications).where(eq(customShellNotifications.recipientUserId, userId))
    expect(bells.map((bell) => bell.message)).toEqual(["Blacklist lookups nearly used: 9 of 10"])

    const january = new Date("2027-01-02T12:00:00Z")
    expect(await takeIpqsLookup(db, january)).toBe(true)
    expect((await readProxySettings(db, january)).ipqs.used).toBe(1)
  })
})
