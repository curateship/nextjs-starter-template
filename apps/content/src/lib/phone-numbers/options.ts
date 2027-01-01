import type { StatusTone } from "@/components/shared/status-label"
/**
 * The Numbers task's lists and words (workspace/tasks/Numbers/01-texted-code-numbers.md),
 * shared by the server and the screens. Nothing here reaches a service.
 */

/** The two services numbers are bought from. TextVerified for the US, SMSPool for every other country (Tyler, 14 Dec 2026). */
export const NUMBER_SERVICES = ["textverified", "smspool"] as const
export type NumberService = (typeof NUMBER_SERVICES)[number]

export const NUMBER_SERVICE_NAMES: Record<NumberService, string> = {
  textverified: "TextVerified",
  smspool: "SMSPool",
}

/**
 * Where each service's balance is topped up. Content holds no money itself
 * (Tyler, 14 Dec 2026: "TextVerified balance"). SMSPool's deposit page is the
 * one its API spec names; TextVerified's spec names no billing page, so its
 * link opens the TextVerified app, where the balance is.
 */
export const NUMBER_TOP_UP_URLS: Record<NumberService, string> = {
  textverified: "https://app.textverified.com/",
  smspool: "https://www.smspool.net/balance/deposit",
}

/** Where each service's API key is made, as its API spec says. */
export const NUMBER_KEY_URLS: Record<NumberService, string> = {
  textverified: "https://app.textverified.com/api/configure",
  smspool: "https://www.smspool.net/my/settings",
}

/** A balance under this rings the bell once (Tyler, 14 Dec 2026: "Under $5"). */
export const LOW_BALANCE_CENTS = 500

/** The service a number in this country comes from. */
export function serviceForCountry(country: string): NumberService {
  return country.toUpperCase() === "US" ? "textverified" : "smspool"
}

/** One-time is picked first in the box; Rent keeps the number for a throwaway you plan to keep (Tyler: "Pick in the box"). */
export const NUMBER_KINDS = ["one_time", "rented"] as const
export type NumberKind = (typeof NUMBER_KINDS)[number]

export const NUMBER_KIND_LABELS: Record<NumberKind, string> = {
  one_time: "One-time",
  rented: "Rented",
}

/**
 * Where a number has got to.
 *
 * - One-time: `waiting` for its code, `got_code`, `cancelled` (money back),
 *   or `ended` (it ran out).
 * - Rented: `active` while it renews each month, `ending` once it is told not
 *   to renew, `ended` after its month.
 */
export const NUMBER_STATUSES = ["waiting", "got_code", "cancelled", "ended", "active", "ending"] as const
export type NumberStatus = (typeof NUMBER_STATUSES)[number]

export const NUMBER_STATUS_LABELS: Record<NumberStatus, string> = {
  waiting: "Waiting for the code",
  got_code: "Code came",
  cancelled: "Cancelled",
  ended: "Ended",
  active: "Renews monthly",
  ending: "Not renewing",
}

/** How a number stands, for its pill in the list and the dot on its record. A ban comes before its rental. */
export function numberStatus(number: { status: NumberStatus; bannedOn: Record<string, number> }): { label: string; tone: StatusTone } {
  if (Object.values(number.bannedOn).some((count) => count > 0)) return { label: "Banned", tone: "wrong" }
  return { label: NUMBER_STATUS_LABELS[number.status], tone: NUMBER_STATUS_TONES[number.status] }
}

const NUMBER_STATUS_TONES: Record<NumberStatus, StatusTone> = {
  waiting: "coming",
  got_code: "live",
  cancelled: "quiet",
  ended: "quiet",
  active: "live",
  ending: "waiting",
}

/** Said wherever a cancel went through and the service did not confirm the money. */
export function refundNotConfirmedWords(services: readonly NumberService[]): string {
  const names = [...new Set(services)].map((service) => NUMBER_SERVICE_NAMES[service])
  const forHowMany = services.length > 1 ? ` for ${services.length} numbers` : ""
  return `${names.join(" and ")} did not say the money went back${forHowMany}. Check ${names.length > 1 ? "their balances" : "its balance"}.`
}

/** Whether the service still answers texts to it. */
export function numberIsLive(status: NumberStatus): boolean {
  return status === "waiting" || status === "active" || status === "ending"
}

/** The apps a number is bought for (Tyler, 14 Dec 2026: "Instagram / Threads, TikTok, YouTube / Google, Reddit"), and the two mailboxes made in a profile (Emails task 02, part 5). */
export const NUMBER_APPS = ["instagram", "tiktok", "google", "reddit", "gmail", "outlook"] as const
export type NumberApp = (typeof NUMBER_APPS)[number]

export const NUMBER_APP_LABELS: Record<NumberApp, string> = {
  instagram: "Instagram / Threads",
  tiktok: "TikTok",
  google: "YouTube / Google",
  reddit: "Reddit",
  gmail: "Gmail",
  outlook: "Outlook",
}

export function isNumberApp(value: unknown): value is NumberApp {
  return typeof value === "string" && (NUMBER_APPS as readonly string[]).includes(value)
}

/** The app a number is bought for, for an account of this network or a mailbox at this provider; null for a network the box is not offered on. */
export function numberAppForNetwork(network: string): NumberApp | null {
  if (network === "instagram" || network === "threads") return "instagram"
  if (network === "tiktok") return "tiktok"
  if (network === "youtube") return "google"
  if (network === "reddit") return "reddit"
  if (network === "gmail" || network === "outlook") return network
  return null
}

/** "+1 415 555 0123" from "14155550123": a US or Canadian number in its usual groups, any other with a plus and its digits. */
export function numberWords(digits: string): string {
  if (/^1\d{10}$/.test(digits)) return `+1 ${digits.slice(1, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`
  return `+${digits}`
}

/** "$0.65" from 65. */
export function dollars(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`
}

/**
 * The code in a text, or null. A code named as one ("Your code is 482913",
 * "482913 is your Instagram code") wins; otherwise a lone run of 4 to 8
 * digits, and only when the text has exactly one. A text with two numbers and
 * neither called a code gives nothing rather than a guess.
 */
export function codeFromText(text: string): string | null {
  const body = (text || "").replace(/(\d)[ -](?=\d)/g, "$1")
  const named = /(?:code|pin|verify|verification|otp)\D{0,30}?(\d{4,8})(?!\d)/i.exec(body) ?? /(?<!\d)(\d{4,8})(?!\d)\D{0,30}?(?:is your|code)/i.exec(body)
  if (named) return named[1]
  const runs = body.match(/(?<!\d)\d{4,8}(?!\d)/g) ?? []
  return runs.length === 1 ? runs[0] : null
}
