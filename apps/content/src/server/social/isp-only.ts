import { and, eq, inArray, isNull, ne } from "drizzle-orm"

import { PROXY_KIND_LABELS } from "@/lib/browser/wording"
import { kindList, ruleRefusal, type NetworkRule } from "@/lib/browser/proxy-rules"
import type { ProxyGrade } from "@/lib/browser/proxy-quality"
import { handleWords, isNetwork, NETWORK_NAMES, type Network } from "@/lib/social/networks"
import type { ProxyKind } from "@/lib/social/options"
import { promoProfiles, promoProxies } from "@/server/browser/schema"
import { readProxySettings } from "@/server/browser/proxy-settings"
import { promoPhones } from "@/server/phones/schema"
import { db as defaultDb, type CustomShellDb } from "@/server/db"

import { promoAccounts } from "./schema"

/**
 * Each network's proxy rule (the ⋮ of Anti Detect, under Proxies; `workspace/docs/browser/
 * proxy-quality.md`, part 39), kept at every door that could break it:
 * putting the account on a profile or a Wi-Fi phone, giving its profile
 * another proxy, changing that proxy's kind, deleting that proxy, and
 * starting the account's work. The kinds hold on a browser profile only; a
 * Bad proxy is refused everywhere.
 *
 * The rules start as Content was before (Tyler, 9 Dec 2026, "As today"): a
 * YouTube account on a browser profile only goes out through an ISP proxy,
 * and every other network takes any kind. The file keeps its old name so the
 * history of the YouTube rule stays in one place.
 */

type ProxyFacts = { label: string; host: string; port: number; kind: ProxyKind; grade: ProxyGrade | null }

function proxyWords(proxy: ProxyFacts | null): string {
  if (!proxy) return "no proxy, from this machine's own address"
  return `${proxy.label || `${proxy.host}:${proxy.port}`}, a ${PROXY_KIND_LABELS[proxy.kind].toLowerCase()} proxy`
}

function proxyName(proxy: ProxyFacts): string {
  return proxy.label || `${proxy.host}:${proxy.port}`
}

/** The networks whose rule leaves some kind out, with their rule. */
async function narrowRules(db: CustomShellDb): Promise<Map<Network, NetworkRule>> {
  const { rules } = await readProxySettings(db)
  return new Map(Object.entries(rules).filter(([, rule]) => rule.kinds.length < 4) as Array<[Network, NetworkRule]>)
}

/** The profile's name and the proxy it goes out through, or null when it is not this person's. */
async function profileAndProxy(userId: string, profileId: string, db: CustomShellDb) {
  const [row] = await db
    .select({ name: promoProfiles.name, label: promoProxies.label, host: promoProxies.host, port: promoProxies.port, kind: promoProxies.kind, grade: promoProxies.grade })
    .from(promoProfiles)
    .leftJoin(promoProxies, eq(promoProxies.id, promoProfiles.proxyId))
    .where(and(eq(promoProfiles.id, profileId), eq(promoProfiles.userId, userId)))
    .limit(1)
  if (!row) return null
  const proxy: ProxyFacts | null =
    row.kind && row.host !== null && row.port !== null ? { label: row.label ?? "", host: row.host, port: row.port, kind: row.kind, grade: row.grade ?? null } : null
  return { name: row.name, proxy }
}

/**
 * Refuses putting an account on a browser profile whose proxy its network's
 * rule does not take: the wrong kind, a grade below the rule's, or Bad.
 */
export async function refuseProfileOffIsp(userId: string, platform: string, profileId: string | null, db: CustomShellDb = defaultDb): Promise<void> {
  if (!profileId || !isNetwork(platform)) return
  const [found, { rules }] = await Promise.all([profileAndProxy(userId, profileId, db), readProxySettings(db)])
  if (!found) return
  const rule = rules[platform]
  if (!found.proxy ? rule.kinds.length < 4 : !rule.kinds.includes(found.proxy.kind)) {
    throw new Error(
      `A ${NETWORK_NAMES[platform]} account on a browser profile only goes out through ${kindList(rule.kinds)}. The profile ${found.name} goes out through ${proxyWords(found.proxy)}. Give it ${kindList(rule.kinds)} under Anti Detect → Profiles, or pick another profile or a phone.`
    )
  }
  if (!found.proxy) return
  const refusal = ruleRefusal(platform, rule, { name: proxyName(found.proxy), kind: found.proxy.kind, grade: found.proxy.grade }, true)
  if (refusal) throw new Error(`${refusal} It is the proxy of the profile ${found.name}. Pick another profile or a phone, or change its proxy under Anti Detect → Profiles.`)
}

