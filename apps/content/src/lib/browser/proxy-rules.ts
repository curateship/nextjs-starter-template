import { NETWORK_NAMES, NETWORKS, type Network } from "@/lib/social/networks"
import { PROXY_KINDS, type ProxyKind } from "@/lib/social/options"

import { GRADE_WORDS, type ProxyGrade } from "./proxy-quality"

/**
 * Which proxies each network's accounts may go out through, set in the ⋮ of Anti Detect,
 * under Proxies (`workspace/docs/browser/proxy-quality.md`, part 39).
 *
 * Two parts to a rule. The kinds hold for a browser profile only: a phone uses
 * any connection, as Tyler said of YouTube on 29 Nov 2026 ("phone is a
 * different beast"). The lowest grade holds everywhere, profiles and Wi-Fi
 * phones alike, and Bad is never allowed.
 *
 * The rules start as Content was before they existed (Tyler, 9 Dec 2026, "As
 * today"): YouTube on a browser profile takes ISP only, every other network
 * any kind.
 */

/** "watch" takes Good and Watch; "good" takes Good only, and not a proxy still unchecked. */
export type LowestGrade = "good" | "watch"

export type NetworkRule = { kinds: ProxyKind[]; lowest: LowestGrade }

export type NetworkRules = Partial<Record<Network, NetworkRule>>

export const DEFAULT_NETWORK_RULES: Record<Network, NetworkRule> = Object.fromEntries(
  NETWORKS.map((network) => [network, { kinds: network === "youtube" ? ["isp"] : [...PROXY_KINDS], lowest: "watch" }])
) as Record<Network, NetworkRule>

/** A network's rule, from what is saved, else the starting one. */
export function ruleFor(rules: NetworkRules | null | undefined, network: Network): NetworkRule {
  const saved = rules?.[network]
  if (!saved) return DEFAULT_NETWORK_RULES[network]
  const kinds = saved.kinds.filter((kind) => PROXY_KINDS.includes(kind))
  return { kinds: kinds.length ? kinds : DEFAULT_NETWORK_RULES[network].kinds, lowest: saved.lowest === "good" ? "good" : "watch" }
}

/** Every network's rule, saved or starting. */
export function allRules(rules: NetworkRules | null | undefined): Record<Network, NetworkRule> {
  return Object.fromEntries(NETWORKS.map((network) => [network, ruleFor(rules, network)])) as Record<Network, NetworkRule>
}

type ProxyFacts = { name: string; kind: ProxyKind; grade: ProxyGrade | null }

/**
 * Why a network's account may not go out through this proxy, or null when it
 * may. `onProfile` is false for a Wi-Fi phone, which only the grade holds.
 */
export function ruleRefusal(network: Network, rule: NetworkRule, proxy: ProxyFacts, onProfile: boolean): string | null {
  const name = NETWORK_NAMES[network]
  if (proxy.grade === "bad") {
    return `The proxy ${proxy.name} is graded Bad, and no account goes out through a Bad proxy.`
  }
  if (onProfile && !rule.kinds.includes(proxy.kind)) {
    return `A ${name} account on a browser profile only goes out through ${kindList(rule.kinds)}. The proxy ${proxy.name} is ${kindWords(proxy.kind)}.`
  }
  if (rule.lowest === "good" && proxy.grade !== "good") {
    return `A ${name} account only goes out through a proxy graded Good. The proxy ${proxy.name} is ${proxy.grade ? `graded ${GRADE_WORDS[proxy.grade]}` : "not fully checked yet"}.`
  }
  return null
}

const KIND_WORDS: Record<ProxyKind, string> = {
  residential: "residential",
  mobile: "mobile",
  datacenter: "datacenter",
  isp: "ISP",
}

function kindWords(kind: ProxyKind): string {
  return `${kind === "isp" ? "an" : "a"} ${KIND_WORDS[kind]} proxy`
}

/** "an ISP proxy", "a residential or ISP proxy". */
export function kindList(kinds: readonly ProxyKind[]): string {
  const words = kinds.map((kind) => KIND_WORDS[kind])
  const joined = words.length <= 1 ? (words[0] ?? "") : `${words.slice(0, -1).join(", ")} or ${words[words.length - 1]}`
  return `${kinds[0] === "isp" ? "an" : "a"} ${joined} proxy`
}
