import type { ProxyView } from "@/lib/api/browser/proxies"
import { PROXY_KIND_LABELS } from "@/lib/browser/wording"

/**
 * What Overview says about the proxies' quality (`workspace/docs/browser/
 * proxy-quality.md`), worked out from the Proxies list the page already reads.
 */

type Proxy = Pick<
  ProxyView,
  "id" | "label" | "host" | "kind" | "country" | "seller" | "grade" | "gradeReasons" | "badSince" | "releasedAt" | "usedBy" | "accounts" | "bannedOn" | "monthlyCost" | "quality" | "lastTestResult"
>

/** "2 Bad, 3 Watch", or null when every proxy is Good or not checked. */
export function gradeCountWords(proxies: Proxy[]): string | null {
  const bad = proxies.filter((proxy) => proxy.grade === "bad").length
  const watch = proxies.filter((proxy) => proxy.grade === "watch").length
  const parts = [bad ? `${bad} Bad` : "", watch ? `${watch} Watch` : ""].filter(Boolean)
  return parts.length ? parts.join(", ") : null
}

/**
 * Overview's line on the proxies' grades, a sentence that says they are proxies: "2 proxies graded Bad.",
 * "2 proxies graded Bad, 1 graded Watch.", or null when every proxy is Good or not checked. It read
 * "Graded 2 Bad." (Polish/15 Part 21).
 */
export function gradedProxiesLine(proxies: Proxy[]): string | null {
  const bad = proxies.filter((proxy) => proxy.grade === "bad").length
  const watch = proxies.filter((proxy) => proxy.grade === "watch").length
  const counted = (count: number, grade: string, first: boolean) =>
    `${count}${first ? ` ${count === 1 ? "proxy" : "proxies"}` : ""} graded ${grade}`
  const parts = [bad ? counted(bad, "Bad", true) : "", watch ? counted(watch, "Watch", !bad) : ""].filter(Boolean)
  return parts.length ? `${parts.join(", ")}.` : null
}

/**
 * Good proxies nobody uses, by country and kind: "2 spare US ISP" (part 57).
 * `onPhones` are the proxies Wi-Fi phones use, which are not spare either.
 */
export function spareWords(proxies: Proxy[], onPhones: ReadonlySet<string>): string[] {
  const groups = new Map<string, number>()
  for (const proxy of proxies) {
    if (proxy.grade !== "good" || proxy.usedBy.length || onPhones.has(proxy.id)) continue
    const country = (proxy.lastTestResult?.ok ? proxy.lastTestResult.country : "") || proxy.country
    const key = [country, PROXY_KIND_LABELS[proxy.kind]].filter(Boolean).join(" ")
    groups.set(key, (groups.get(key) ?? 0) + 1)
  }
  return [...groups].sort((a, b) => b[1] - a[1]).map(([key, count]) => `${count} spare ${key}`)
}

/**
 * "14 of 20 proxies are on Comcast's network", when more than half of at
 * least four proxies with a network reading sit on one (part 44). One
 * network's trouble then reaches most of the accounts at once.
 */
export function oneNetworkWords(proxies: Proxy[]): string | null {
  const networks = proxies.flatMap((proxy) => {
    const network = proxy.quality?.network
    return network && !("error" in network) && network.org ? [network.org] : []
  })
  if (networks.length < 4) return null
  const counts = new Map<string, number>()
  for (const org of networks) counts.set(org, (counts.get(org) ?? 0) + 1)
  const [top, count] = [...counts].sort((a, b) => b[1] - a[1])[0]
  return count * 2 > networks.length ? `${count} of ${networks.length} proxies are on ${top}'s network.` : null
}

export type SellerLine = { seller: string; bought: number; bad: number; bans: number; monthly: number | null }

