import type { WebInbox } from "@/lib/account-emails/mailbox"
import { NETWORK_NAMES, NETWORKS, type Network } from "@/lib/social/networks"

/**
 * What a message in a mailbox is (workspace/docs/mailbox-inbox.md). Pure, so
 * every rule is tested on sample emails (`mail.test.ts`).
 *
 * The words of an email are only believed when it comes from the network's own
 * address. Even then most of a network's mail carries other people's words:
 * a Medium digest or a Reddit digest can hold a post titled "Why my account was
 * suspended". So each rule needs the network speaking to you, about your own
 * account, in the subject or the first words.
 */

export type MailRow = {
  key: string
  senderName: string
  senderAddress: string
  subject: string
  preview: string
  unread: boolean
  receivedAt: Date | null
}

export const MAIL_FINDING_KINDS = ["code", "confirm", "ban", "warning", "welcome"] as const
export type MailFindingKind = (typeof MAIL_FINDING_KINDS)[number]

/**
 * - `waiting`: a person can still do something with it, or it is a fact to show.
 * - `opening`: its link is on its way to be opened.
 * - `done`: opened, answered or dealt with.
 */
export type MailFindingState = "waiting" | "opening" | "done"

export type MailMeaning = {
  kind: MailFindingKind
  /** The network it is from, or '' for the mailbox's own provider or a sender Content does not know. */
  network: Network | ""
  /** The sentence that said so. */
  words: string
  /** The code, or '' when the row names a code but does not show it. */
  code: string
}

/** The addresses each network really writes from. A name under one of them counts; a look-alike does not. */
export const NETWORK_MAIL_DOMAINS: Partial<Record<Network, readonly string[]>> = {
  reddit: ["reddit.com", "redditmail.com"],
  x: ["x.com", "twitter.com"],
  medium: ["medium.com"],
  linkedin: ["linkedin.com"],
  youtube: ["youtube.com", "accounts.google.com"],
  instagram: ["instagram.com", "mail.instagram.com"],
  tiktok: ["tiktok.com"],
}

/** What each network calls itself in its mail. */
const NAMES: Partial<Record<Network, RegExp>> = {
  reddit: /\breddit\b/i,
  x: /\b(x|twitter)\b/i,
  medium: /\bmedium\b/i,
  linkedin: /\blinkedin\b/i,
  youtube: /\b(youtube|google)\b/i,
  instagram: /\binstagram\b/i,
  tiktok: /\btiktok\b/i,
}

/** Where each provider's own warnings come from. */
const PROVIDER_DOMAINS: Record<WebInbox, readonly string[]> = {
  gmail: ["accounts.google.com", "google.com"],
  outlook: ["accountprotection.microsoft.com", "microsoft.com"],
}

export function onDomain(host: string, domains: readonly string[]): boolean {
  const name = host.trim().toLowerCase().replace(/\.$/, "")
  return domains.some((domain) => name === domain || name.endsWith(`.${domain}`))
}

export function senderDomain(address: string): string {
  return address.trim().toLowerCase().split("@").pop() ?? ""
}

/** The network an address really belongs to, or null. */
export function networkOfSender(address: string): Network | null {
  if (!address.includes("@")) return null
  const domain = senderDomain(address)
  return NETWORKS.find((network) => onDomain(domain, NETWORK_MAIL_DOMAINS[network] ?? [])) ?? null
}

/** The sites a confirm link from this sender may go to: the network's own, or the sender's own when Content does not know it. */
export function linkDomainsFor(network: string, senderAddress: string): string[] {
  const known = NETWORK_MAIL_DOMAINS[network as Network]
  if (known) return [...known]
  // "mail.example.com" writes about "example.com". Only two parts are kept, and never a bare public suffix like "co.uk".
  const parts = senderDomain(senderAddress).split(".")
  if (parts.length < 2) return []
  const shared = parts.length > 2 && parts[parts.length - 1].length === 2 && parts[parts.length - 2].length <= 3
  return [parts.slice(shared ? -3 : -2).join(".")]
}

