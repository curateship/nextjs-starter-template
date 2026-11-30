import { and, eq, inArray, isNotNull, isNull, lt, or, sql } from "drizzle-orm"

import { EMAIL_READ_GAP_MS, isEmailAddress } from "@/lib/account-emails/mailbox"
import { isAwake } from "@/lib/social/waking"
import { browserReadEmail, type CommandTarget } from "@/server/browser/command"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { accountTimeZone, readBehaviour } from "@/server/social/behaviour"
import { queueJob } from "@/server/social/jobs"
import { pausedBy } from "@/server/social/pause"
import { promoAccounts, promoJobs } from "@/server/social/schema"

import { setAccountEmail } from "./emails"

/**
 * Reads which email each account in a browser is signed up with (Emails
 * task, part 2), so the Emails list fills itself and no old account needs its
 * email typed. Once a day per account, inside its waking hours, the browser
 * opens the network's own account page in a tab of its own and reads the
 * address there; it presses and types nothing.
 *
 * - **The read email wins** over a typed one, and the account's email row
 *   gets a line saying so. It is never refused, because the account is
 *   signed up with it already; it reads At risk instead when that email lost
 *   an account of its app.
 * - **Nothing read changes nothing:** a page showing no whole address never
 *   clears a saved email.
 * - **Phones are left out.** Instagram, TikTok and Threads on phones keep the
 *   typed email.
 */

/** The networks whose own account page shows the email in a browser. */
export const EMAIL_READ_NETWORKS = ["reddit", "medium", "x", "linkedin", "youtube"] as const

export async function queueEmailReads(db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<number> {
  const due = new Date(now.getTime() - EMAIL_READ_GAP_MS)
  const rows = await db
    .select()
    .from(promoAccounts)
    .where(
      and(
        isNotNull(promoAccounts.profileId),
        isNull(promoAccounts.retiredAt),
        isNull(promoAccounts.banScreenAt),
        inArray(promoAccounts.platform, [...EMAIL_READ_NETWORKS]),
        or(isNull(promoAccounts.emailReadAt), lt(promoAccounts.emailReadAt, due)),
        // One waiting read per account.
        sql`NOT EXISTS (SELECT 1 FROM ${promoJobs} WHERE ${promoJobs.kind} = 'email_read' AND ${promoJobs.status} IN ('queued', 'running') AND ${promoJobs.payload}->>'accountId' = ${promoAccounts.id})`
      )
    )
    .limit(50)
  let queued = 0
  for (const account of rows) {
    if (await pausedBy(account.userId, account, db)) continue
    const behaviour = await readBehaviour(account.userId, db)
    if (!isAwake(now, await accountTimeZone(account, db), behaviour.wakeFromMinute, behaviour.wakeUntilMinute)) continue
    // Marked first, so a read that never finishes waits a day rather than piling up.
    await db.update(promoAccounts).set({ emailReadAt: now }).where(eq(promoAccounts.id, account.id))
    await queueJob(account.userId, "email_read", { accountId: account.id, profileId: account.profileId }, db)
    queued += 1
  }
  return queued
}

/** The read's answer, written. Signed out or unread, nothing changes but when it was read. */
export async function saveEmailRead(
  userId: string,
  accountId: string,
  reading: { checked: boolean; signedIn: boolean; email: string | null },
  db: CustomShellDb = defaultDb,
  now: Date = new Date()
): Promise<string | null> {
  await db.update(promoAccounts).set({ emailReadAt: now }).where(and(eq(promoAccounts.id, accountId), eq(promoAccounts.userId, userId)))
  const email = reading.email?.trim() ?? ""
  if (!reading.checked || !reading.signedIn || !isEmailAddress(email)) return null
  await setAccountEmail(userId, accountId, email, "read", db, now)
  return email
}

/**
 * The job, in the account's own profile. A read that found nothing is not a
 * failure: it rings nothing, and tomorrow's read tries again.
 */
export async function runEmailRead(
  account: { id: string; userId: string; platform: string },
  target: CommandTarget,
  db: CustomShellDb = defaultDb
): Promise<void> {
  const reading = await browserReadEmail(target, account.platform)
  await saveEmailRead(account.userId, account.id, reading, db)
}
