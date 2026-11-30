import { and, eq, inArray, sql } from "drizzle-orm"

import { webInboxOf } from "@/lib/account-emails/mailbox"
import { uuid } from "@/server/auth/security"
import { browserMailboxCode, type CommandTarget } from "@/server/browser/command"
import { Refusal } from "@/server/browser/refusal"
import { promoProfiles } from "@/server/browser/schema"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { queueJob } from "@/server/social/jobs"
import { queueLinkedinCode } from "@/server/social/linkedin/run"
import { promoAccounts, promoJobs } from "@/server/social/schema"

import { recordEmailEvent } from "./history"
import { promoEmails, promoEmailSignIns } from "./schema"

/**
 * The inbox reader (Emails task, part 9; Tyler, 29 Nov 2026: "In the
 * account's profile"). When LinkedIn starts asking a browser account for the
 * code it emailed, and the account's email is a Gmail or Outlook mailbox, the
 * account's own browser profile opens the mailbox's web page, through the
 * account's own proxy, reads the newest code from LinkedIn and queues it to
 * be typed, exactly as a code pasted by hand is (`queueLinkedinCode`). The
 * "LinkedIn wants its emailed code" notice then clears itself with the next
 * look, as it does for a pasted code.
 *
 * It never signs in to the mailbox. A mailbox signed out in that profile is
 * said plainly on the job, and a person signs in to it once in the profile's
 * browser window. Each time the inbox opens, the profile is written down as
 * one the mailbox is open in (part 18).
 */

/** Queues the read when LinkedIn starts asking, once per ask. Returns false when this account's mailbox cannot be read. */
export async function queueMailboxCode(userId: string, accountId: string, db: CustomShellDb = defaultDb): Promise<boolean> {
  const [row] = await db
    .select({ profileId: promoAccounts.profileId, address: promoEmails.address })
    .from(promoAccounts)
    .innerJoin(promoEmails, eq(promoEmails.id, promoAccounts.emailId))
    .where(and(eq(promoAccounts.id, accountId), eq(promoAccounts.userId, userId)))
    .limit(1)
  if (!row?.profileId || !webInboxOf(row.address)) return false
  const [waiting] = await db
    .select({ id: promoJobs.id })
    .from(promoJobs)
    .where(
      and(
        eq(promoJobs.userId, userId),
        eq(promoJobs.kind, "mailbox_code"),
        inArray(promoJobs.status, ["queued", "running"]),
        sql`${promoJobs.payload}->>'accountId' = ${accountId}`
      )
    )
    .limit(1)
  if (waiting) return true
  await queueJob(userId, "mailbox_code", { accountId, profileId: row.profileId, sender: "linkedin" }, db)
  return true
}

/** The job, in the account's own profile: read the code, write down the sign-in, and queue the code to be typed. */
export async function runMailboxCode(
  account: { id: string; userId: string; profileId: string | null; emailId: string | null },
  target: CommandTarget,
  db: CustomShellDb = defaultDb,
  now: Date = new Date()
): Promise<void> {
  if (!account.profileId || !account.emailId) throw new Refusal("This account has no browser profile or no email any more, so its mailbox was not read.")
  const [email] = await db.select().from(promoEmails).where(eq(promoEmails.id, account.emailId)).limit(1)
  const inbox = email ? webInboxOf(email.address) : null
  if (!email || !inbox) throw new Refusal("Content reads codes from Gmail and Outlook mailboxes only.")
  const [profile] = await db.select({ name: promoProfiles.name }).from(promoProfiles).where(eq(promoProfiles.id, account.profileId)).limit(1)
  const reading = await browserMailboxCode(target, { inbox, sender: "linkedin" })
  if (reading.checked) {
    await db
      .insert(promoEmailSignIns)
      .values({ id: uuid(), userId: account.userId, emailId: email.id, profileId: account.profileId, signedIn: reading.signedIn, seenAt: now })
      .onConflictDoUpdate({ target: [promoEmailSignIns.emailId, promoEmailSignIns.profileId], set: { signedIn: reading.signedIn, seenAt: now } })
  }
  if (!reading.signedIn) {
    throw new Refusal(
      `The mailbox ${email.address} is signed out in the browser profile ${profile?.name ?? ""}. Sign in to it once in that profile's browser window, and Content reads LinkedIn's codes there from then on. Until then, paste the code by hand.`
    )
  }
  if (!reading.code) throw new Refusal(`${reading.reason || "No code from LinkedIn yet."} Paste the code by hand if it came.`)
  await recordEmailEvent(account.userId, email.id, "read", "Read LinkedIn's emailed code in the mailbox and sent it to be typed.", db, now)
  await queueLinkedinCode(account.userId, account.id, reading.code, db, now)
}
