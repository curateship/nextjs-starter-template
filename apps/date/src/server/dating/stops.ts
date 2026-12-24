import { and, desc, eq, gt, inArray, isNull, lt, or } from "drizzle-orm"

import { uuid } from "@/server/auth/security"
import { db as defaultDb, type CustomShellDb } from "@/server/db"

import { dateAccounts, dateStops } from "./schema"

/**
 * Every time an app's swiping stopped, with why and how long, for the Phone
 * panel's Stops this week (part 33 of "features/10"). An app itself keeps its
 * last reason only. A stop's row stays open until swiping starts again, by
 * the member or by the schedule.
 */

/** The card shows this many days. */
const SHOWN_DAYS = 7
/** The daily pass deletes stops older than this. */
const KEEP_STOPS_DAYS = 30

type StopOwner = { id: string; userId: string; workspaceId: string }

export type StopView = { id: string; why: string; at: Date; startedAt: Date | null }

/**
 * Writes one stop down. The same reason while its row is still open is the
 * same stop, such as out of likes looked at again and still out.
 */
export async function noteStop(account: StopOwner, why: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const [same] = await db
    .select({ id: dateStops.id })
    .from(dateStops)
    .where(and(eq(dateStops.accountId, account.id), eq(dateStops.why, why), isNull(dateStops.startedAt)))
    .limit(1)
  if (same) return
  await db.insert(dateStops).values({ id: uuid(), accountId: account.id, userId: account.userId, workspaceId: account.workspaceId, why, stoppedAt: now })
}

/** Swiping runs again: every stop still open ends here. */
export async function noteStart(accountId: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  await db
    .update(dateStops)
    .set({ startedAt: now })
    .where(and(eq(dateStops.accountId, accountId), isNull(dateStops.startedAt)))
}

/**
 * Switches one app's swiping off with the reason, when it was running, and
 * writes the stop down. A limit passes the moment it allows swiping again.
 */
export async function endLoop(account: StopOwner, why: string, db: CustomShellDb = defaultDb, now: Date = new Date(), resumeAt: Date | null = null): Promise<void> {
  const [stopped] = await db
    .update(dateAccounts)
    .set({ running: false, stopWhy: why, stopWhyAt: now, resumeAt, updatedAt: now })
    .where(and(eq(dateAccounts.id, account.id), eq(dateAccounts.running, true)))
    .returning({ id: dateAccounts.id })
  if (stopped) await noteStop(account, why, db, now)
}

/** Each app's stops of the last seven days, and any older one that is still open, newest first. */
export async function stopsThisWeek(accountIds: string[], db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<Map<string, StopView[]>> {
  if (!accountIds.length) return new Map()
  const rows = await db
    .select()
    .from(dateStops)
    .where(and(inArray(dateStops.accountId, accountIds), or(isNull(dateStops.startedAt), gt(dateStops.stoppedAt, new Date(now.getTime() - SHOWN_DAYS * 86_400_000)))))
    .orderBy(desc(dateStops.stoppedAt), desc(dateStops.id))
  const byAccount = new Map<string, StopView[]>()
  for (const row of rows) {
    const list = byAccount.get(row.accountId) ?? []
    list.push({ id: row.id, why: row.why, at: row.stoppedAt, startedAt: row.startedAt })
    byAccount.set(row.accountId, list)
  }
  return byAccount
}

export async function forgetOldStops(db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  await db.delete(dateStops).where(lt(dateStops.stoppedAt, new Date(now.getTime() - KEEP_STOPS_DAYS * 86_400_000)))
}
