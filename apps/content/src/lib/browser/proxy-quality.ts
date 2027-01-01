import type { ProxyKind, ProxyTestResult } from "@/lib/social/options"
import { asSentence } from "@/lib/video/as-sentence"

/**
 * A proxy's quality: what each check found, and the one grade they add up to
 * (`workspace/docs/browser/proxy-quality.md`).
 *
 * The checks store only what they read. The verdict of each, and so the grade,
 * is worked out here from those readings, the proxy's own facts and the limits
 * in the ⋮ of Anti Detect, under Proxies, so a changed limit regrades every proxy without
 * running a check again. The server stores the grade it worked out, for the
 * rules that refuse a Bad proxy; the screens draw the lines from this file.
 *
 * Tyler, 9 Dec 2026, "Middle": Bad is dead, blacklisted, blocked by Google or
 * a network, the wrong kind, or leaking. Slow, or location databases that
 * disagree, is only Watch.
 */

export const PROXY_GRADES = ["good", "watch", "bad"] as const
export type ProxyGrade = (typeof PROXY_GRADES)[number]

export const GRADE_WORDS: Record<ProxyGrade, string> = { good: "Good", watch: "Watch", bad: "Bad" }

/** Worst first, for sorting and for "worse than". */
export const GRADE_RANK: Record<ProxyGrade, number> = { bad: 0, watch: 1, good: 2 }

/** The networks the site reach test loads, in the order their lines read. */
export const REACH_SITES = ["reddit", "instagram", "youtube", "x", "linkedin"] as const
export type ReachSite = (typeof REACH_SITES)[number]

type Stamp = { at: string }
type Failed = { error: string }

export type SiteAnswer = { blocked: boolean; how?: string } | Failed

/**
 * What the checks last read, each with when. A check never run is absent.
 * Stored on the proxy as `promo_proxies.quality`.
 */
export type ProxyQuality = {
  /** Time to open a connection to the proxy itself, the "ping". */
  speed?: Stamp & { connectMs: number }
  upload?: Stamp & ({ mbps: number } | Failed)
  /** ip-api.com's answer about the exit address, asked from the server. */
  network?: Stamp &
    (
      | {
          address: string
          asn: string
          org: string
          hostname: string
          hosting: boolean
          mobile: boolean
          proxy: boolean
          country: string
          city: string
        }
      | Failed
    )
  /** IPQualityScore's answer about the exit address. */
  ipqs?: Stamp &
    (
      | {
          address: string
          fraudScore: number
          proxy: boolean
          vpn: boolean
          tor: boolean
          recentAbuse: boolean
          bot: boolean
          connectionType: string
          country: string
          city: string
        }
      | { skipped: "no key" | "used up" }
      | Failed
    )
  /** The public spam lists the exit address is on, by name. */
  lists?: Stamp & { address: string; listed: string[]; checked: number }
  /** Headers the proxy added that say it is a proxy. A socks5 proxy adds none. */
  headers?: Stamp & ({ added: string[] } | { skipped: "socks5" } | Failed)
  google?: Stamp & SiteAnswer
  sites?: Stamp & { answers: Partial<Record<ReachSite, SiteAnswer>> }
  /** For a rotating proxy: how many different addresses 20 requests came back from. */
  pool?: Stamp & { requests: number; addresses: number }
  /** The system the connection itself looks like, read through the proxy. */
  connection?: Stamp & ({ os: string } | Failed)
  /** When every check last ran together. Grading as Good needs one. */
  fullAt?: string
}

/** The numbers the grade is held to, in the ⋮ of Anti Detect, under Proxies. */
export type QualityLimits = {
  /** Under this many milliseconds to connect is Fast (Tyler's paste: "< 100ms"). */
  fastMs: number
  /** From this many it is Slow ("300ms+"). */
  slowMs: number
  /** An IPQualityScore fraud score from this is Watch. */
  fraudWatch: number
  /** From this it counts as blacklisted, which is Bad. */
  fraudBad: number
}

