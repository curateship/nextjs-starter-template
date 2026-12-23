import { and, eq, inArray, or } from "drizzle-orm"

import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { dateProfiles, dateSamePeople } from "@/server/tinder/schema"

import { memberIsOwner, type DatingMember } from "./members"
import { ownCard } from "./owned"

/**
 * The same person on two apps (Tyler, 23 Dec 2026: "One row after you
 * confirm"). Date only notices: a card whose name and first photo match one
 * on another app names that card (`seenElsewhere` in
 * `src/server/tinder/store.ts`). The member says whether they are the same,
 * and nothing here is ever answered for them.
 */

/** A pair is kept once, the smaller id first. */
export function pairOf(a: string, b: string): { profileA: string; profileB: string } {
  return a < b ? { profileA: a, profileB: b } : { profileA: b, profileB: a }
}

/** Every pair the member said is one person, for the list. */
export async function samePairs(member: DatingMember, db: CustomShellDb = defaultDb): Promise<Array<[string, string]>> {
  const rows = await db
    .select({ a: dateSamePeople.profileA, b: dateSamePeople.profileB })
    .from(dateSamePeople)
    .where(and(memberIsOwner(dateSamePeople, member), eq(dateSamePeople.same, true)))
  return rows.map((row) => [row.a, row.b])
}

/** The person's cards on the other apps, once the member joined them: not this one, and none when they are not joined. */
export async function samePersonCards(profileId: string, db: CustomShellDb = defaultDb): Promise<string[]> {
  const found = new Set([profileId])
  let edge = [profileId]
  while (edge.length) {
    const rows = await db
      .select({ a: dateSamePeople.profileA, b: dateSamePeople.profileB })
      .from(dateSamePeople)
      .where(and(eq(dateSamePeople.same, true), or(inArray(dateSamePeople.profileA, edge), inArray(dateSamePeople.profileB, edge))))
    edge = [...new Set(rows.flatMap((row) => [row.a, row.b]))].filter((id) => !found.has(id))
    for (const id of edge) found.add(id)
  }
  found.delete(profileId)
  return [...found]
}

/**
 * The member's answer to "is this the same person?" on a card met on another
 * app. Same joins the two into one lead. Not the same drops the mark for
 * good, and the pass it forced: the AI's own score decides the card again.
 */
export async function answerSamePerson(member: DatingMember, profileId: string, same: boolean, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const card = await ownCard(member, profileId, db)
  if (!card.seenOnProfileId) throw new Error(`${card.name}'s card on the other app is gone, so there is nothing to answer.`)
  const other = await ownCard(member, card.seenOnProfileId, db)
  if (other.accountId === card.accountId) throw new Error("Those two cards are on the same app.")
  await db.transaction(async (tx) => {
    await tx
      .insert(dateSamePeople)
      .values({ ...pairOf(card.id, other.id), userId: member.userId, workspaceId: member.workspaceId, same, createdAt: now })
      .onConflictDoUpdate({ target: [dateSamePeople.profileA, dateSamePeople.profileB], set: { same, createdAt: now } })
    if (same) return
    await tx
      .update(dateProfiles)
      .set({
        seenOnAccountId: null,
        seenOnProfileId: null,
        seenOnOutcome: null,
        aiFlags: card.aiFlags.filter((flag) => flag !== "passed_elsewhere"),
        updatedAt: now,
      })
      .where(eq(dateProfiles.id, card.id))
  })
}

/** Separate them: a joined person is one row per app again, and the question is back on the card that asked it. */
export async function separatePerson(member: DatingMember, profileId: string, db: CustomShellDb = defaultDb): Promise<void> {
  const card = await ownCard(member, profileId, db)
  const cards = [card.id, ...(await samePersonCards(card.id, db))]
  if (cards.length < 2) throw new Error(`${card.name} is not joined to anyone.`)
  await db.delete(dateSamePeople).where(and(memberIsOwner(dateSamePeople, member), eq(dateSamePeople.same, true), inArray(dateSamePeople.profileA, cards)))
}