/** Refuses putting an account on a Wi-Fi phone whose proxy is Bad, or below its network's lowest grade (part 32). */
export async function refusePhoneProxyGrade(userId: string, platform: string, phoneId: string | null, db: CustomShellDb = defaultDb): Promise<void> {
  if (!phoneId || !isNetwork(platform)) return
  const [row] = await db
    .select({ phone: promoPhones.name, connection: promoPhones.connection, label: promoProxies.label, host: promoProxies.host, port: promoProxies.port, kind: promoProxies.kind, grade: promoProxies.grade })
    .from(promoPhones)
    .innerJoin(promoProxies, eq(promoProxies.id, promoPhones.proxyId))
    .where(and(eq(promoPhones.id, phoneId), eq(promoPhones.userId, userId)))
    .limit(1)
  if (!row || row.connection !== "wifi") return
  const { rules } = await readProxySettings(db)
  const refusal = ruleRefusal(platform, rules[platform], { name: row.label || `${row.host}:${row.port}`, kind: row.kind, grade: row.grade }, false)
  if (refusal) throw new Error(`${refusal} It is the proxy of the phone ${row.phone}. Pick another phone, or give it another proxy.`)
}

/** The first account still in use on these profiles whose network's rule does not take `nextKind`. */
async function accountRefusing(userId: string, profileIds: string[], nextKind: ProxyKind | null, db: CustomShellDb) {
  if (!profileIds.length) return null
  const narrow = await narrowRules(db)
  const networks = [...narrow].filter(([, rule]) => !nextKind || !rule.kinds.includes(nextKind)).map(([network]) => network)
  if (!networks.length) return null
  const [row] = await db
    .select({ handle: promoAccounts.handle, platform: promoAccounts.platform, profile: promoProfiles.name })
    .from(promoAccounts)
    .innerJoin(promoProfiles, eq(promoProfiles.id, promoAccounts.profileId))
    .where(
      and(
        eq(promoAccounts.userId, userId),
        inArray(promoAccounts.profileId, profileIds),
        inArray(promoAccounts.platform, networks),
        isNull(promoAccounts.retiredAt)
      )
    )
    .limit(1)
  if (!row || !isNetwork(row.platform)) return null
  const network = row.platform
  const name = row.handle ? handleWords(network, row.handle) : `a ${NETWORK_NAMES[network]} account not signed in yet`
  const kinds = narrow.get(network)!.kinds
  return { name, profile: row.profile, kinds, words: `A ${NETWORK_NAMES[network]} account on a browser profile only goes out through ${kindList(kinds)}` }
}

/** Refuses giving a profile a proxy, or none, that one of its accounts' networks does not take. */
export async function refuseProfileLeavingIsp(userId: string, profileId: string, nextProxyId: string | null, db: CustomShellDb = defaultDb): Promise<void> {
  let nextKind: ProxyKind | null = null
  if (nextProxyId) {
    const [next] = await db.select({ kind: promoProxies.kind }).from(promoProxies).where(eq(promoProxies.id, nextProxyId)).limit(1)
    nextKind = next?.kind ?? null
  }
  const held = await accountRefusing(userId, [profileId], nextKind, db)
  if (!held) return
  throw new Error(`${held.words}, and the profile ${held.profile} holds ${held.name}. Pick ${kindList(held.kinds)}, or move the account to another profile or a phone first.`)
}

/**
 * Refuses changing these proxies to a kind, or deleting them, while an
 * account whose network's rule does not take that goes out through one of
 * them. `nextKind` is the kind they are changing to; leave it out for a delete.
 */
export async function refuseProxiesLeavingIsp(userId: string, proxyIds: string[], nextKind: ProxyKind | null, db: CustomShellDb = defaultDb): Promise<void> {
  if (!proxyIds.length) return
  const profiles = await db
    .select({ id: promoProfiles.id })
    .from(promoProfiles)
    .innerJoin(promoProxies, eq(promoProxies.id, promoProfiles.proxyId))
    .where(
      and(
        eq(promoProfiles.userId, userId),
        inArray(promoProfiles.proxyId, proxyIds),
        // A proxy already that kind is not changing.
        ...(nextKind ? [ne(promoProxies.kind, nextKind)] : [])
      )
    )
  const held = await accountRefusing(userId, profiles.map((profile) => profile.id), nextKind, db)
  if (!held) return
  throw new Error(
    `${held.words}, and ${held.name} goes out through this proxy in the profile ${held.profile}. ${
      nextKind ? `Keep it ${kindList(held.kinds).replace(/^an? | proxy$/g, "")}` : "Keep the proxy"
    }, or give that profile another proxy first.`
  )
}

/** The plain reason an account's work cannot start on its profile's proxy, or null when it can. */
export async function ispRefusalForAccount(
  account: { userId: string; platform: string; profileId: string | null; phoneId: string | null; handle: string },
  db: CustomShellDb = defaultDb
): Promise<string | null> {
  if (account.phoneId || !account.profileId || !isNetwork(account.platform)) return null
  const network = account.platform
  const [found, narrow] = await Promise.all([profileAndProxy(account.userId, account.profileId, db), narrowRules(db)])
  const rule = narrow.get(network)
  if (!found || !rule || (found.proxy && rule.kinds.includes(found.proxy.kind))) return null
  const name = handleWords(network, account.handle) || `This ${NETWORK_NAMES[network]} account`
  return `A ${NETWORK_NAMES[network]} account on a browser profile only goes out through ${kindList(rule.kinds)}, and ${name}'s profile ${found.name} goes out through ${proxyWords(found.proxy)}. Give the profile another proxy under Anti Detect → Profiles first.`
}
