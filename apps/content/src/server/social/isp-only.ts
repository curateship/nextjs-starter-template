import { and, eq, inArray, isNull } from "drizzle-orm"

import { PROXY_KIND_LABELS } from "@/lib/browser/wording"
import { handleWords, ISP_ONLY_NETWORKS, needsIspProxy } from "@/lib/social/networks"
import type { ProxyKind } from "@/lib/social/options"
import { promoProfiles, promoProxies } from "@/server/browser/schema"
import { db as defaultDb, type CustomShellDb } from "@/server/db"

import { promoAccounts } from "./schema"

/**
 * A YouTube account on a browser profile only goes out through an ISP proxy
 * (`ISP_ONLY_NETWORKS`; `workspace/docs/anti-detect-dashboard.md`). Kept at
 * every door that could break it: putting the account on a profile, giving
 * its profile another proxy, changing that proxy's kind, deleting that proxy,
 * and starting the account's YouTube work. A phone is left out, and an ISP
 * proxy takes any other network's accounts too.
 */

export const ISP_ONLY_WORDS = "A YouTube account on a browser profile only goes out through an ISP proxy"

type ProxyFacts = { label: string; host: string; port: number; kind: ProxyKind }

function proxyWords(proxy: ProxyFacts | null): string {
  if (!proxy) return "no proxy, from this machine's own address"
  return `${proxy.label || `${proxy.host}:${proxy.port}`}, a ${PROXY_KIND_LABELS[proxy.kind].toLowerCase()} proxy`
}

/** The profile's name and the proxy it goes out through, or null when it is not this person's. */
async function profileAndProxy(userId: string, profileId: string, db: CustomShellDb) {
  const [row] = await db
    .select({ name: promoProfiles.name, label: promoProxies.label, host: promoProxies.host, port: promoProxies.port, kind: promoProxies.kind })
    .from(promoProfiles)
    .leftJoin(promoProxies, eq(promoProxies.id, promoProfiles.proxyId))
    .where(and(eq(promoProfiles.id, profileId), eq(promoProfiles.userId, userId)))
    .limit(1)
  if (!row) return null
  const proxy = row.kind && row.host !== null && row.port !== null ? { label: row.label ?? "", host: row.host, port: row.port, kind: row.kind } : null
  return { name: row.name, proxy }
}

/** Refuses putting a YouTube account on a browser profile that does not go out through an ISP proxy. */
export async function refuseProfileOffIsp(userId: string, platform: string, profileId: string | null, db: CustomShellDb = defaultDb): Promise<void> {
  if (!profileId || !needsIspProxy(platform)) return
  const found = await profileAndProxy(userId, profileId, db)
  if (!found || found.proxy?.kind === "isp") return
  throw new Error(
    `${ISP_ONLY_WORDS}. The profile ${found.name} goes out through ${proxyWords(found.proxy)}. Give it an ISP proxy under Anti Detect → Profiles, or pick another profile or a phone.`
  )
}

/** The first YouTube account still in use on any of these profiles, with its profile's name. */
async function ispAccountOn(userId: string, profileIds: string[], db: CustomShellDb) {
  if (!profileIds.length) return null
  const [row] = await db
    .select({ handle: promoAccounts.handle, platform: promoAccounts.platform, profile: promoProfiles.name })
    .from(promoAccounts)
    .innerJoin(promoProfiles, eq(promoProfiles.id, promoAccounts.profileId))
    .where(
      and(
        eq(promoAccounts.userId, userId),
        inArray(promoAccounts.profileId, profileIds),
        inArray(promoAccounts.platform, [...ISP_ONLY_NETWORKS]),
        isNull(promoAccounts.retiredAt)
      )
    )
    .limit(1)
  if (!row) return null
  return { name: row.handle ? handleWords(row.platform, row.handle) : "a YouTube account not signed in yet", profile: row.profile }
}

/** Refuses giving a profile that holds a YouTube account a proxy that is not ISP, or none. */
export async function refuseProfileLeavingIsp(userId: string, profileId: string, nextProxyId: string | null, db: CustomShellDb = defaultDb): Promise<void> {
  if (nextProxyId) {
    const [next] = await db.select({ kind: promoProxies.kind }).from(promoProxies).where(eq(promoProxies.id, nextProxyId)).limit(1)
    if (next?.kind === "isp") return
  }
  const held = await ispAccountOn(userId, [profileId], db)
  if (!held) return
  throw new Error(
    `${ISP_ONLY_WORDS}, and the profile ${held.profile} holds ${held.name}. Pick an ISP proxy, or move the account to another profile or a phone first.`
  )
}

/**
 * Refuses changing these proxies away from ISP, or deleting them, while a
 * YouTube account goes out through one of them. `nextKind` is the kind they
 * are changing to; leave it out for a delete.
 */
export async function refuseProxiesLeavingIsp(userId: string, proxyIds: string[], nextKind: ProxyKind | null, db: CustomShellDb = defaultDb): Promise<void> {
  if (!proxyIds.length || nextKind === "isp") return
  const profiles = await db
    .select({ id: promoProfiles.id })
    .from(promoProfiles)
    .innerJoin(promoProxies, eq(promoProxies.id, promoProfiles.proxyId))
    .where(and(eq(promoProfiles.userId, userId), inArray(promoProfiles.proxyId, proxyIds), eq(promoProxies.kind, "isp")))
  const held = await ispAccountOn(userId, profiles.map((profile) => profile.id), db)
  if (!held) return
  throw new Error(
    `${ISP_ONLY_WORDS}, and ${held.name} goes out through this proxy in the profile ${held.profile}. ${
      nextKind ? "Keep it ISP" : "Keep the proxy"
    }, or give that profile another ISP proxy first.`
  )
}

/** The plain reason a YouTube account's work cannot start on its profile, or null when it can. */
export async function ispRefusalForAccount(
  account: { userId: string; platform: string; profileId: string | null; phoneId: string | null; handle: string },
  db: CustomShellDb = defaultDb
): Promise<string | null> {
  if (account.phoneId || !account.profileId || !needsIspProxy(account.platform)) return null
  const found = await profileAndProxy(account.userId, account.profileId, db)
  if (!found || found.proxy?.kind === "isp") return null
  const name = handleWords(account.platform, account.handle) || "This YouTube channel"
  return `${ISP_ONLY_WORDS}, and ${name}'s profile ${found.name} goes out through ${proxyWords(found.proxy)}. Give the profile an ISP proxy under Anti Detect → Profiles first.`
}
