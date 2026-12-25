import { and, desc, eq, getTableColumns, isNotNull, ne, or, sql } from "drizzle-orm"

import { isLike, isRepeat, passedForAge, plainName, type CardFlag } from "@/lib/dating/options"
import type { CustomShellDb } from "@/server/db"
import { hashDistance, SAME_FACE_BITS } from "@/server/phone/pictures"

import { dateMatches, dateProfiles, type SeenOutcome } from "./schema"

/**
 * The same person coming round again on the same app (part 5 of
 * "features/14"). What the last swipe on them came to decides, so no AI is
 * paid twice: passed is passed again, always; liked with no match is liked
 * again; somebody matched before is the member's to decide (Tyler, 25 Dec
 * 2026). `scoreCard` writes it on the card as a flag, and `decideSwipe`
 * follows that.
 */

/** Flags of a rule that costs nothing. It looks at the person afresh each time, so its pass is not the member's. */
const FREE_RULES: readonly CardFlag[] = ["known_person", "mutual_friends", "passed_elsewhere"]

type EarlierCard = typeof dateProfiles.$inferSelect

function passedByARule(card: EarlierCard): boolean {
  return card.swipe === "pass" && card.swipedBy === "ai" && (passedForAge(card) || card.aiFlags.some((flag) => FREE_RULES.includes(flag)))
}

/** The same card, or the same name and face at the same age or a year on. */
function isSamePerson(card: { name: string; age: number | null; faceHash: string; fingerprint: string }, other: EarlierCard): boolean {
  if (other.fingerprint === card.fingerprint) return true
  const sameAge = other.age === card.age || (other.age !== null && card.age === other.age + 1)
  return sameAge && plainName(other.name) === plainName(card.name) && card.faceHash !== "" && other.faceHash !== "" && hashDistance(other.faceHash, card.faceHash) <= SAME_FACE_BITS
}

/**
 * What came of this person here before, or null for somebody new.
 * `ruledOut` says a free rule passes this card as well, so a pass that rule
 * made still stands. A repeat names the first card, the one that was decided.
 */
export async function swipedBefore(
  accountId: string,
  card: { name: string; age: number | null; faceHash: string; fingerprint: string },
  ruledOut: boolean,
  db: CustomShellDb
): Promise<{ id: string; outcome: SeenOutcome; at: Date } | null> {
  const rows = await db
    .select({ card: getTableColumns(dateProfiles), matchedAt: dateMatches.matchedAt, messages: sql<number>`coalesce(${dateMatches.messagesFromThem} + ${dateMatches.messagesFromUs}, 0)::int` })
    .from(dateProfiles)
    .leftJoin(dateMatches, eq(dateMatches.profileId, dateProfiles.id))
    .where(
      and(
        eq(dateProfiles.accountId, accountId),
        eq(dateProfiles.sample, false),
        or(ne(dateProfiles.swipe, "none"), isNotNull(dateMatches.id)),
        or(eq(dateProfiles.fingerprint, card.fingerprint), sql`lower(trim(${dateProfiles.name})) = ${card.name.trim().toLowerCase()}`)
      )
    )
    .orderBy(desc(sql`coalesce(${dateProfiles.swipedAt}, ${dateProfiles.readAt})`))
  const same = rows.filter((row) => isSamePerson(card, row.card))
  for (const { card: last, matchedAt, messages } of same) {
    if (matchedAt) return { id: last.id, outcome: messages > 0 ? "chatted" : "matched", at: matchedAt }
    const outcome: SeenOutcome = isLike(last.swipe) ? "liked" : "passed"
    const first = (isRepeat(last) && last.swipedBefore === outcome && same.find((row) => row.card.id === last.swipedBeforeId)?.card) || last
    // The member said it was the wrong call, so the AI reads them as new.
    if (last.wrongCallAt || first.wrongCallAt) return null
    if (passedByARule(first) && !ruledOut) continue
    return { id: first.id, outcome, at: first.swipedAt ?? first.readAt }
  }
  return null
}
