import type { WebInbox } from "@/lib/account-emails/mailbox"
import type { Network } from "@/lib/social/networks"

/**
 * What a person can be doing for an email in a profile's browser
 * (workspace/docs/account-emails.md, "Making an email"). Shared by the strip
 * over the browser and the server.
 */

/** Signing up for a new mailbox, changing its password, or setting its recovery. */
export const EMAIL_TASK_KINDS = ["sign_up", "password", "recovery"] as const
export type EmailTaskKind = (typeof EMAIL_TASK_KINDS)[number]

/**
 * - `open`: the provider's page is open and the person is filling it in.
 * - `found`: something was read off it and waits for Save.
 * - `network`: the new email is saved and the strip asks which network.
 * - `joining`: that network's sign-up page is open, and Add account waits.
 */
export type EmailTaskState = "open" | "found" | "network" | "joining"

/** The two providers Content makes and reads mailboxes at, Gmail first: it is the one that suits every network. */
export const EMAIL_PROVIDERS = ["gmail", "outlook"] as const satisfies readonly WebInbox[]

export const EMAIL_PROVIDER_NAMES: Record<WebInbox, string> = { gmail: "Gmail", outlook: "Outlook" }

/** The only sites a mailbox's password is ever typed on, by provider. */
export const PASSWORD_DOMAINS: Record<WebInbox, readonly string[]> = {
  gmail: ["google.com"],
  outlook: ["live.com", "microsoft.com", "microsoftonline.com"],
}

/** The networks a new email can go straight on to. Instagram and TikTok run on phones only, so they are not among them. */
export const SIGN_UP_NETWORKS = ["reddit", "x", "youtube", "medium", "linkedin"] as const satisfies readonly Network[]
export type SignUpNetwork = (typeof SIGN_UP_NETWORKS)[number]

export function isSignUpNetwork(value: unknown): value is SignUpNetwork {
  return SIGN_UP_NETWORKS.includes(value as SignUpNetwork)
}

/** A sign-up nobody finished is dropped after this long, its password with it. */
export const EMAIL_TASK_LIFE_MS = 24 * 3_600_000

/** What a network needs of the email, or null. YouTube signs up with a Google account. */
export function providerNote(network: string): string | null {
  return network === "youtube" ? "YouTube needs a Google account" : null
}

/** Pages the browser program opens by name (`OPEN_PAGES` in `docker/browser/routines/browser.py`). */
export type EmailPageName = `${WebInbox}_${"sign_up" | "inbox" | "password" | "recovery"}` | `${SignUpNetwork}_sign_up`
