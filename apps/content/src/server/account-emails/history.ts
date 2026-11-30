import { and, desc, eq } from "drizzle-orm"

import { uuid } from "@/server/auth/security"
import { db as defaultDb, type CustomShellDb } from "@/server/db"

import { promoEmailEvents, type EmailEventKind } from "./schema"

/**
 * An email's own history (Emails task, part 14), newest first on its right
 * panel: added, each account joining and leaving, each ban, marked disabled
 * or working, the password or the recovery changed, and what the browser
 * read. Lines start with this task; nothing older was recorded.
 */
export async function recordEmailEvent(
  userId: string,
  emailId: string,
  kind: EmailEventKind,
  detail: string,
  db: CustomShellDb = defaultDb,
  now: Date = new Date()
): Promise<void> {
  await db.insert(promoEmailEvents).values({ id: uuid(), userId, emailId, kind, detail: detail.slice(0, 1_000), createdAt: now })
}

export type EmailEvent = { id: string; kind: EmailEventKind; detail: string; at: Date }

/** The newest lines first, at most 100. */
export async function emailHistory(userId: string, emailId: string, db: CustomShellDb = defaultDb): Promise<EmailEvent[]> {
  const rows = await db
    .select({ id: promoEmailEvents.id, kind: promoEmailEvents.kind, detail: promoEmailEvents.detail, at: promoEmailEvents.createdAt })
    .from(promoEmailEvents)
    .where(and(eq(promoEmailEvents.userId, userId), eq(promoEmailEvents.emailId, emailId)))
    .orderBy(desc(promoEmailEvents.createdAt), desc(promoEmailEvents.id))
    .limit(100)
  return rows
}
