import { and, eq, lt, sql } from "drizzle-orm"

import { allRules, type NetworkRule } from "@/lib/browser/proxy-rules"
import { DEFAULT_LIMITS, type QualityLimits } from "@/lib/browser/proxy-quality"
import { settingHref } from "@/lib/content-app/app-settings"
import { isNetwork, type Network } from "@/lib/social/networks"
import { NOTICE_HEADINGS } from "@/lib/social/notice-words"
import { PROXY_KINDS } from "@/lib/social/options"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { customShellUsers } from "@/server/schema"
import { ringBell } from "@/server/social/notices"

import { promoProxies, promoProxySettings } from "./schema"

/**
 * The ⋮ of Anti Detect, under Proxies (`workspace/docs/browser/proxy-quality.md`): the limits
 * the grade is held to, each network's rule, and this month's IPQualityScore
 * lookups. One row, "default", made on its first save.
 */

export type ProxySettings = {
  limits: QualityLimits
  rules: Record<Network, NetworkRule>
  ipqs: { monthlyCap: number; used: number; month: string }
}

const ROW = "default"

/** "2026-12". */
export function monthOf(now: Date): string {
  return now.toISOString().slice(0, 7)
}

export async function readProxySettings(db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<ProxySettings> {
  const [row] = await db.select().from(promoProxySettings).where(eq(promoProxySettings.id, ROW)).limit(1)
  const month = monthOf(now)
  return {
    limits: row ? { fastMs: row.fastMs, slowMs: row.slowMs, fraudWatch: row.fraudWatch, fraudBad: row.fraudBad } : DEFAULT_LIMITS,
    rules: allRules(row?.networkRules),
    // A row last counted in another month has used none of this one's.
    ipqs: { monthlyCap: row?.ipqsMonthlyCap ?? 1000, used: row && row.ipqsMonth === month ? row.ipqsUsed : 0, month },
  }
}

export type ProxySettingsInput = {
  limits: QualityLimits
  rules: Partial<Record<Network, NetworkRule>>
  ipqsMonthlyCap: number
}

function whole(value: number, min: number, max: number, what: string): number {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${what} has to be a whole number from ${min} to ${max}.`)
  }
  return value
}

export async function saveProxySettings(input: ProxySettingsInput, db: CustomShellDb = defaultDb): Promise<ProxySettings> {
  const fastMs = whole(input.limits.fastMs, 10, 5_000, "Fast")
  const slowMs = whole(input.limits.slowMs, 10, 10_000, "Slow")
  if (slowMs <= fastMs) throw new Error("Slow has to be more milliseconds than Fast.")
  const fraudWatch = whole(input.limits.fraudWatch, 1, 100, "The watch score")
  const fraudBad = whole(input.limits.fraudBad, 1, 100, "The blacklisted score")
  if (fraudBad < fraudWatch) throw new Error("The blacklisted score has to be at least the watch score.")
  const ipqsMonthlyCap = whole(input.ipqsMonthlyCap, 1, 10_000_000, "The lookups a month")
  const networkRules = Object.fromEntries(
    Object.entries(input.rules).flatMap(([network, rule]) => {
      if (!isNetwork(network) || !rule) return []
      const kinds = rule.kinds.filter((kind) => PROXY_KINDS.includes(kind))
      if (!kinds.length) throw new Error("A network has to take at least one kind of proxy.")
      return [[network, { kinds, lowest: rule.lowest === "good" ? "good" : "watch" }]]
    })
  )
  const values = { fastMs, slowMs, fraudWatch, fraudBad, ipqsMonthlyCap, networkRules, updatedAt: new Date() }
  await db
    .insert(promoProxySettings)
    .values({ id: ROW, ...values })
    .onConflictDoUpdate({ target: promoProxySettings.id, set: values })
  // The stored grade is what the rules read, so every proxy is graded again
  // against the new limits. No check runs; only the readings are weighed.
  const { regradeProxy } = await import("./proxy-quality")
  const proxies = await db.select({ id: promoProxies.id }).from(promoProxies)
  for (const proxy of proxies) await regradeProxy(proxy.id, { confirm: true }, db)
  return readProxySettings(db)
}

/**
 * Takes one IPQualityScore lookup from this month's allowance, or answers
 * false when it is used up. Counted in one statement, so two checks at once
 * cannot both take the last one. At 90 out of 100 used, the bell rings once
 * for the month.
 */
export async function takeIpqsLookup(db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<boolean> {
  const month = monthOf(now)
  await db.insert(promoProxySettings).values({ id: ROW, ipqsMonth: month }).onConflictDoNothing()
  // A new month starts the count again.
  await db
    .update(promoProxySettings)
    .set({ ipqsMonth: month, ipqsUsed: 0 })
    .where(and(eq(promoProxySettings.id, ROW), sql`${promoProxySettings.ipqsMonth} <> ${month}`))
  const [taken] = await db
    .update(promoProxySettings)
    .set({ ipqsUsed: sql`${promoProxySettings.ipqsUsed} + 1` })
    .where(and(eq(promoProxySettings.id, ROW), lt(promoProxySettings.ipqsUsed, promoProxySettings.ipqsMonthlyCap)))
    .returning({ used: promoProxySettings.ipqsUsed, cap: promoProxySettings.ipqsMonthlyCap, warned: promoProxySettings.ipqsWarnedMonth })
  if (!taken) return false
  if (taken.used * 10 >= taken.cap * 9 && taken.warned !== month) {
    await db.update(promoProxySettings).set({ ipqsWarnedMonth: month }).where(eq(promoProxySettings.id, ROW))
    await ringLookupsWarning(taken.used, taken.cap, month, db, now)
  }
  return true
}

/** The bell for every admin, since the allowance is the install's, not one person's. */
async function ringLookupsWarning(used: number, cap: number, month: string, db: CustomShellDb, now: Date) {
  const admins = await db.select({ id: customShellUsers.id }).from(customShellUsers).where(eq(customShellUsers.role, "admin"))
  for (const admin of admins) {
    await ringBell(
      admin.id,
      {
        kind: "ipqs_lookups",
        targetId: month,
        message: `${NOTICE_HEADINGS.ipqs_lookups} ${used} of ${cap}`,
        detail: `${used} of this month's ${cap} IPQualityScore lookups are used. When they run out, proxies are checked against the free spam lists only until next month.`,
        href: settingHref("proxies"),
      },
      db,
      now
    )
  }
}
