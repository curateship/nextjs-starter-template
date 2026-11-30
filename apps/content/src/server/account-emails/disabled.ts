import { and, eq, isNull } from "drizzle-orm"

import { NOTICE_HEADINGS } from "@/lib/social/notice-words"
import { recordBan } from "@/server/bans/record"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { ringBell } from "@/server/social/notices"
import { promoAccounts } from "@/server/social/schema"

import { emailById } from "./emails"
import { recordEmailEvent } from "./history"
import { promoEmails } from "./schema"

/**
 * The mailbox itself shut by its provider (Emails task, part 6; Tyler, 29 Nov
 * 2026: "Stop them all"). Marking it disabled stops every account on it that
 * is still in use, the way a ban screen does: its jobs are refused, it keeps
 * the stop until a person presses Let it run again on that account, and a
 * "Mailbox disabled" ban is recorded for it, which is never counted, because
 * the app itself did nothing. The bell rings once.
 *
 * Marking it working again clears the mark only. Each account still waits for
 * Let it run again, so nothing restarts by itself.
 */
export async function setEmailDisabled(
  userId: string,
  emailId: string,
  disabled: boolean,
  db: CustomShellDb = defaultDb,
  now: Date = new Date()
): Promise<{ stopped: number }> {
  const email = await emailById(userId, emailId, db)
  if (Boolean(email.disabledAt) === disabled) return { stopped: 0 }
  await db.update(promoEmails).set({ disabledAt: disabled ? now : null, updatedAt: now }).where(eq(promoEmails.id, emailId))
  if (!disabled) {
    await recordEmailEvent(userId, emailId, "working", "Marked working again. Each account on it still waits for Let it run again.", db, now)
    return { stopped: 0 }
  }
  const words = `The mailbox ${email.address} was marked disabled.`
  const stopped = await db
    .update(promoAccounts)
    .set({ blocked: true, blockedReason: words, banScreenAt: now, updatedAt: now })
    .where(and(eq(promoAccounts.userId, userId), eq(promoAccounts.emailId, emailId), isNull(promoAccounts.retiredAt), isNull(promoAccounts.banScreenAt)))
    .returning({ id: promoAccounts.id })
  for (const account of stopped) await recordBan(userId, { accountId: account.id, kind: "mailbox", words }, db, now)
  await recordEmailEvent(
    userId,
    emailId,
    "disabled",
    `Marked disabled. ${stopped.length ? `${stopped.length} ${stopped.length === 1 ? "account on it was" : "accounts on it were"} stopped.` : "No account in use was on it."}`,
    db,
    now
  )
  if (stopped.length) {
    await ringBell(
      userId,
      {
        kind: "mailbox_disabled",
        targetId: `${emailId}:${now.getTime()}`,
        message: `${NOTICE_HEADINGS.mailbox_disabled} ${email.address}. ${stopped.length} ${stopped.length === 1 ? "account on it was" : "accounts on it were"} stopped`,
        detail: `${email.address} was marked disabled, so Content stopped every account on it. Each one waits for Let it run again in its settings on the Accounts dashboard, once it has another email or the mailbox works again.`,
        href: `/admin/anti-detect?section=emails&open=${encodeURIComponent(emailId)}`,
      },
      db,
      now
    )
  }
  return { stopped: stopped.length }
}
