import { and, eq, type AnyColumn } from "drizzle-orm"

import type { PauseOf } from "@/lib/dating/options"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

import { dateAccounts, dateMembers } from "./schema"

/**
 * The member the Dating dashboard belongs to: one person on one site. There is
 * one dashboard for every app they set up (Tyler, 23 Dec 2026), so nothing is
 * "open" for them on the server. Every server function starts here, and then
 * proves for itself that the app, card, chat or phone it was given is this
 * member's on this site (`accounts.ts`, `owned.ts`).
 */
export type DatingMember = { userId: string; workspaceId: string }

/** The member signed in on this request's site. */
export async function requestMember(userId: string): Promise<DatingMember> {
  return { userId, workspaceId: await workspaceIdForRequest(userId) }
}

/** A record that is this member's on this site, for a query on any of Date's tables. */
export function memberIsOwner(table: { userId: AnyColumn; workspaceId: AnyColumn }, member: DatingMember) {
  return and(eq(table.userId, member.userId), eq(table.workspaceId, member.workspaceId))
}

/** The member's own row, for a query on `date_members`. */
export function memberIs(member: DatingMember) {
  return memberIsOwner(dateMembers, member)
}

/** Ties an app's account to its member's row, for a join. */
export const accountsMember = and(eq(dateMembers.userId, dateAccounts.userId), eq(dateMembers.workspaceId, dateAccounts.workspaceId))

/** When Pause everything was clicked, or null while it is off, and the day it ends by itself, or "" for until Resume. */
export async function everythingPaused(member: DatingMember, db: CustomShellDb = defaultDb): Promise<{ at: Date | null; until: string }> {
  const [row] = await db.select({ at: dateMembers.pausedAt, until: dateMembers.pausedUntil }).from(dateMembers).where(memberIs(member)).limit(1)
  return row ?? { at: null, until: "" }
}

/**
 * What pauses one app now: everything, the app by itself, or nothing. The one
 * place both pauses are read together, so swiping, walks and the AI never
 * disagree about it.
 */
export async function pauseOn(accountId: string, db: CustomShellDb = defaultDb): Promise<PauseOf | null> {
  const [row] = await db
    .select({ app: dateAccounts.app, pausedAt: dateAccounts.pausedAt, everything: dateMembers.pausedAt })
    .from(dateAccounts)
    .leftJoin(dateMembers, accountsMember)
    .where(eq(dateAccounts.id, accountId))
    .limit(1)
  if (!row) return null
  if (row.everything) return "everything"
  return row.pausedAt ? row.app : null
}
