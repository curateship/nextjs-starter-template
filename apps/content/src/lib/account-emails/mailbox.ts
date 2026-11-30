/**
 * The email addresses accounts sign up with, the parts a page and the server
 * both read (workspace/docs/account-emails.md; Tyler, 29 Nov 2026: "Add an
 * dashboard called "Emails" this dashboard list all the emails that connect
 * to what accounts, wether this email connects to certain acconts that are
 * banned").
 *
 * This is not the shell's `email/`, which sends mail. These are the
 * addresses a network knows an account by.
 */

/** The longest address a mail server takes (RFC 5321). */
export const EMAIL_MAX_LENGTH = 254

/** One @, something either side, a dot in the domain and no spaces. Strict enough to catch a typo, loose enough for every real address. */
const SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function isEmailAddress(value: string): boolean {
  const address = value.trim()
  return address.length <= EMAIL_MAX_LENGTH && SHAPE.test(address)
}

/** Gmail's two names, which ignore dots and anything after a `+` (Tyler's decision recorded in the task: one row per real mailbox). */
const GMAIL_DOMAINS = new Set(["gmail.com", "googlemail.com"])

/**
 * The address compared, so two spellings of one inbox are one email: lower
 * case, and for Gmail no dots and nothing after a `+`, on gmail.com.
 * `a.b+x@Gmail.com`, `ab@googlemail.com` and `ab@gmail.com` are one mailbox.
 */
export function mailboxOf(address: string): string {
  const trimmed = address.trim().toLowerCase()
  const at = trimmed.lastIndexOf("@")
  if (at < 1) return trimmed
  const local = trimmed.slice(0, at)
  const domain = trimmed.slice(at + 1)
  if (!GMAIL_DOMAINS.has(domain)) return trimmed
  return `${local.split("+")[0].replaceAll(".", "")}@gmail.com`
}

/** The part after the @, lower case. */
export function domainOf(address: string): string {
  const trimmed = address.trim().toLowerCase()
  return trimmed.slice(trimmed.lastIndexOf("@") + 1)
}

/**
 * Mail anybody can sign up for. An address on any other domain is on a
 * domain of your own, and the Emails list groups those by domain (part 13).
 * One line here adds a provider.
 */
export const PUBLIC_MAIL_DOMAINS: readonly string[] = [
  "gmail.com",
  "googlemail.com",
  "outlook.com",
  "hotmail.com",
  "live.com",
  "msn.com",
  "yahoo.com",
  "ymail.com",
  "aol.com",
  "icloud.com",
  "me.com",
  "mac.com",
  "proton.me",
  "protonmail.com",
  "pm.me",
  "gmx.com",
  "gmx.net",
  "mail.com",
  "zoho.com",
  "yandex.com",
  "yandex.ru",
  "tutanota.com",
  "fastmail.com",
  "hey.com",
]

const PUBLIC = new Set(PUBLIC_MAIL_DOMAINS)

/** Whether the address is on a domain of your own, not a public provider. */
export function isOwnDomain(address: string): boolean {
  const domain = domainOf(address)
  return Boolean(domain) && !PUBLIC.has(domain) && !/^(outlook|hotmail|live|yahoo)\.[a-z.]+$/.test(domain)
}

/**
 * The web inbox the account's own browser profile can open to read an
 * emailed code (part 9), or null for one Content cannot read.
 */
export type WebInbox = "gmail" | "outlook"

export function webInboxOf(address: string): WebInbox | null {
  const domain = domainOf(address)
  if (GMAIL_DOMAINS.has(domain)) return "gmail"
  if (/^(outlook|hotmail|live|msn)\.[a-z.]+$/.test(domain)) return "outlook"
  return null
}

/** An email this new reads Young and warns before taking an account (part 15; Tyler, 29 Nov 2026: "7 days"). */
export const YOUNG_EMAIL_DAYS = 7
export const YOUNG_EMAIL_MS = YOUNG_EMAIL_DAYS * 24 * 3_600_000

/** How often the browser reads which email an account is signed up with (part 2). */
export const EMAIL_READ_GAP_MS = 24 * 3_600_000

/** "Canada" for "CA", or the letters when the system does not know them (part 17). */
export function countryName(code: string): string {
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code
  } catch {
    return code
  }
}

/** A recovery phone number compared: its digits only, so "+1 (415) 555-0100" and "14155550100" match. */
export function phoneDigits(value: string): string {
  return value.replace(/\D/g, "")
}