/**
 * The code an email gives, or ''. Six digits named as a code either side
 * ("Your verification code is 482913", "482913 is your LinkedIn code"),
 * Google's "G-482913", or the eight letters and digits X sends. A price, a
 * date or a count is never taken.
 */
export function codeIn(text: string): string {
  const plain = text.replace(/\s+/g, " ")
  if (/\b(coupon|promo(tion(al)?)?|discount|gift|referral|invite) code\b/i.test(plain)) return ""
  const named =
    /\b(?:code|pin|verification|verify)\b\D{0,40}?(?<!\d)(\d{6})(?!\d)/i.exec(plain) ??
    /(?<!\d)(\d{6})\b[^.!?\d]{0,60}\bcode\b/i.exec(plain) ??
    /\bG-(\d{6})(?!\d)/.exec(plain) ??
    /\bcode\b(?: is:?|:)\s+((?=[a-z0-9]*\d)(?=[a-z0-9]*[a-z])[a-z0-9]{8})\b/.exec(plain)
  return named?.[1] ?? ""
}

/** Whether an email is about a code at all, for one whose row does not show it. */
const ABOUT_A_CODE = /\b(verification|confirmation|security|login|log-in|sign-in|single-use|one-time)\s+(code|pin)\b|\bcode to (sign|log) in\b/i

