import { and, eq, isNull, ne, sql } from "drizzle-orm"

import { appName, BAN_KIND_LABELS, countsAsBan, type BanKind } from "@/lib/bans/options"
import { NOTICE_HEADINGS } from "@/lib/social/notice-words"
import { handleWords } from "@/lib/social/networks"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { ringBell } from "@/server/social/notices"
import { promoAccounts } from "@/server/social/schema"

import { recordEmailEvent } from "./history"
import { promoEmails } from "./schema"

/**
 * What a ban leaves on the email it happened on (Emails task, parts 10 and
 * 14), called once a ban row is written or becomes a counted one: a Banned
 * line in the email's history, and for a counted ban, the bell when the email
 * still holds other accounts in use. "u/name was banned. Its email holds 3
 * more accounts in use", once per ban; nothing rings when it holds none.
 */
export async function noteBanOnEmail(
  userId: string,
  account: { id: string; platform: string; handle: string; emailId: string },
  kind: BanKind,
  db: CustomShellDb = defaultDb,
  now: Date = new Date()
): Promise<void> {
  const who = handleWords(account.platform, account.handle) || `A ${appName(account.platform)} account`
  // A shut mailbox writes its own Disabled line where it is marked (`disabled.ts`).
  if (kind !== "mailbox") await recordEmailEvent(userId, account.emailId, "banned", `${who} on ${appName(account.platform)}: ${BAN_KIND_LABELS[kind]}.`, db, now)
  if (!countsAsBan(kind)) return
  const [email] = await db.select({ address: promoEmails.address }).from(promoEmails).where(eq(promoEmails.id, account.emailId)).limit(1)
  if (!email) return
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(promoAccounts)
    .where(and(eq(promoAccounts.userId, userId), eq(promoAccounts.emailId, account.emailId), ne(promoAccounts.id, account.id), isNull(promoAccounts.retiredAt)))
  if (!count) return
  await ringBell(
    userId,
    {
      kind: "email_ban",
      targetId: `${account.id}:${now.getTime()}`,
      message: `${NOTICE_HEADINGS.email_ban} ${who} was banned. Its email holds ${count} more ${count === 1 ? "account" : "accounts"} in use`,
      detail: `${who} was banned on ${appName(account.platform)}, and its email ${email.address} holds ${count} more ${count === 1 ? "account" : "accounts"} in use. ${count === 1 ? "That account goes" : "Those accounts go"} at half pace for 2 days, and the email takes no new ${appName(account.platform)} account.`,
      href: `/admin/anti-detect?section=emails&open=${encodeURIComponent(account.emailId)}`,
    },
    db,
    now
  )
}
