import type { StatusTone } from "@/components/shared/status-label"
import { appName } from "@/lib/bans/options"
import { aNetwork, isNetwork } from "@/lib/social/networks"
import type { EmailAccountState, EmailView } from "@/lib/api/account-emails"

/**
 * How the Emails dashboard says what an email is (Emails task), shared by its
 * list, its record on the right, the add-account window's picker and
 * Overview's widget.
 */

/** Emails' Filter: which ones. */
export const EMAIL_STATES = ["banned", "clean", "free", "disabled", "young"] as const
export type EmailState = (typeof EMAIL_STATES)[number]

export const EMAIL_STATE_LABELS: Record<EmailState, string> = {
  banned: "Banned on an app",
  clean: "No bans",
  free: "Free",
  disabled: "Mailbox disabled",
  young: "Young",
}

export function hasBan(email: Pick<EmailView, "bannedOn">): boolean {
  return Object.values(email.bannedOn).some((count) => count > 0)
}

/** Free: no account is on it at all (part 12). */
export function isFree(email: Pick<EmailView, "accounts">): boolean {
  return email.accounts.length === 0
}

/** How an email stands, worst first, for its pill in the list and the dot on its record. */
export function emailStatus(email: Pick<EmailView, "accounts" | "bannedOn" | "disabledAt" | "mail" | "young">): { label: string; tone: StatusTone } {
  if (email.disabledAt) return { label: "Mailbox disabled", tone: "wrong" }
  if (hasBan(email)) return { label: "Banned", tone: "wrong" }
  if (email.mail.warnedAt) return { label: "At risk", tone: "waiting" }
  if (email.young) return { label: isFree(email) ? "Free, young" : "Young", tone: "waiting" }
  return isFree(email) ? { label: "Free", tone: "quiet" } : { label: "In use", tone: "live" }
}

/**
 * The profiles a mailbox can be opened in, the one it was made on first, in
 * the words a menu shows. Two profiles can share a name, so a repeat is numbered.
 */
export function mailboxPlaces(email: EmailView): Array<{ id: string; words: string }> {
  return email.mailboxProfiles.map((profile, index, all) => {
    const before = all.slice(0, index).filter((one) => one.name === profile.name).length
    const name = before ? `${profile.name} (${before + 1})` : profile.name
    return { id: profile.id, words: profile.id === email.made?.profileId ? `${name}, where it was made` : name }
  })
}

/** Every profile a mailbox was made on or seen signed in on. */
export function profilesWithEmail(emails: readonly EmailView[]): ReadonlySet<string> {
  return new Set(emails.flatMap((email) => email.mailboxProfiles.map((profile) => profile.id)))
}

export function emailInState(email: EmailView, state: EmailState): boolean {
  switch (state) {
    case "banned":
      return hasBan(email)
    case "clean":
      return !hasBan(email)
    case "free":
      return isFree(email)
    case "disabled":
      return Boolean(email.disabledAt)
    case "young":
      return email.young
  }
}

export const ACCOUNT_STATE_LABELS: Record<EmailAccountState, string> = {
  in_use: "In use",
  stopped: "Stopped",
  banned: "Banned",
  retired: "Retired",
}

/** The networks the accounts on an email are on, each once, in the order they joined. */
export function emailNetworks(email: Pick<EmailView, "accounts">): string[] {
  return [...new Set(email.accounts.map((account) => account.platform))]
}

/** The browser profile a new account goes on, with the proxy it goes out through. */
export type PickedProfile = { id: string; proxy: { id: string; name: string } | null }

/** The picker's order: emails made on the profile being picked first, and for YouTube, Gmail first (task 02, parts 6 and 9). */
export function inPickOrder(emails: readonly EmailView[], app: string, profile?: PickedProfile | null): EmailView[] {
  const rank = (email: EmailView) => (profile && email.made?.profileId === profile.id ? 0 : 2) + (app === "youtube" && email.webInbox !== "gmail" ? 1 : 0)
  return [...emails].sort((a, b) => rank(a) - rank(b))
}

/**
 * What the add-account window's picker says beside an email for a new
 * account of `app` (part 11), the same rules the server refuses by
 * (`refuseEmailFor`): a ban of that app or a mailbox marked disabled refuses
 * it; a young email, a link to a banned email and a domain with a ban only
 * warn. The words for the refusal match the server's, so the two never differ.
 *
 * With the profile the account goes on, an email made on another proxy says
 * so (task 02, part 9), and one made on that profile says that. On a phone
 * there is no profile and neither is said.
 */
export function pickNotes(email: EmailView, app: string, profile?: PickedProfile | null): { refusal: string | null; notes: string[] } {
  const name = appName(app)
  const notes: string[] = []
  let refusal: string | null = null
  if (email.disabledAt) {
    refusal = `The mailbox ${email.address} was marked disabled. Use another email, or mark it working again on the Anti Detect dashboard's Emails.`
    notes.push("Mailbox disabled")
  }
  for (const [banned, count] of Object.entries(email.bannedOn)) {
    if (!count) continue
    notes.push(`banned on ${appName(banned)} ${count === 1 ? "once" : count === 2 ? "twice" : `${count} times`}`)
    if (banned === app) refusal ??= `This email was used by a banned ${name} account. Use another email for ${name}.`
  }
  if (email.young) notes.push("Young")
  if (email.linked.some((link) => link.banned)) notes.push("Linked to a banned email")
  const proxy = profile?.proxy
  if (email.made?.proxyName && proxy && proxy.id !== email.made.proxyId) {
    notes.push(`Made on proxy ${email.made.proxyName}. This account goes out through proxy ${proxy.name}.`)
  }
  for (const banned of email.domainBans) notes.push(`Domain has ${isNetwork(banned) ? aNetwork(banned) : "a"} ban`)
  return { refusal, notes }
}

/** An email's history line's heading (part 14). */
export const EMAIL_EVENT_WORDS: Record<string, string> = {
  added: "Added",
  joined: "Account joined",
  left: "Account left",
  banned: "Banned",
  disabled: "Marked disabled",
  working: "Marked working",
  password: "Sign-in changed",
  recovery: "Changed",
  read: "Read by the browser",
  made: "Made",
  mail: "Found in the mailbox",
  warning: "Mailbox warning",
}
