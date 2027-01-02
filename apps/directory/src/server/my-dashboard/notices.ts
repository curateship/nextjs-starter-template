import { and, eq, inArray, isNotNull, isNull, or, sql } from "drizzle-orm"

import { now, uuid } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { directoryClaims } from "@/server/directory/schema"
import { directoryNoticeLinks } from "@/server/my-dashboard/schema"
import { publishNotificationCreated } from "@/server/notifications/events"
import { customShellNotifications, customShellUsers } from "@/server/schema"

/** Who a notice is for: an account, or whoever confirmed this email on the site. */
export type NoticeTo = { userId: string | null } | { email: string } | { ownerOfListing: string }

async function whoReads(siteId: string, to: NoticeTo, database: CustomShellDb): Promise<string | null> {
  if ("userId" in to) return to.userId
  if ("ownerOfListing" in to) {
    const [owner] = await database
      .select({ id: directoryClaims.userId })
      .from(directoryClaims)
      .where(
        and(
          eq(directoryClaims.listingId, to.ownerOfListing),
          eq(directoryClaims.workspaceId, siteId),
          eq(directoryClaims.status, "approved")
        )
      )
      .limit(1)
    return owner?.id ?? null
  }
  const [account] = await database
    .select({ id: customShellUsers.id })
    .from(customShellUsers)
    .where(
      and(
        eq(sql`lower(${customShellUsers.email})`, to.email.trim().toLowerCase()),
        isNotNull(customShellUsers.emailVerifiedAt),
        // An admin's account belongs to no site.
        or(eq(customShellUsers.siteId, siteId), isNull(customShellUsers.siteId))
      )
    )
    // The site's own account before an admin's with the same address.
    .orderBy(sql`${customShellUsers.siteId} is null`)
    .limit(1)
  return account?.id ?? null
}

/**
 * One notice in the bell, beside the email about the same thing and never in
 * place of it (task directory/52, Part 6).
 *
 * - **Somebody with no account** gets no notice, and nothing says so: the
 *   email is how they hear.
 * - **It never throws.** What it is about is saved already.
 * - **It names the record and never the visitor.** A message keeps its
 *   sender's name for 30 days and an application for 90, and a notice has no
 *   such clock.
 */
export async function ringBell(
  notice: { siteId: string; to: NoticeTo; text: string; href: `/${string}` },
  database: CustomShellDb = db
): Promise<void> {
  try {
    const userId = await whoReads(notice.siteId, notice.to, database)
    if (!userId) return
    const id = uuid()
    await database.transaction(async (tx) => {
      await tx.insert(customShellNotifications).values({
        id,
        recipientUserId: userId,
        type: "app_activity",
        message: notice.text,
        createdAt: now(),
      })
      await tx.insert(directoryNoticeLinks).values({ noticeId: id, href: notice.href })
      await publishNotificationCreated(userId, tx)
    })
  } catch (error) {
    console.warn(`[directory] a bell notice was not written: ${error instanceof Error ? error.message : String(error)}`)
  }
}

/** Where each of this person's own notices goes, by notice. */
export async function noticeLinks(userId: string, ids: string[], database: CustomShellDb = db): Promise<Record<string, string>> {
  if (!ids.length) return {}
  const rows = await database
    .select({ id: directoryNoticeLinks.noticeId, href: directoryNoticeLinks.href })
    .from(directoryNoticeLinks)
    .innerJoin(customShellNotifications, eq(customShellNotifications.id, directoryNoticeLinks.noticeId))
    .where(and(inArray(directoryNoticeLinks.noticeId, ids), eq(customShellNotifications.recipientUserId, userId)))
  return Object.fromEntries(rows.map((row) => [row.id, row.href]))
}
