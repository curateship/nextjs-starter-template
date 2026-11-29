import type { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { createProfile, updateProfile } from "@/server/browser/profiles"
import { deleteProxies, updateProxy } from "@/server/browser/proxies"
import { promoProxies } from "@/server/browser/schema"
import { addAccount, setAccountRunsOn } from "@/server/social/accounts"
import { ispRefusalForAccount } from "@/server/social/isp-only"
import { promoAccounts } from "@/server/social/schema"
import { createTestDatabase, insertUser, type TestDatabase } from "@/server/test-support"

/**
 * A YouTube account on a browser profile only goes out through an ISP proxy,
 * and an ISP proxy takes any network's accounts (Tyler, 29 Nov 2026: "Youtube
 * accounts can only use ISP but ISP proxy can be use whereevr"). A phone is
 * left out: "for shorts, youtube should not be limited to just ISP proxy".
 */

// A proxy's host must look public; the check is left out, as nothing here connects.
vi.mock("@/server/browser/proxy-probe", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/browser/proxy-probe")>()),
  assertPublicProxyHost: async () => {},
}))

describe("YouTube accounts on a browser profile go out through an ISP proxy", () => {
  let client: PGlite
  let db: TestDatabase
  let userId: string

  beforeEach(async () => {
    ;({ client, db } = await createTestDatabase())
    userId = (await insertUser(db, { role: "admin" })).id
    await db.insert(promoProxies).values([
      { id: "isp", userId, label: "Home line", kind: "isp", host: "203.0.113.10", port: 8000 },
      { id: "isp-2", userId, label: "Second home line", kind: "isp", host: "203.0.113.11", port: 8000 },
      { id: "res", userId, label: "US residential 3", kind: "residential", host: "203.0.113.12", port: 8000 },
    ])
  })

  afterEach(async () => {
    await client.close()
  })

  const proxyInput = (kind: "isp" | "residential") =>
    ({ label: "Home line", kind, protocol: "http", host: "203.0.113.10", port: 8000, username: "", password: "", country: "", monthlyCost: null, renewsOn: null }) as const
  const profileInput = (name: string, proxyId: string | null) => ({ name, proxyId, notes: "", folderId: null, labelId: null, tags: [] })
  const youtubeOn = (profileId: string) => addAccount(userId, { profileId, phoneId: null, voiceId: null, platform: "youtube" }, db)

  it("puts a YouTube account only on a profile with an ISP proxy, and any network's account on one", async () => {
    const isp = await createProfile(userId, { name: "Channel", proxyId: "isp" }, db)
    const residential = await createProfile(userId, { name: "Persona", proxyId: "res" }, db)
    const bare = await createProfile(userId, { name: "No proxy" }, db)
    await expect(youtubeOn(residential)).rejects.toThrow("The profile Persona goes out through US residential 3, a residential proxy")
    await expect(youtubeOn(bare)).rejects.toThrow("goes out through no proxy")
    await expect(youtubeOn(isp)).resolves.toBeTruthy()
    await expect(addAccount(userId, { profileId: isp, phoneId: null, voiceId: null, platform: "reddit" }, db)).resolves.toBeTruthy()
  })

  it("refuses moving a YouTube account onto a profile without an ISP proxy", async () => {
    const isp = await createProfile(userId, { name: "Channel", proxyId: "isp" }, db)
    const residential = await createProfile(userId, { name: "Persona", proxyId: "res" }, db)
    const channel = await youtubeOn(isp)
    await expect(setAccountRunsOn(userId, channel, { profileId: residential, phoneId: null }, db)).rejects.toThrow("only goes out through an ISP proxy")
  })

  it("keeps a profile holding a YouTube account on an ISP proxy", async () => {
    const isp = await createProfile(userId, { name: "Channel", proxyId: "isp" }, db)
    await youtubeOn(isp)
    await expect(updateProfile(userId, isp, profileInput("Channel", "res"), db)).rejects.toThrow("the profile Channel holds a YouTube account")
    await expect(updateProfile(userId, isp, profileInput("Channel", null), db)).rejects.toThrow("Pick an ISP proxy")
    await expect(updateProfile(userId, isp, profileInput("Channel", "isp-2"), db)).resolves.toBeUndefined()
  })

  it("keeps a proxy a YouTube account goes out through ISP, and in place", async () => {
    const isp = await createProfile(userId, { name: "Channel", proxyId: "isp" }, db)
    await youtubeOn(isp)
    await expect(updateProxy(userId, "isp", proxyInput("residential"), db)).rejects.toThrow("Keep it ISP")
    await expect(deleteProxies(userId, ["isp"], db)).rejects.toThrow("Keep the proxy")
    // Another change, and a proxy nobody's YouTube account uses, go through.
    await expect(updateProxy(userId, "isp", proxyInput("isp"), db)).resolves.toBeUndefined()
    await expect(deleteProxies(userId, ["isp-2"], db)).resolves.toEqual({ deleted: ["isp-2"] })
  })

  it("stops a YouTube channel's work on a profile left off ISP, and never one on a phone", async () => {
    const residential = await createProfile(userId, { name: "Persona", proxyId: "res" }, db)
    // Placed before the rule, as the database can hold.
    await db.insert(promoAccounts).values({ id: "old", userId, platform: "youtube", handle: "oldchannel", profileId: residential })
    const [row] = await db.select().from(promoAccounts).where(eq(promoAccounts.id, "old"))
    expect(await ispRefusalForAccount(row, db)).toMatch(/profile Persona goes out through US residential 3/)
    expect(await ispRefusalForAccount({ ...row, profileId: null, phoneId: "a-phone" }, db)).toBeNull()
    expect(await ispRefusalForAccount({ ...row, platform: "reddit" }, db)).toBeNull()
  })
})
