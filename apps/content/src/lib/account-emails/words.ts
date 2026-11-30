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

/**
 * What the add-account window's picker says beside an email for a new
 * account of `app` (part 11), the same rules the server refuses by
 * (`refuseEmailFor`): a ban of that app or a mailbox marked disabled refuses
 * it; a young email, a link to a banned email and a domain with a ban only
 * warn. The words for the refusal match the server's, so the two never differ.
 */
export function pickNotes(email: EmailView, app: string): { refusal: string | null; notes: string[] } {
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
}
