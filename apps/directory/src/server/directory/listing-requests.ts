import { and, eq, ilike, isNull, or, sql } from "drizzle-orm"
import { unionAll } from "drizzle-orm/pg-core"

import { LISTING_REQUEST_KINDS, type ListingNeed, type ListingRequestKind } from "@/lib/directory/listing-requests"
import type { ReportKind, ReportReason } from "@/lib/directory/report-reasons"
import type { RequestSort } from "@/lib/directory/request-sort"
import type { DuplicateMatch } from "@/lib/directory/submission-duplicates"
import { db, type CustomShellDb } from "@/server/db"
import { type ClaimSummary, type EditRequestSummary, listClaims, listEditRequests } from "@/server/directory/claims"
import { directoryOwnerQuestions } from "@/server/my-dashboard/schema"
import { listQuestions, type QuestionSummary } from "@/server/my-dashboard/owner-questions"
import { listReports, type ProblemReportSummary, reportSubjects } from "@/server/directory/reports"
import { requestOrder } from "@/server/directory/request-order"
import {
  directoryClaims,
  directoryListingReports,
  directoryListings,
  directoryOwnerEditRequests,
  directorySubmissions,
} from "@/server/directory/schema"
import { listingTitlesFor, listSubmissions, possibleDuplicatesFor, type SubmissionSummary } from "@/server/directory/submissions"
import { listPromotionRequests, type PromotionRequest } from "@/server/promotions/owner-requests"
import { promotionRequests } from "@/server/promotions/schema"
import { customShellUsers } from "@/server/schema"

/**
 * Everything on the Listings dashboard that waits for an admin: submissions,
 * claims, owner changes, deals from owners, reports and owners' questions, as
 * one list on Needs you, and each of them read by its id (Tyler, 31 Dec 2026: "That should be
 * moved into a tab in the middle panel"). Every read is the site's own.
 */

/** A submission with the listing it became and the listings it looks like. */
export type SubmissionRow = SubmissionSummary & {
  listing: { id: string; title: string } | null
  duplicates: DuplicateMatch[]
}

export async function submissionRows(
  workspaceId: string,
  options: Parameters<typeof listSubmissions>[1],
  database: CustomShellDb = db
): Promise<{ submissions: SubmissionRow[]; total: number }> {
  const { submissions, total } = await listSubmissions(workspaceId, options, database)
  const [titles, duplicates] = await Promise.all([
    listingTitlesFor(workspaceId, submissions.flatMap((row) => row.listingId ?? []), database),
    // Only one still waiting: one already answered looks like the listing it became.
    possibleDuplicatesFor(workspaceId, submissions.filter((row) => row.status === "pending_review"), database),
  ])
  return {
    submissions: submissions.map((row) => {
      const listing = row.listingId ? titles.get(row.listingId) : undefined
      return {
        ...row,
        listing: row.listingId && listing ? { id: row.listingId, title: listing.title } : null,
        duplicates: duplicates.get(row.id) ?? [],
      }
    }),
    total,
  }
}

/** The columns every kind gives the one list. */
function needColumns(row: Record<"id" | "name" | "image" | "sender" | "at", unknown> & { kind: ListingRequestKind; change?: unknown; about?: unknown; reason?: unknown }) {
  return {
    id: sql<string>`${row.id}`.as("need_id"),
    kind: sql<ListingRequestKind>`${sql.raw(`'${row.kind}'`)}::text`.as("need_kind"),
    name: sql<string>`${row.name}`.as("need_name"),
    image: sql<string>`${row.image}`.as("need_image"),
    from: sql<string>`${row.sender}`.as("need_from"),
    change: sql<boolean>`${row.change ?? sql`false`}`.as("need_change"),
    about: sql<ReportKind | null>`${row.about ?? sql`null`}::text`.as("need_about"),
    reason: sql<ReportReason | null>`${row.reason ?? sql`null`}::text`.as("need_reason"),
    at: sql<Date>`${row.at}`.mapWith(directoryClaims.createdAt).as("need_at"),
  }
}

const accountName = sql`coalesce(nullif(${customShellUsers.name}, ''), ${customShellUsers.email}, '')`