export const DEFAULT_LIMITS: QualityLimits = { fastMs: 100, slowMs: 300, fraudWatch: 75, fraudBad: 85 }

/** Everything the grade looks at besides the checks' own readings. */
export type GradeFacts = {
  kind: ProxyKind
  test: ProxyTestResult | null
  quality: ProxyQuality | null
  /** Two letters, or "" when nobody typed the country paid for. */
  boughtCountry: string
  fixedAddress: boolean
  /** Minutes the seller says a sticky session holds, or null. */
  stickyMinutes: number | null
  addresses: { changesToday: number; heldMinutes: number | null }
  /** Other proxies on the same or a neighbouring address, by name. */
  sharedWith: string[]
  /** "differs" lines from the site checks of profiles on this proxy, in the last two days. */
  leaks: string[]
  captchasThisWeek: number
}

export type QualityLineId =
  | "test"
  | "speed"
  | "upload"
  | "network"
  | "blacklist"
  | "lists"
  | "headers"
  | "google"
  | "sites"
  | "leaks"
  | "country"
  | "location"
  | "fixed"
  | "sticky"
  | "pool"
  | "shared"
  | "connection"
  | "captchas"

export type QualityVerdict = "good" | "watch" | "bad" | "noted"

export type QualityLine = {
  id: QualityLineId
  label: string
  verdict: QualityVerdict
  text: string
  /** When the reading was taken, ISO, or null for a fact that is not a reading. */
  at: string | null
}

const SITE_NAMES: Record<ReachSite, string> = {
  reddit: "Reddit",
  instagram: "Instagram",
  youtube: "YouTube",
  x: "X",
  linkedin: "LinkedIn",
}

function failed<T extends object>(reading: T | Failed): reading is Failed {
  return "error" in reading
}

/** "Fast", "OK" or "Slow" for a connection time. */
export function speedWord(connectMs: number, limits: QualityLimits): "Fast" | "OK" | "Slow" {
  if (connectMs < limits.fastMs) return "Fast"
  if (connectMs >= limits.slowMs) return "Slow"
  return "OK"
}

/** What kind of network an address is on, as ip-api says it, in a few words. */
export function networkKindWords(network: { hosting: boolean; mobile: boolean }): string {
  if (network.mobile) return "a mobile network"
  if (network.hosting) return "a data centre"
  return "a home or business internet company"
}

/**
 * The kind a network check points to. A data centre's address is a datacenter
 * proxy and a mobile carrier's is mobile. Anything else reads as residential:
 * an ISP proxy sits on a home internet company's addresses too, so the two
 * cannot be told apart from outside and ISP has to be picked by a person.
 */
export function kindFromNetwork(network: { hosting: boolean; mobile: boolean }): ProxyKind {
  if (network.mobile) return "mobile"
  if (network.hosting) return "datacenter"
  return "residential"
}

/** The words for a kind the network does not back up, or null when it fits. */
export function kindMismatch(kind: ProxyKind, network: { hosting: boolean; mobile: boolean; org: string }): string | null {
  const sold = kind === "isp" ? "ISP" : kind
  if (kind !== "datacenter" && network.hosting && !network.mobile) {
    return `Sold as ${sold}, but this address belongs to ${network.org || "a hosting company"}, a data centre.`
  }
  if (kind === "mobile" && !network.mobile) {
    return `Sold as mobile, but this address is on ${networkKindWords(network)}, not a mobile network.`
  }
  return null
}

