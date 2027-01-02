import { and, desc, eq, exists, inArray, isNull } from "drizzle-orm"

import { OWNER_REPORT_REASONS, type OwnerReport, type OwnerReportReason } from "@/lib/my-dashboard/desk"
import { CANNOT_SAY_CLOSED, REPORT_GONE } from "@/lib/my-dashboard/sentences"
import { now, uuid } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { directoryClaims, directoryListingReports, directoryListings } from "@/server/directory/schema"

/**
 * What an owner has to do with reports about their listing (task directory/52,
 * Parts 22 and 35). A visitor's report of wrong hours or wrong contact details
 * shows to them as well as to the admin, and they can say the place has
 * closed, which is a report of their own. None of it changes the page, and
 * none of it emails anybody.
 */

/** The visitor reports on these listings that their owner can put right, newest first. */
export async function reportsForOwner(listingIds: string[], database: CustomShellDb = db): Promise<OwnerReport[]> {
  if (!listingIds.length) return []
  const rows = await database
    .select({
      id: directoryListingReports.id,
      listingId: directoryListingReports.listingId,
      reason: directoryListingReports.reason,
      note: directoryListingReports.note,
      at: directoryListingReports.createdAt,
    })
    .from(directoryListingReports)
    .where(
      and(
        inArray(directoryListingReports.listingId, listingIds),
        inArray(directoryListingReports.reason, [...OWNER_REPORT_REASONS]),
        eq(directoryListingReports.status, "open"),
        isNull(directoryListingReports.ownerSaysRightAt)
      )
    )
    .orderBy(desc(directoryListingReports.createdAt))
    .limit(100)
  return rows.map((row) => ({ ...row, listingId: row.listingId ?? "", reason: row.reason as OwnerReportReason }))
}

/** This account looks after the listing a report is about. */
const ownsReported = (userId: string, database: CustomShellDb) =>
  exists(
    database
      .select({ id: directoryClaims.id })
      .from(directoryClaims)
      .where(
        and(
          eq(directoryClaims.listingId, directoryListingReports.listingId),
          eq(directoryClaims.userId, userId),
          eq(directoryClaims.status, "approved")
        )
      )
  )

/** "The page is right": the report leaves the owner's list and stays open for the admin, with that said on it. */
export async function sayPageIsRight(userId: string, reportId: string, database: CustomShellDb = db): Promise<void> {
  const [said] = await database
    .update(directoryListingReports)
    .set({ ownerSaysRightAt: now(), updatedAt: now() })
    .where(
      and(
        eq(directoryListingReports.id, reportId),
        eq(directoryListingReports.status, "open"),
        inArray(directoryListingReports.reason, [...OWNER_REPORT_REASONS]),
        ownsReported(userId, database)
      )
    )
    .returning({ id: directoryListingReports.id })
  if (!said) throw new Error(REPORT_GONE)
}

/** Of these listings, the ones whose owner has said they closed and the admin has not answered. */
export async function saidClosed(listingIds: string[], database: CustomShellDb = db): Promise<string[]> {
  if (!listingIds.length) return []
  const rows = await database
    .select({ listingId: directoryListingReports.listingId })
    .from(directoryListingReports)
    .where(
      and(
        inArray(directoryListingReports.listingId, listingIds),
        eq(directoryListingReports.fromOwner, true),
        eq(directoryListingReports.status, "open")
      )
    )
  return rows.flatMap((row) => row.listingId ?? [])
}

/** "We've closed for good", sent by the listing's owner. The admin still decides, and asking twice is one report. */
export async function sayListingClosed(userId: string, listingId: string, database: CustomShellDb = db): Promise<void> {
  const [listing] = await database
    .select({ workspaceId: directoryListings.workspaceId, status: directoryListings.status, email: directoryClaims.contactEmail })
    .from(directoryClaims)
    .innerJoin(directoryListings, eq(directoryListings.id, directoryClaims.listingId))
    .where(and(eq(directoryClaims.userId, userId), eq(directoryClaims.listingId, listingId), eq(directoryClaims.status, "approved")))
    .limit(1)
  if (!listing) throw new Error("You do not look after that listing.")
  if (listing.status !== "published") throw new Error(CANNOT_SAY_CLOSED)
  const at = now()
  await database
    .insert(directoryListingReports)
    .values({
      id: uuid(),
      workspaceId: listing.workspaceId,
      listingId,
      reason: "closed",
      reporterEmail: listing.email,
      fromOwner: true,
      status: "open",
      createdAt: at,
      updatedAt: at,
    })
    .onConflictDoNothing()
}

/** The owner takes it back while the admin has not answered. */
export async function takeBackClosed(userId: string, listingId: string, database: CustomShellDb = db): Promise<void> {
  const [gone] = await database
    .delete(directoryListingReports)
    .where(
      and(
        eq(directoryListingReports.listingId, listingId),
        eq(directoryListingReports.fromOwner, true),
        eq(directoryListingReports.status, "open"),
        ownsReported(userId, database)
      )
    )
    .returning({ id: directoryListingReports.id })
  if (!gone) throw new Error(REPORT_GONE)
}
