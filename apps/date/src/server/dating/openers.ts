import { and, eq, inArray, isNotNull } from "drizzle-orm"

import type { OpenerTally } from "@/lib/dating/opener-lean"
import type { OpenerStyle } from "@/lib/dating/options"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { dateMatches, dateMessages } from "@/server/tinder/schema"

import { memberIsOwner, type DatingMember } from "./members"
import { dateAccounts } from "./schema"

/**
 * Which kinds of first message get answers: counted for the Openers widget,
 * and read by the AI before it writes one (`openerLean`).
 */

export type { OpenerTally }

/** An opener counts as answered when a message of theirs came within this long. */
const OPENER_REPLY_WITHIN_MS = 3 * 86_400_000

/** The same count over every app of the member's: one person's openers. */
export async function memberOpenerTally(member: DatingMember, db: CustomShellDb): Promise<OpenerTally[]> {
  const accounts = await db.select({ id: dateAccounts.id }).from(dateAccounts).where(memberIsOwner(dateAccounts, member))
  return openerTally(accounts.map((account) => account.id), db)
}

/** Which kinds of first message got an answer within three days. Sample chats are left out. */
export async function openerTally(accountIds: string[], db: CustomShellDb = defaultDb): Promise<OpenerTally[]> {
  const openers = await db
    .select({ matchId: dateMessages.matchId, style: dateMessages.openerStyle, position: dateMessages.position, sentAt: dateMessages.sentAt })
    .from(dateMessages)
    .innerJoin(dateMatches, eq(dateMatches.id, dateMessages.matchId))
    .where(
      and(
        inArray(dateMatches.accountId, accountIds),
        eq(dateMatches.sample, false),
        eq(dateMessages.direction, "out"),
        eq(dateMessages.status, "sent"),
        isNotNull(dateMessages.openerStyle)
      )
    )
  if (!openers.length) return []
  const answers = await db
    .select({ matchId: dateMessages.matchId, position: dateMessages.position, at: dateMessages.createdAt })
    .from(dateMessages)
    .where(and(inArray(dateMessages.matchId, [...new Set(openers.map((row) => row.matchId))]), eq(dateMessages.direction, "in")))
  const tally = new Map<OpenerStyle, OpenerTally>()
  for (const opener of openers) {
    const style = opener.style as OpenerStyle
    const row = tally.get(style) ?? { style, sent: 0, replied: 0 }
    row.sent += 1
    const sent = opener.sentAt?.getTime() ?? 0
    if (answers.some((answer) => answer.matchId === opener.matchId && answer.position > opener.position && answer.at.getTime() - sent <= OPENER_REPLY_WITHIN_MS)) {
      row.replied += 1
    }
    tally.set(style, row)
  }
  return [...tally.values()].sort((a, b) => b.sent - a.sent)
}