/** Every check's line, in the order the Quality card lists them. */
export function qualityLines(facts: GradeFacts, limits: QualityLimits): QualityLine[] {
  const lines: QualityLine[] = []
  const q = facts.quality ?? {}
  const test = facts.test

  if (!test) {
    lines.push({ id: "test", label: "Answers", verdict: "noted", text: "Not checked yet.", at: null })
  } else if (!test.ok) {
    lines.push({ id: "test", label: "Answers", verdict: "bad", text: `Failed its last test. ${sentence(test.error ?? "It did not answer.")}`, at: null })
  } else {
    lines.push({
      id: "test",
      label: "Answers",
      verdict: "good",
      text: test.echo === "backup"
        ? `Works, from ${test.ip ?? "an address"}. ipinfo.io did not answer, so the backup echo read it.`
        : `Works, from ${test.ip ?? "an address"}${test.country ? ` in ${test.country}` : ""}.`,
      at: null,
    })
  }

  if (q.speed) {
    const word = speedWord(q.speed.connectMs, limits)
    lines.push({
      id: "speed",
      label: "Speed",
      verdict: word === "Slow" ? "watch" : "good",
      text: `${word}, ${q.speed.connectMs}ms to connect.${word === "Slow" ? ` Slow from ${limits.slowMs}ms: usually a mobile or overloaded proxy.` : ""}`,
      at: q.speed.at,
    })
  }

  if (q.upload) {
    lines.push({
      id: "upload",
      label: "Upload",
      verdict: "noted",
      text: failed(q.upload) ? `The upload test failed. ${sentence(q.upload.error)}` : `${q.upload.mbps} Mbps up.`,
      at: q.upload.at,
    })
  }

  if (q.network) {
    if (failed(q.network)) {
      lines.push({ id: "network", label: "Network", verdict: "noted", text: `The network could not be looked up. ${sentence(q.network.error)}`, at: q.network.at })
    } else {
      const mismatch = kindMismatch(facts.kind, q.network)
      const who = [q.network.org, q.network.asn].filter(Boolean).join(", ")
      const named = `${who || "An unnamed network"}, ${networkKindWords(q.network)}${q.network.hostname ? `. Its name is ${q.network.hostname}` : ""}.`
      lines.push({
        id: "network",
        label: "Network",
        verdict: mismatch ? "bad" : "good",
        text: mismatch ? `${mismatch} ${named}` : named,
        at: q.network.at,
      })
    }
  }

  if (q.ipqs) {
    if ("skipped" in q.ipqs) {
      lines.push({
        id: "blacklist",
        label: "Blacklist",
        verdict: "noted",
        text: q.ipqs.skipped === "no key"
          ? "No IPQualityScore key, so only the spam lists were checked. Add one in the ⋮ of Anti Detect, under Proxies."
          : "This month's IPQualityScore lookups are used up, so only the spam lists were checked.",
        at: q.ipqs.at,
      })
    } else if (failed(q.ipqs)) {
      lines.push({ id: "blacklist", label: "Blacklist", verdict: "noted", text: `IPQualityScore did not answer. ${sentence(q.ipqs.error)}`, at: q.ipqs.at })
    } else {
      const flags = [
        q.ipqs.recentAbuse ? "recent abuse" : "",
        q.ipqs.tor ? "Tor" : "",
        q.ipqs.vpn ? "VPN" : "",
        q.ipqs.proxy ? "proxy" : "",
        q.ipqs.bot ? "bots" : "",
      ].filter(Boolean)
      const bad = q.ipqs.fraudScore >= limits.fraudBad || q.ipqs.recentAbuse
      const watch = !bad && q.ipqs.fraudScore >= limits.fraudWatch
      lines.push({
        id: "blacklist",
        label: "Blacklist",
        verdict: bad ? "bad" : watch ? "watch" : "good",
        text: `IPQualityScore gives it ${q.ipqs.fraudScore} out of 100 for risk${flags.length ? `, flagged for ${joinWords(flags)}` : ""}.${bad ? ` From ${limits.fraudBad}, or any recent abuse, it counts as blacklisted.` : watch ? ` From ${limits.fraudWatch} is worth watching.` : ""}`,
        at: q.ipqs.at,
      })
    }
  }

  if (q.lists && !q.lists.listed.length && !q.lists.checked) {
    lines.push({
      id: "lists",
      label: "Spam lists",
      verdict: "noted",
      text: "None of the spam lists would answer this server, so they say nothing either way.",
      at: q.lists.at,
    })
  } else if (q.lists) {
    lines.push({
      id: "lists",
      label: "Spam lists",
      verdict: q.lists.listed.length ? "bad" : "good",
      text: q.lists.listed.length
        ? `Listed on ${joinWords(q.lists.listed)}.`
        : `On none of the ${q.lists.checked} public spam lists checked.`,
      at: q.lists.at,
    })
  }

  if (q.headers) {
    lines.push(
      "skipped" in q.headers
        ? { id: "headers", label: "Proxy headers", verdict: "good", text: "A socks5 proxy can't add headers.", at: q.headers.at }
        : failed(q.headers)
          ? { id: "headers", label: "Proxy headers", verdict: "noted", text: `The headers check failed. ${sentence(q.headers.error)}`, at: q.headers.at }
          : {
              id: "headers",
              label: "Proxy headers",
              verdict: q.headers.added.length ? "bad" : "good",
              text: q.headers.added.length
                ? `This proxy tells every site it is a proxy: it adds ${joinWords(q.headers.added)}.`
                : "It adds no header that says it is a proxy.",
              at: q.headers.at,
            }
    )
  }

  if (q.google) {
    lines.push(
      failed(q.google)
        ? { id: "google", label: "Google", verdict: "noted", text: `The Google test failed. ${sentence(q.google.error)}`, at: q.google.at }
        : {
            id: "google",
            label: "Google",
            verdict: q.google.blocked ? "bad" : "good",
            text: q.google.blocked ? `Google does not trust this address: ${q.google.how ?? "it was blocked"}.` : "Google answers a search normally.",
            at: q.google.at,
          }
    )
  }

  if (q.sites) {
    const blocked = REACH_SITES.flatMap((site) => {
      const answer = q.sites?.answers[site]
      return answer && !failed(answer) && answer.blocked ? [`${SITE_NAMES[site]} ${answer.how ?? "blocks it"}`] : []
    })
    const unreached = REACH_SITES.filter((site) => {
      const answer = q.sites?.answers[site]
      return answer && failed(answer)
    }).map((site) => SITE_NAMES[site])
    lines.push({
      id: "sites",
      label: "Sites",
      verdict: blocked.length ? "bad" : "good",
      text: blocked.length
        ? `${sentence(joinWords(blocked))}${unreached.length ? ` ${joinWords(unreached)} did not answer.` : ""}`
        : `${unreached.length === REACH_SITES.length ? "None of the sites answered." : `Reddit, Instagram, YouTube, X and LinkedIn load normally${unreached.length ? `, apart from ${joinWords(unreached)}, which did not answer` : ""}.`}`,
      at: q.sites.at,
    })
  }

  if (facts.leaks.length) {
    lines.push({ id: "leaks", label: "Leaks", verdict: "bad", text: facts.leaks.map(sentence).join(" "), at: null })
  }

  const exitCountry = test?.ok ? (test.country ?? "") : ""
  if (facts.boughtCountry && exitCountry) {
    lines.push(
      exitCountry === facts.boughtCountry
        ? { id: "country", label: "Country paid for", verdict: "good", text: `Comes out in ${exitCountry}, the country paid for.`, at: null }
        : { id: "country", label: "Country paid for", verdict: "bad", text: `Sold as ${facts.boughtCountry}, comes out in ${exitCountry}.`, at: null }
    )
  }

  const location = locationSplit(exitCountry, q)
  if (location) lines.push({ id: "location", label: "Location", verdict: "watch", text: location, at: null })

  if (facts.fixedAddress && facts.addresses.changesToday > 0) {
    lines.push({
      id: "fixed",
      label: "Fixed address",
      verdict: "watch",
      text: `Sold as keeping its address, but it changed ${facts.addresses.changesToday === 1 ? "once" : `${facts.addresses.changesToday} times`} today.`,
      at: null,
    })
  }

  if (facts.stickyMinutes && facts.addresses.heldMinutes !== null) {
    const short = facts.addresses.heldMinutes < facts.stickyMinutes
    lines.push({
      id: "sticky",
      label: "Sticky session",
      verdict: short ? "watch" : "good",
      text: `Sold as ${facts.stickyMinutes} minutes, held ${facts.addresses.heldMinutes}.`,
      at: null,
    })
  }

  if (q.pool) {
    lines.push({ id: "pool", label: "Rotating pool", verdict: "noted", text: `${q.pool.requests} requests, ${q.pool.addresses} ${q.pool.addresses === 1 ? "address" : "addresses"}.`, at: q.pool.at })
  }

  if (facts.sharedWith.length) {
    lines.push({
      id: "shared",
      label: "Shared address",
      verdict: facts.fixedAddress ? "watch" : "noted",
      text: `${joinWords(facts.sharedWith)} ${facts.sharedWith.length === 1 ? "comes" : "come"} out on the same or a neighbouring address, which links the accounts on them.`,
      at: null,
    })
  }

  if (q.connection) {
    lines.push({
      id: "connection",
      label: "Connection",
      verdict: "noted",
      text: failed(q.connection) ? `The connection could not be read. ${sentence(q.connection.error)}` : `The connection itself looks like ${q.connection.os}.`,
      at: q.connection.at,
    })
  }

  if (facts.captchasThisWeek) {
    lines.push({
      id: "captchas",
      label: "Captchas",
      verdict: "noted",
      text: `${facts.captchasThisWeek} ${facts.captchasThisWeek === 1 ? "captcha" : "captchas"} this week.`,
      at: null,
    })
  }

  return lines
}

