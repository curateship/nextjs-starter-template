import { and, asc, eq } from "drizzle-orm"

import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { directoryListingReports } from "@/server/directory/schema"

/**
 * Reports that a place hasn't closed (task city-tracker/01, Part 8). They are
 * in the Reports row like every other, and at the top of Needs you, because a
 * page that says a business has closed stays up until an admin decides.
 */

export type PlaceReport = { id: string; note: string; reporterEmail: string; createdAt: Date }

const waiting = (workspaceId: string, placeId: string) =>
  and(
    eq(directoryListingReports.workspaceId, workspaceId),
    eq(directoryListingReports.trackerPlaceId, placeId),
    eq(directoryListingReports.reason, "not_closed"),
    eq(directoryListingReports.status, "open")
  )

export function openPlaceReports(workspaceId: string, placeId: string, database: CustomShellDb = db): Promise<PlaceReport[]> {
  return database
    .select({
      id: directoryListingReports.id,
      note: directoryListingReports.note,
      reporterEmail: directoryListingReports.reporterEmail,
      createdAt: directoryListingReports.createdAt,
    })
    .from(directoryListingReports)
    .where(waiting(workspaceId, placeId))
    .orderBy(asc(directoryListingReports.createdAt))
}

export async function closePlaceReports(
  workspaceId: string,
  placeId: string,
  decision: "fixed" | "dismissed",
  adminId: string,
  database: CustomShellDb = db
): Promise<void> {
  const at = now()
  await database
    .update(directoryListingReports)
    .set({ status: decision, closedAt: at, closedByUserId: adminId, updatedAt: at })
    .where(waiting(workspaceId, placeId))
}