const LOST = "(?:permanently |temporarily |indefinitely )?(?:suspended|banned|terminated|restricted|disabled|locked)"
const YOURS = "(?:your|this) (?:[\\w@/]+ ){0,3}?(?:account|channel)"
const BANNED = [
  new RegExp(`\\b${YOURS}\\b[^.!?]{0,30}?\\b(?:has been|have been|was|is|is now|has now been)\\s+${LOST}\\b`, "i"),
  new RegExp(`\\b(?:we(?:'ve| have)?|has|have)\\s+${LOST}\\s+${YOURS}\\b`, "i"),
  new RegExp(`\\byou(?:'ve| have) been\\s+${LOST}\\b`, "i"),
]
/** A ban from one subreddit, a ban lifted, and an ad or a post turned down are not the account being lost. */
const NOT_LOST = /\br\/\w+|\bfrom participating\b|\b(un-?suspended|un-?banned|un-?locked|reinstated|restored|lifted|no longer|not been|isn't|is not|may be|could be|will be|might be)\b/i

const WARNED = /\b(new (sign-?in|login|device)|unusual (sign-?in|activity)|suspicious (sign-?in|activity)|verify (that )?(it'?s|it’s|it is) you|critical security alert|someone (has|might have|may have) (your password|accessed))\b/i

const CONFIRM = /\b(confirm|verify|validate|activate) (your|that this is your|this) (\w+ ){0,2}?(e-?mail|email address|address|account)\b/i

/** An email about ending the account: its link would delete it, so it is never taken for a confirm link. */
const ENDS_ACCOUNT = /\b(delet(e|ing)|deactivat(e|ing)|clos(e|ing)|remov(e|ing)|cancel(l?ing)?)\b[^.!?]{0,40}\baccount\b|\baccount\b[^.!?]{0,20}\b(deletion|deactivation|closure|removal|cancell?ation)\b/i

const asksToConfirm = (shown: string) => CONFIRM.test(shown) && !ENDS_ACCOUNT.test(shown)

/** The sentence a rule matched in, short enough to show. */
function sentenceWith(text: string, rule: RegExp): string {
  const sentence = text.split(/(?<=[.!?])\s+/).find((part) => rule.test(part)) ?? text
  return sentence.trim().slice(0, 300)
}

/**
 * What one message means, or null for ordinary mail. `mailbox` is the
 * provider the mailbox is at: only its own warnings are warnings about it.
 */
export function readMeaning(row: Pick<MailRow, "senderName" | "senderAddress" | "subject" | "preview">, mailbox: WebInbox, body = ""): MailMeaning | null {
  const from = senderDomain(row.senderAddress)
  const network = networkOfSender(row.senderAddress)
  const subject = row.subject.trim()
  const first = row.preview.trim().slice(0, 300)
  const shown = [subject, first].filter(Boolean).map((part) => (/[.!?]$/.test(part) ? part : `${part}.`)).join(" ")

  if (onDomain(from, PROVIDER_DOMAINS[mailbox]) && WARNED.test(shown)) {
    return { kind: "warning", network: "", words: sentenceWith(shown, WARNED), code: "" }
  }

  if (network) {
    const name = NAMES[network]
    const named = name ? name.test(`${row.senderName} ${subject} ${first}`) : false
    if (named) {
      const code = codeIn(shown) || (body ? codeIn(body) : "")
      if (code || ABOUT_A_CODE.test(shown)) {
        return { kind: "code", network, words: "", code }
      }
    }
    for (const part of [subject, first]) {
      const rule = NOT_LOST.test(part) ? undefined : BANNED.find((one) => one.test(part))
      if (rule) return { kind: "ban", network, words: sentenceWith(part, rule), code: "" }
    }
    if (named && asksToConfirm(shown)) return { kind: "confirm", network, words: sentenceWith(shown, CONFIRM), code: "" }
    const spoken = network === "x" ? "(?:x|twitter)" : network === "youtube" ? "youtube" : NETWORK_NAMES[network].toLowerCase()
    if (new RegExp(`\\b(?:welcome to|thanks for joining|thank you for joining|thanks for signing up (?:for|to|with))\\s+${spoken}(?:$|[\\s,.!:])`, "i").test(subject)) {
      return { kind: "welcome", network, words: subject.slice(0, 300), code: "" }
    }
    return null
  }

  // A sender Content does not know: its confirm link waits for a person, whatever it says.
  if (from && asksToConfirm(shown)) return { kind: "confirm", network: "", words: sentenceWith(shown, CONFIRM), code: "" }
  return null
}

/** How old a code may be and still be offered, rung for or typed. */
export const MAIL_CODE_FRESH_MS = 15 * 60_000
/** How long a page waits for the browser to answer. After this nothing is opened or typed for it. */
export const PAGE_WAITS_MS = 5 * 60_000
/** How far back a ban email or a warning still counts, and a warning keeps an account At risk. */
export const MAIL_RECENT_MS = 7 * 24 * 3_600_000
/** A confirm link older than this has lapsed, so it is never opened by itself. */
export const CONFIRM_FRESH_MS = 24 * 3_600_000
/** One daily read per mailbox. */
export const MAIL_READ_GAP_MS = 24 * 3_600_000
/** How many messages a read keeps. */
export const MAIL_ROWS_KEPT = 50

const DAY_LABELS = { today: "Today", yesterday: "Yesterday", week: "This week", earlier: "Earlier" } as const
type DayKey = keyof typeof DAY_LABELS

/** The CRM inbox's headings: Today, Yesterday, This week, Earlier. Empty ones are left out and the rows keep their order. */
export function groupByDay<Row extends { receivedAt: Date | null }>(rows: readonly Row[], now: Date = new Date()): Array<{ key: DayKey; label: string; rows: Row[] }> {
  const today = new Date(now)
  today.setHours(0, 0, 0, 0)
  const daysBack = (days: number) => new Date(today.getFullYear(), today.getMonth(), today.getDate() - days)
  const keyOf = (at: Date | null): DayKey => (!at || at < daysBack(6) ? "earlier" : at >= today ? "today" : at >= daysBack(1) ? "yesterday" : "week")
  return (Object.keys(DAY_LABELS) as DayKey[])
    .map((key) => ({ key, label: DAY_LABELS[key], rows: rows.filter((row) => keyOf(row.receivedAt) === key) }))
    .filter((group) => group.rows.length > 0)
}