/**
 * The grade and its reasons. Null until a proxy has been tested, and "good"
 * only once every check has run together: a proxy whose only reading is "it
 * answers" is not known to be good.
 */
export function gradeProxy(facts: GradeFacts, limits: QualityLimits): { grade: ProxyGrade | null; reasons: string[]; lines: QualityLine[] } {
  const lines = qualityLines(facts, limits)
  const bad = lines.filter((line) => line.verdict === "bad")
  const watch = lines.filter((line) => line.verdict === "watch")
  if (bad.length) return { grade: "bad", reasons: bad.map((line) => line.text), lines }
  if (!facts.test) return { grade: null, reasons: [], lines }
  if (watch.length) return { grade: "watch", reasons: watch.map((line) => line.text), lines }
  return { grade: facts.quality?.fullAt ? "good" : null, reasons: [], lines }
}

/**
 * When ipinfo, ip-api and IPQualityScore place the address in different
 * countries: sites use different databases, so some see the wrong country.
 * Cities alone often disagree a little and are left out.
 */
export function locationSplit(ipinfoCountry: string, q: ProxyQuality): string | null {
  const said: Array<[string, string]> = []
  if (ipinfoCountry) said.push(["ipinfo", ipinfoCountry])
  if (q.network && !failed(q.network) && q.network.country) said.push(["ip-api", q.network.country])
  if (q.ipqs && !("skipped" in q.ipqs) && !failed(q.ipqs) && q.ipqs.country) said.push(["IPQualityScore", q.ipqs.country])
  if (new Set(said.map(([, country]) => country)).size < 2) return null
  return `The location databases disagree: ${said.map(([who, country]) => `${who} says ${country}`).join(", ")}.`
}

