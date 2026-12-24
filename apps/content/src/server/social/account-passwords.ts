import { createHash, createHmac } from "node:crypto"
import { and, eq, ne } from "drizzle-orm"

import { passwordKept } from "@/lib/social/account-status"
import { aNetwork, handleWords, isNetwork } from "@/lib/social/networks"
import { revealEmailPassword } from "@/server/account-emails/emails"
import { decryptSecret, encryptSecret } from "@/server/auth/encryption"
import { recordAccountEvent } from "@/server/bans/history"
import { db as defaultDb, type CustomShellDb } from "@/server/db"

import { promoAccounts } from "./schema"

/**
 * An account's own password (Features/16, Parts 7 and 12;
 * `workspace/docs/accounts/passwords.md`).
 *
 * It is kept encrypted with the server's key, the way its authenticator
 * secret is, and leaves the server only when the eye beside it is clicked.
 * Beside it sits a keyed fingerprint, so two accounts with one password can
 * be found without decrypting either.
 *
 * A YouTube channel has none of its own: it signs in with its Google email's
 * password, which stays on the email's record. Medium has no password.
 */

const MAX_LENGTH = 500

const WORDS = {
  gone: "That account is not there any more.",
  empty: "Type the password first.",
  long: "A password can be 500 characters at most.",
  medium: "A Medium account signs in with an emailed link, so it has no password to keep.",
  youtube: "A YouTube channel signs in with its Google email. Save the password on that email.",
} as const

/**
 * The fingerprint: HMAC-SHA256 of the password under a key made from the
 * server's encryption key. The same password always gives the same 64
 * letters, and without the server's key nobody can test a guess against it.
 */
export function passwordFingerprint(password: string): string {
  const secret = process.env.CUSTOM_SHELL_SECRET_ENCRYPTION_KEY
  if (!secret) throw new Error("ENCRYPTION_NOT_CONFIGURED")
  const key = createHash("sha256").update(`promo-account-password-fingerprint:${secret}`).digest()
  return createHmac("sha256", key).update(password, "utf8").digest("hex")
}

async function ownAccount(userId: string, accountId: string, db: CustomShellDb) {
  const [account] = await db
    .select({
      id: promoAccounts.id,
      platform: promoAccounts.platform,
      emailId: promoAccounts.emailId,
      passwordEncrypted: promoAccounts.passwordEncrypted,
      passwordFingerprint: promoAccounts.passwordFingerprint,
    })
    .from(promoAccounts)
    .where(and(eq(promoAccounts.id, accountId), eq(promoAccounts.userId, userId)))
    .limit(1)
  if (!account) throw new Error(WORDS.gone)
  return account
}

/**
 * Saves an account's password. Typing the one already saved changes nothing.
 * A different one over a saved one counts as a change, which is what takes
 * "Still seller's password" off a bought account.
 */
export async function saveAccountPassword(
  userId: string,
  accountId: string,
  password: string,
  db: CustomShellDb = defaultDb,
  now: Date = new Date()
): Promise<void> {
  if (!password.trim()) throw new Error(WORDS.empty)
  // Refused, never cut: a password saved short of its end would be a wrong password.
  if (password.length > MAX_LENGTH) throw new Error(WORDS.long)
  const account = await ownAccount(userId, accountId, db)
  const kept = passwordKept(account.platform)
  if (kept === "none") throw new Error(WORDS.medium)
  if (kept === "email") throw new Error(WORDS.youtube)
  const fingerprint = passwordFingerprint(password)
  if (account.passwordEncrypted && account.passwordFingerprint === fingerprint) return
  await db
    .update(promoAccounts)
    .set({
      passwordEncrypted: encryptSecret(password),
      passwordFingerprint: fingerprint,
      ...(account.passwordEncrypted ? { passwordChangedAt: now } : {}),
      updatedAt: now,
    })
    .where(and(eq(promoAccounts.id, accountId), eq(promoAccounts.userId, userId)))
  await recordAccountEvent(userId, accountId, "password_saved", "", db, now)
}

/** Forgets an account's password and its fingerprint. Removing one counts as a change too. */
export async function removeAccountPassword(
  userId: string,
  accountId: string,
  db: CustomShellDb = defaultDb,
  now: Date = new Date()
): Promise<void> {
  const account = await ownAccount(userId, accountId, db)
  if (!account.passwordEncrypted) return
  await db
    .update(promoAccounts)
    .set({ passwordEncrypted: "", passwordFingerprint: "", passwordChangedAt: now, updatedAt: now })
    .where(and(eq(promoAccounts.id, accountId), eq(promoAccounts.userId, userId)))
  await recordAccountEvent(userId, accountId, "password_removed", "", db, now)
}

/**
 * The password, for the eye beside it: the account's own, or for a YouTube
 * channel its Google email's, read from the email's record. '' when none is
 * saved, or no email is linked.
 */
export async function revealAccountPassword(userId: string, accountId: string, db: CustomShellDb = defaultDb): Promise<string> {
  const account = await ownAccount(userId, accountId, db)
  const kept = passwordKept(account.platform)
  if (kept === "none") return ""
  if (kept === "email") return account.emailId ? revealEmailPassword(userId, account.emailId, db) : ""
  return account.passwordEncrypted ? decryptSecret(account.passwordEncrypted) : ""
}

/** "u/name", or "a Reddit account" for one whose name was never read. */
function nameInASentence(platform: string, handle: string): string {
  if (handle) return handleWords(platform, handle)
  return isNetwork(platform) ? `${aNetwork(platform)} account` : `a ${platform} account`
}

/**
 * For each account that shares its password with another of the person's
 * accounts, the names of those others. Retired accounts count, because a sold
 * or banned account still holds the password. An account and its own email
 * sharing one is not looked at: only accounts are compared.
 */
export async function samePasswordNames(userId: string, db: CustomShellDb = defaultDb): Promise<Map<string, string[]>> {
  const rows = await db
    .select({
      id: promoAccounts.id,
      platform: promoAccounts.platform,
      handle: promoAccounts.handle,
      fingerprint: promoAccounts.passwordFingerprint,
    })
    .from(promoAccounts)
    .where(and(eq(promoAccounts.userId, userId), ne(promoAccounts.passwordFingerprint, "")))
    .orderBy(promoAccounts.createdAt, promoAccounts.id)
  const groups = new Map<string, typeof rows>()
  for (const row of rows) groups.set(row.fingerprint, [...(groups.get(row.fingerprint) ?? []), row])
  const out = new Map<string, string[]>()
  for (const group of groups.values()) {
    if (group.length < 2) continue
    for (const row of group) {
      out.set(
        row.id,
        group.filter((other) => other.id !== row.id).map((other) => nameInASentence(other.platform, other.handle))
      )
    }
  }
  return out
}
