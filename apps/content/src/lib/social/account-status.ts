import type { ProfileCheck } from "@/lib/social/options"
import { profileCheckWords } from "@/lib/social/wording"
import type { PostingState } from "@/server/social/posting"

/**
 * Where a Reddit account stands, in Tyler's four words of 12 Oct 2026.
 *
 * Warming up lasts the warm-up setting in the ⋮ of Projects, under Behaviour, counted from
 * the day Reddit made the account. After it, an account is Working if Promo
 * sent a comment from it in the last 7 days, and Ready otherwise. Banned is
 * Reddit marking it suspended, and is only shown: nothing is paused.
 *
 * A person can set a different status by hand. It is a label and nothing
 * more. Post and the warm-up go by the account's age, so a hand-set Ready
 * never lets a warming account comment.
 *
 * Pure, and the server passes in when the warm-up ends from the same
 * `warmUpEndsAt` that Post uses, so the dashboard and Post never disagree
 * about whether an account is warming up.
 */

/**
 * `at_risk` is the Bans task's (part 21): shadowbanned, its reach read
 * hidden, a locked or "confirm it's you" screen in the last 7 days, or a
 * neighbour banned in the last 2 days. Values are only ever added here, never
 * renamed, because a hand-set status is stored.
 */
export const ACCOUNT_STATUSES = ["warming_up", "ready", "working", "at_risk", "banned"] as const
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number]

export const ACCOUNT_STATUS_LABELS: Record<AccountStatus, string> = {
  warming_up: "Warming up",
  ready: "Ready",
  working: "Working",
  at_risk: "At risk",
  banned: "Banned",
}

/** An account whose status the app cannot tell yet (`status: null`), on Overview and in Accounts' Filter. */
export const UNKNOWN_STATUS_LABEL = "Not read yet"

/**
 * The note beside Ready or Working on an account nobody is signed in to yet
 * (no handle read), so Ready never reads as able to post while its panel says
 * "Signed in: Not yet" (polish batch 16). The stored status is not changed.
 */
export const SIGNED_OUT_WARNING = "Signed out"

/** How recent a Promo comment has to be for the account to count as Working. */
export const WORKING_DAYS = 7

const DAY_MS = 86_400_000

export type AccountStatusView = {
  /** Null when the account's age was never read, so the app cannot tell. */
  status: AccountStatus | null
  /** True when a person chose it on the Reddit accounts dashboard. */
  byHand: boolean
  /**
   * What a profile check saw that is worth a second look but is not Banned,
   * such as a profile a stranger cannot load. Never calls a shadowban certain.
   */
  warning: string | null
}

export function accountStatus(input: {
  statusOverride: AccountStatus | null
  profileCheck: ProfileCheck | null
  /** From `warmUpEndsAt`: a date while warming, null when over, undefined when the age is unknown. */
  warmUpEndsAt: Date | null | undefined
  /** The newest comment Promo sent from it that reached Reddit, or null. */
  lastPromoCommentAt: Date | null
  now?: Date
}): AccountStatusView {
  const now = input.now ?? new Date()
  const check = input.profileCheck
  const words = check && !check.suspended ? profileCheckWords(check) : null
  const warning = words?.concern ? words.text : null

  if (input.statusOverride && ACCOUNT_STATUSES.includes(input.statusOverride)) {
    return { status: input.statusOverride, byHand: true, warning }
  }
  if (check?.suspended) return { status: "banned", byHand: false, warning: null }
  if (input.warmUpEndsAt === undefined) return { status: null, byHand: false, warning }
  if (input.warmUpEndsAt && input.warmUpEndsAt > now) {
    return { status: "warming_up", byHand: false, warning }
  }
  const working =
    input.lastPromoCommentAt !== null &&
    now.getTime() - input.lastPromoCommentAt.getTime() < WORKING_DAYS * DAY_MS
  return { status: working ? "working" : "ready", byHand: false, warning }
}

/** The status in words, or "Not read yet" when the app cannot tell. */
export function accountStatusText(view: Pick<AccountStatusView, "status">): string {
  return view.status ? ACCOUNT_STATUS_LABELS[view.status] : UNKNOWN_STATUS_LABEL
}

/**
 * How soon an account may comment, as a place in the Projects dashboard's
 * list: 0 awake with room left in today's pace, 1 awake with none, 2 asleep,
 * 3 warming up or its age never read, 4 banned. Only an order. Nothing is
 * picked for the person and nothing posts.
 */