/** A failed Full check, said as two sentences: whose, then the reason as its own (Polish/13 Part 7). */
export function fullCheckFailedWords(name: string, reason: string | null | undefined): string {
  return `${name}'s Full check failed. ${asSentence(reason || "it did not answer")}`
}

/** The line a Full check of several proxies leaves: how many were checked, and how many came out Bad or Watch (Part 8). */
export function fullCheckSummary(grades: readonly (ProxyGrade | null)[]): string {
  const bad = grades.filter((grade) => grade === "bad").length
  const watch = grades.filter((grade) => grade === "watch").length
  const counts = [bad ? `${bad} Bad` : "", watch ? `${watch} Watch` : ""].filter(Boolean)
  if (counts.length) return `${grades.length} checked: ${counts.join(", ")}`
  return grades.every((grade) => grade === "good") ? `${grades.length} checked: all Good` : `${grades.length} checked`
}

/** A seller note only says something when a check came back Bad or Watch (Part 31). */
export function hasSellerNote(lines: readonly QualityLine[]): boolean {
  return lines.some((line) => line.verdict === "bad" || line.verdict === "watch")
}

/** The seller note: every failed check with when it ran, ready to paste. */
export function sellerNote(name: string, endpoint: string, lines: QualityLine[], now: Date = new Date()): string {
  const failing = lines.filter((line) => line.verdict === "bad" || line.verdict === "watch")
  const when = (at: string | null) => (at ? ` (checked ${new Date(at).toUTCString().replace(/:\d\d GMT$/, " UTC")})` : "")
  return [
    `Hello, the proxy ${endpoint} (${name}) is not working as sold. What our checks found:`,
    ...(failing.length ? failing.map((line) => `- ${line.label}: ${line.text}${when(line.at)}`) : ["- Nothing failed at the last check."]),
    `Please replace it or refund it. Written ${now.toUTCString().replace(/:\d\d GMT$/, " UTC")}.`,
  ].join("\n")
}