/** Each seller's proxies: how many were bought, how many are Bad, the bans through them and the month's cost (part 53). */
export function sellerLines(proxies: Proxy[]): SellerLine[] {
  const bySeller = new Map<string, SellerLine>()
  for (const proxy of proxies) {
    if (!proxy.seller) continue
    const line = bySeller.get(proxy.seller) ?? { seller: proxy.seller, bought: 0, bad: 0, bans: 0, monthly: null }
    line.bought += 1
    if (proxy.grade === "bad") line.bad += 1
    line.bans += Object.values(proxy.bannedOn).reduce((sum, count) => sum + count, 0)
    if (proxy.monthlyCost !== null) line.monthly = (line.monthly ?? 0) + proxy.monthlyCost
    bySeller.set(proxy.seller, line)
  }
  // The worst share of Bad first, then the most bans.
  return [...bySeller.values()].sort((a, b) => b.bad / b.bought - a.bad / a.bought || b.bans - a.bans)
}

/** "3 Bad out of 10 bought, 2 bans, $40 a month". */
export function sellerLineWords(line: SellerLine): string {
  return [
    `${line.bad} Bad out of ${line.bought} bought`,
    `${line.bans} ${line.bans === 1 ? "ban" : "bans"}`,
    line.monthly === null ? "" : `$${line.monthly.toFixed(2)} a month`,
  ]
    .filter(Boolean)
    .join(", ")
}

/** A Bad proxy whose accounts' jobs wait until Release (part 33). */
export function holdsJobs(proxy: Pick<Proxy, "grade" | "badSince" | "releasedAt">): boolean {
  if (proxy.grade !== "bad") return false
  return !proxy.releasedAt || (proxy.badSince !== null && new Date(proxy.releasedAt) < new Date(proxy.badSince))
}

/** Bad proxies still carrying accounts, for Waiting on you (part 34). */
export function badCarrying(proxies: Proxy[]): Proxy[] {
  return proxies.filter((proxy) => proxy.grade === "bad" && proxy.accounts.length)
}

/** Proxies carrying accounts of more than one project, with those projects' ids (part 38). */
export function sharedByProjects(proxies: Proxy[]): Array<{ proxy: Proxy; projectIds: string[] }> {
  return proxies.flatMap((proxy) => {
    const projectIds = [...new Set(proxy.accounts.flatMap((account) => (account.projectId ? [account.projectId] : [])))]
    return projectIds.length > 1 ? [{ proxy, projectIds }] : []
  })
}

type BanFacts = { counts: boolean; proxyAtBan: { kind: string | null; failedChecks: string[] } | null }

/**
 * Bans out of accounts for each proxy kind: "Residential: 3 bans out of 10
 * accounts" (part 59). The bans are counted ones whose proxy kind was kept;
 * the accounts are the ones going out through each kind now.
 */
export function bansByKindWords(bans: BanFacts[], proxies: Proxy[]): string[] {
  const banned = new Map<string, number>()
  for (const ban of bans) {
    const kind = ban.counts ? ban.proxyAtBan?.kind : null
    if (kind) banned.set(kind, (banned.get(kind) ?? 0) + 1)
  }
  const accounts = new Map<string, number>()
  for (const proxy of proxies) accounts.set(proxy.kind, (accounts.get(proxy.kind) ?? 0) + proxy.accounts.length)
  return [...banned]
    .sort((a, b) => b[1] - a[1])
    .map(([kind, count]) => {
      const label = PROXY_KIND_LABELS[kind as ProxyView["kind"]] ?? kind
      const total = accounts.get(kind) ?? 0
      return `${label}: ${count} ${count === 1 ? "ban" : "bans"} out of ${total} ${total === 1 ? "account" : "accounts"} now.`
    })
}

/**
 * Which failing check came before the most bans: "7 of 9 bans were on
 * proxies whose Google test line was failing" (part 61), from the checks a ban kept.
 * Null until a counted ban has its proxy's checks.
 */
export function checksBeforeBansWords(bans: BanFacts[], checkName: (id: string) => string): string | null {
  const kept = bans.filter((ban) => ban.counts && ban.proxyAtBan)
  if (!kept.length) return null
  const counts = new Map<string, number>()
  for (const ban of kept) for (const id of new Set(ban.proxyAtBan!.failedChecks)) counts.set(id, (counts.get(id) ?? 0) + 1)
  const top = [...counts].sort((a, b) => b[1] - a[1])[0]
  if (!top) return `None of the ${kept.length} bans with their proxy's checks kept had a check failing.`
  return `${top[1]} of ${kept.length} bans were on proxies whose ${checkName(top[0])} line was failing.`
}