/** One page of what waits, every kind together, the longest wait first unless asked otherwise. */
export async function listingNeeds(
  workspaceId: string,
  options: { search?: string; limit?: number; offset?: number } & RequestSort = {},
  database: CustomShellDb = db
): Promise<{ needs: ListingNeed[]; total: number }> {
  const subject = reportSubjects(workspaceId, database)
  const needs = unionAll(
    database
      .select(
        needColumns({
          kind: "submissions",
          id: directorySubmissions.id,
          name: directorySubmissions.businessName,
          image: sql`''::text`,
          sender: directorySubmissions.contactEmail,
          at: sql`coalesce(${directorySubmissions.verifiedAt}, ${directorySubmissions.createdAt})`,
        })
      )
      .from(directorySubmissions)
      .where(and(eq(directorySubmissions.workspaceId, workspaceId), eq(directorySubmissions.status, "pending_review"))),
    database
      .select(
        needColumns({
          kind: "claims",
          id: directoryClaims.id,
          name: directoryListings.title,
          image: directoryListings.featuredImage,
          sender: directoryClaims.claimantName,
          at: directoryClaims.createdAt,
        })
      )
      .from(directoryClaims)
      .innerJoin(directoryListings, eq(directoryListings.id, directoryClaims.listingId))
      .where(and(eq(directoryClaims.workspaceId, workspaceId), eq(directoryClaims.status, "pending_review"))),
    database
      .select(
        needColumns({
          kind: "changes",
          id: directoryOwnerEditRequests.id,
          name: directoryListings.title,
          image: directoryListings.featuredImage,
          sender: accountName,
          at: directoryOwnerEditRequests.createdAt,
        })
      )
      .from(directoryOwnerEditRequests)
      .innerJoin(directoryListings, eq(directoryListings.id, directoryOwnerEditRequests.listingId))
      .innerJoin(directoryClaims, eq(directoryClaims.id, directoryOwnerEditRequests.claimId))
      .innerJoin(customShellUsers, eq(customShellUsers.id, directoryClaims.userId))
      .where(and(eq(directoryOwnerEditRequests.workspaceId, workspaceId), eq(directoryOwnerEditRequests.status, "pending"))),
    database
      .select(
        needColumns({
          kind: "dealRequests",
          id: promotionRequests.id,
          name: promotionRequests.title,
          image: sql`coalesce(nullif(${promotionRequests.coverImage}, ''), ${directoryListings.featuredImage})`,
          sender: accountName,
          change: sql`${promotionRequests.kind} = 'change'`,
          at: promotionRequests.createdAt,
        })
      )
      .from(promotionRequests)
      .innerJoin(directoryListings, eq(directoryListings.id, promotionRequests.listingId))
      .leftJoin(customShellUsers, eq(customShellUsers.id, promotionRequests.ownerUserId))
      .where(and(eq(promotionRequests.workspaceId, workspaceId), eq(promotionRequests.status, "pending"))),
    database
      .select(
        needColumns({
          kind: "reports",
          id: directoryListingReports.id,
          name: subject.title,
          image: subject.image,
          sender: sql`''::text`,
          about: subject.kind,
          reason: directoryListingReports.reason,
          at: directoryListingReports.createdAt,
        })
      )
      .from(directoryListingReports)
      .innerJoin(subject, eq(subject.id, directoryListingReports.id))
      .where(and(eq(directoryListingReports.workspaceId, workspaceId), eq(directoryListingReports.status, "open"))),
    database
      .select(
        needColumns({
          kind: "questions",
          id: directoryOwnerQuestions.id,
          name: directoryListings.title,
          image: directoryListings.featuredImage,
          sender: accountName,
          at: directoryOwnerQuestions.createdAt,
        })
      )
      .from(directoryOwnerQuestions)
      .innerJoin(directoryListings, eq(directoryListings.id, directoryOwnerQuestions.listingId))
      .innerJoin(customShellUsers, eq(customShellUsers.id, directoryOwnerQuestions.userId))
      .where(and(eq(directoryOwnerQuestions.workspaceId, workspaceId), isNull(directoryOwnerQuestions.answeredAt)))
  ).as("needs")

  const pattern = options.search?.trim() ? `%${options.search.trim()}%` : null
  const where = pattern ? or(ilike(needs.name, pattern), ilike(needs.from, pattern)) : undefined
  const [rows, [countRow]] = await Promise.all([
    database
      .select()
      .from(needs)
      .where(where)
      .orderBy(...requestOrder({ direction: "asc", ...options }, needs))
      .limit(Math.min(Math.max(options.limit ?? 50, 1), 200))
      .offset(Math.max(options.offset ?? 0, 0)),
    database.select({ total: sql<number>`count(*)::int` }).from(needs).where(where),
  ])
  return {
    needs: rows.map(({ about, reason, at, ...row }) => ({
      ...row,
      report: about && reason ? { about, reason } : null,
      waitingSince: at,
    })),
    total: countRow?.total ?? 0,
  }
}

/**
 * One request by its id, whatever its status, or null when it isn't this
 * site's or is gone. With no kind, as a link into Needs you has none, every
 * kind is looked through.
 */
export async function listingRequest(
  workspaceId: string,
  id: string,
  kind?: ListingRequestKind,
  database: CustomShellDb = db
): Promise<ListingRequest | null> {
  const one = { id, limit: 1 }
  const read: { [Kind in ListingRequestKind]: () => Promise<ListingRequest[]> } = {
    submissions: async () => (await submissionRows(workspaceId, one, database)).submissions.map((row) => ({ kind: "submissions", row })),
    claims: async () => (await listClaims(workspaceId, one, database)).claims.map((row) => ({ kind: "claims", row })),
    changes: async () => (await listEditRequests(workspaceId, one, database)).requests.map((row) => ({ kind: "changes", row })),
    dealRequests: async () => (await listPromotionRequests(workspaceId, one, database)).requests.map((row) => ({ kind: "dealRequests", row })),
    reports: async () => (await listReports(workspaceId, one, database)).reports.map((row) => ({ kind: "reports", row })),
    questions: async () => (await listQuestions(workspaceId, one, database)).questions.map((row) => ({ kind: "questions", row })),
  }
  const found = await Promise.all((kind ? [kind] : LISTING_REQUEST_KINDS).map((each) => read[each]()))
  return found.flat()[0] ?? null
}

/** One request with everything its record shows. */
export type ListingRequest =
  | { kind: "submissions"; row: SubmissionRow }
  | { kind: "claims"; row: ClaimSummary }
  | { kind: "changes"; row: EditRequestSummary }
  | { kind: "dealRequests"; row: PromotionRequest }
  | { kind: "reports"; row: ProblemReportSummary }
  | { kind: "questions"; row: QuestionSummary }