export function commentReadiness(
  status: Pick<AccountStatusView, "status">,
  posting: Pick<PostingState, "awake" | "warmUp" | "limit">,
  now: Date = new Date()
): number {
  if (status.status === "banned") return 4
  if (posting.warmUp.ageUnknown || (posting.warmUp.endsAt && posting.warmUp.endsAt > now)) return 3
  if (!posting.awake) return 2
  if (posting.limit && (!posting.limit.nextAllowedAt || posting.limit.nextAllowedAt > now)) return 1
  return 0
}

/**
 * Where the password an account signs in with is kept (Features/16, Part 7).
 * Most accounts keep their own. A YouTube channel signs in with its Google
 * email's, which stays on the email's record, so there is one copy. Medium
 * signs in with an emailed link and has no password at all.
 */
export type PasswordKept = "own" | "email" | "none"

export function passwordKept(platform: string): PasswordKept {
  if (platform === "medium") return "none"
  return platform === "youtube" ? "email" : "own"
}

/**
 * What an account has no copy of (Features/16, Part 10; Tyler, 23 Dec 2026,
 * picked all four). Values are only ever added, never renamed, because Filter
 * keeps one in the address.
 */
export const MISSING_DETAILS = ["password", "authenticator", "email", "seller_password"] as const
export type MissingDetail = (typeof MISSING_DETAILS)[number]

export const MISSING_DETAIL_WORDS: Record<MissingDetail, string> = {
  password: "No password saved",
  authenticator: "No authenticator",
  email: "No email linked",
  seller_password: "Still seller's password",
}

/**
 * What this account is missing, in the order the line says them. A line is
 * left out where it cannot apply. Medium has no password and no authenticator
 * of its own: it signs in with an emailed link, and its help pages leave
 * two-step sign-in to the email. A YouTube channel's password is its Google
 * email's, which keeps no date, so a bought channel never says "Still
 * seller's password".
 */
export function missingDetails(account: {
  platform: string
  /** The password it signs in with is saved: its own, or its Google email's on YouTube. */
  hasPassword: boolean
  hasAuthenticator: boolean
  hasEmail: boolean
  bought: boolean
  /** The first password saved for it was replaced or removed since. */
  passwordChanged: boolean
}): MissingDetail[] {
  const kept = passwordKept(account.platform)
  const missing: MissingDetail[] = []
  if (kept !== "none" && !account.hasPassword) missing.push("password")
  if (kept !== "none" && !account.hasAuthenticator) missing.push("authenticator")
  if (!account.hasEmail) missing.push("email")
  if (kept === "own" && account.bought && account.hasPassword && !account.passwordChanged) missing.push("seller_password")
  return missing
}

/** Two or more read as one line: "No password saved, no authenticator". Null with nothing missing. */
export function missingLine(missing: readonly MissingDetail[]): string | null {
  if (!missing.length) return null
  return missing
    .map((detail, index) => {
      const words = MISSING_DETAIL_WORDS[detail]
      return index ? words.charAt(0).toLowerCase() + words.slice(1) : words
    })
    .join(", ")
}

/** The line on each row that shares a password (Features/16, Part 12), or null with nobody sharing it. */
export function samePasswordLine(others: readonly string[]): string | null {
  if (!others.length) return null
  return others.length === 1 ? `Same password as ${others[0]}` : `Same password as ${others.length} other accounts`
}

/** The same, as the sentence under the Password box. */
export function samePasswordNote(others: readonly string[]): string | null {
  if (!others.length) return null
  if (others.length > 1) return `${others.length} other accounts have the same password.`
  // "a Reddit account", for one whose name was never read, starts the sentence with a capital; "u/name" stays as it is.
  const name = /^an? /.test(others[0]) ? others[0].charAt(0).toUpperCase() + others[0].slice(1) : others[0]
  return `${name} has the same password.`
}

/**
 * The amber line beside an account's status, where "Signed out" shows
 * (Features/16, Parts 10 and 12). A more serious line wins: a ban, At risk,
 * a ban screen that stopped it under a status set by hand, and any warning
 * the status already carries (a shadowban, Signed out). Then the same
 * password, then what is missing. It never changes the status.
 */
export function detailsLine(
  view: Pick<AccountStatusView, "status" | "warning">,
  details: { stoppedByBan: boolean; samePassword: readonly string[]; missing: readonly MissingDetail[] }
): string | null {
  if (view.status === "banned" || view.status === "at_risk" || details.stoppedByBan || view.warning) return null
  return samePasswordLine(details.samePassword) ?? missingLine(details.missing)
}
