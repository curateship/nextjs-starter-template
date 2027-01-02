import { and, eq } from "drizzle-orm"

import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { directoryMemberChoices } from "@/server/my-dashboard/schema"
import { listingFollows } from "@/server/promotions/schema"

export type MemberChoices = { nameOnLists: boolean; followMail: boolean }

export const DEFAULT_MEMBER_CHOICES: MemberChoices = { nameOnLists: false, followMail: true }

/** What this member chose on this site. Somebody who never touched either gets the defaults. */
export async function memberChoices(siteId: string, userId: string, database: CustomShellDb = db): Promise<MemberChoices> {
  const [row] = await database
    .select({ nameOnLists: directoryMemberChoices.nameOnLists, followMail: directoryMemberChoices.followMail })
    .from(directoryMemberChoices)
    .where(and(eq(directoryMemberChoices.workspaceId, siteId), eq(directoryMemberChoices.userId, userId)))
    .limit(1)
  return row ?? DEFAULT_MEMBER_CHOICES
}

/**
 * Saves one or both. Emails about followed places that come back on start
 * from this moment: nobody is sent the deals they chose not to hear about.
 */
export async function saveMemberChoices(
  siteId: string,
  userId: string,
  change: Partial<MemberChoices>,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<void> {
  await database.transaction(async (tx) => {
    const was = await memberChoices(siteId, userId, tx)
    await tx
      .insert(directoryMemberChoices)
      .values({ workspaceId: siteId, userId, ...DEFAULT_MEMBER_CHOICES, ...change })
      .onConflictDoUpdate({
        target: [directoryMemberChoices.workspaceId, directoryMemberChoices.userId],
        set: { ...was, ...change },
      })
    if (change.followMail && !was.followMail) {
      await tx
        .update(listingFollows)
        .set({ toldThrough: at })
        .where(and(eq(listingFollows.workspaceId, siteId), eq(listingFollows.userId, userId)))
    }
  })
}
