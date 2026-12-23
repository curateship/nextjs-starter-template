import { and, eq } from "drizzle-orm"

import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { dateMatches, dateProfiles } from "@/server/tinder/schema"

import { memberIsOwner, type DatingMember } from "./members"

/**
 * A card or a chat the browser named, once it is proved to be the member's on
 * this site, or a refusal. Another member's is refused in the same words as
 * one that was deleted, so the answer never says that it exists. An app is
 * `ownApp` in `accounts.ts`, and a phone `ownPhone` in `src/server/phone/link.ts`.
 */

export async function ownCard(member: DatingMember, profileId: string, db: CustomShellDb = defaultDb): Promise<typeof dateProfiles.$inferSelect> {
  const [card] = await db
    .select()
    .from(dateProfiles)
    .where(and(eq(dateProfiles.id, profileId), memberIsOwner(dateProfiles, member)))
    .limit(1)
  if (!card) throw new Error("That card is gone.")
  return card
}

export async function ownMatch(member: DatingMember, matchId: string, db: CustomShellDb = defaultDb): Promise<typeof dateMatches.$inferSelect> {
  const [match] = await db
    .select()
    .from(dateMatches)
    .where(and(eq(dateMatches.id, matchId), memberIsOwner(dateMatches, member)))
    .limit(1)
  if (!match) throw new Error("That match is gone.")
  return match
}