export function joinWords(words: readonly string[]): string {
  if (words.length <= 1) return words[0] ?? ""
  return `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`
}

function sentence(text: string): string {
  const trimmed = text.trim()
  if (!trimmed) return ""
  const capital = trimmed.charAt(0).toUpperCase() + trimmed.slice(1)
  return /[.!?]$/.test(capital) ? capital : `${capital}.`
}

/**
 * A SIM phone's outside address, checked like a proxy's (part 45): which
 * network it is on and whether it is on a blacklist. Asked again only when the
 * address changes, since a carrier hands out new ones often.
 */
export type PhoneAddressQuality = {
  address: string
  network?: ProxyQuality["network"]
  ipqs?: ProxyQuality["ipqs"]
  lists?: ProxyQuality["lists"]
}

/** A SIM phone's address checks as lines, the same words a proxy's use. */
export function phoneAddressLines(quality: PhoneAddressQuality, limits: QualityLimits): QualityLine[] {
  return qualityLines(
    {
      kind: "mobile",
      test: { ok: true, ip: quality.address },
      quality: { network: quality.network, ipqs: quality.ipqs, lists: quality.lists },
      boughtCountry: "",
      fixedAddress: false,
      stickyMinutes: null,
      addresses: { changesToday: 0, heldMinutes: null },
      sharedWith: [],
      leaks: [],
      captchasThisWeek: 0,
    },
    limits
  ).filter((line) => line.id !== "test")
}

/** A check's name in words, for a ban's failing checks and Overview's lines. */
const CHECK_NAMES: Record<QualityLineId, string> = {
  test: "Last test",
  speed: "Speed",
  upload: "Upload",
  network: "Network",
  blacklist: "Blacklist",
  lists: "Spam lists",
  headers: "Proxy headers",
  google: "Google test",
  sites: "Site reach",
  leaks: "Leaks",
  country: "Country paid for",
  location: "Location databases",
  fixed: "Keeps its address",
  sticky: "Sticky session",
  pool: "Address pool",
  shared: "Shared address",
  connection: "Connection",
  captchas: "Captchas",
}

export function checkName(id: string): string {
  return CHECK_NAMES[id as QualityLineId] ?? id
}
