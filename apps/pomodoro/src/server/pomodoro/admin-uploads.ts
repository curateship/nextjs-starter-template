import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  inArray,
  isNotNull,
  isNull,
  or,
  sql,
  type SQL,
} from "drizzle-orm"

import { db } from "@/server/db"
import { onlyRow } from "@/server/pomodoro/admin-list-sql"
import { deleteMediaAsAdmin } from "@/server/media/library"
import { getPublicMediaUrl } from "@/server/media/storage"
import {
  clearUploadChoices,
  uploadIsShowable,
} from "@/server/pomodoro/media-uploads"
import {
  pomodoroAuditLogs,
  pomodoroGenerations,
  pomodoroMediaUploads,
  pomodoroPersonalRooms,
  pomodoroProfiles,
} from "@/server/pomodoro/schema"
import { customShellMedia, customShellUsers as users } from "@/server/schema"
import type { UploadSortColumn, UPLOAD_PURPOSE_FILTERS } from "@/lib/pomodoro/admin-lists"
import type { PomodoroUploadKind, PomodoroUploadPurpose } from "@/lib/pomodoro/media-limits"
import type { ShareState } from "@/lib/pomodoro/shared-media"
import type { UploadSharingFilter } from "@/lib/pomodoro/shared-media-reports"
import { creditHandle, shareStateOf } from "@/server/pomodoro/shared-media"

/**
 * Member uploads in the admin (admin task 06, part 3): every background and
 * sound a member uploaded or had made by AI, and deleting them. See
 * `workspace/docs/own-media-uploads.md`.
 *
 * A file is "in use" when the owner's personal room plays or shows it, or
 * their public profile has it as the banner. Those are the only three places a
 * member's own file can be chosen; a hosted room never holds one.
 */


export type AdminUploadRow = {
  mediaId: string
  userId: string
  ownerName: string
  ownerEmail: string
  name: string
  purpose: PomodoroUploadPurpose
  kind: PomodoroUploadKind
  status: string
  failureReason: string | null
  fileSize: number
  /** Made by AI rather than uploaded. */
  generated: boolean
  /** Where the file is chosen right now: "room background", "room sound", "profile banner". */
  usedAs: string[]
  /** Only a finished file has an address, the rule the member's picker follows. */
  url: string
  createdAt: Date
  /** Not shared, waiting for a first check, shared, or taken off by an admin. */
  share: ShareState
  /** Why an admin took it off sharing. */
  takenDownReason: string | null
  /** The one file on the front page. */
  featured: boolean
  /** The owner's handle while their page answers, for the file's own page. */
  handle: string | null
}

/** Each sharing filter as the rule it applies. */
const SHARING_FILTER: Record<Exclude<UploadSharingFilter, "all">, SQL> = {
  shared: and(
    eq(pomodoroMediaUploads.shared, true),
    isNull(pomodoroMediaUploads.shareWaitingSince)
  )!,
  waiting: and(
    eq(pomodoroMediaUploads.shared, true),
    isNotNull(pomodoroMediaUploads.shareWaitingSince)
  )!,
  taken_down: isNotNull(pomodoroMediaUploads.adminUnsharedAt),
}

/** The `media:<id>` a choice stores, compared in SQL against this row's file. */
const mediaReference = sql<string>`'media:' || ${pomodoroMediaUploads.mediaId}`

export async function listAdminUploads(query: {
  search: string
  purpose: (typeof UPLOAD_PURPOSE_FILTERS)[number]
  user?: string
  sharing?: UploadSharingFilter
  sort: UploadSortColumn
  direction: "asc" | "desc"
  page: number
  pageSize: number
  /** Only this row, for an open record that isn't on the page showing. */
  id?: string
}): Promise<{ rows: AdminUploadRow[]; total: number }> {
  const filters: SQL[] = []
  if (query.purpose !== "all") filters.push(eq(pomodoroMediaUploads.purpose, query.purpose))
  if (query.user) filters.push(eq(pomodoroMediaUploads.userId, query.user))
  if (query.sharing && query.sharing !== "all") filters.push(SHARING_FILTER[query.sharing])
  const search = query.search.trim()
  if (search) {
    const pattern = `%${search}%`
    const match = or(
      ilike(users.name, pattern),
      ilike(users.email, pattern),
      ilike(customShellMedia.originalName, pattern),
      ilike(pomodoroMediaUploads.name, pattern)
    )
    if (match) filters.push(match)
  }
  const where = query.id ? onlyRow(pomodoroMediaUploads.mediaId, query.id) : and(...filters)
  const order = query.direction === "asc" ? asc : desc
  // Where the file is chosen right now.
  const roomBackground = sql<boolean>`exists (
    select 1 from ${pomodoroPersonalRooms}
    where ${pomodoroPersonalRooms.userId} = ${pomodoroMediaUploads.userId}
      and ${pomodoroPersonalRooms.background} = ${mediaReference})`
  const roomSound = sql<boolean>`exists (
    select 1 from ${pomodoroPersonalRooms}
    where ${pomodoroPersonalRooms.userId} = ${pomodoroMediaUploads.userId}
      and ${pomodoroPersonalRooms.sound} = ${mediaReference})`
  const profileBanner = sql<boolean>`exists (
    select 1 from ${pomodoroProfiles}
    where ${pomodoroProfiles.userId} = ${pomodoroMediaUploads.userId}
      and ${pomodoroProfiles.bannerRef} = ${mediaReference})`
  const sortColumn = {
    file: sql`lower(coalesce(${pomodoroMediaUploads.name}, ${customShellMedia.originalName}))`,
    used: sql`(${roomBackground}::int + ${roomSound}::int + ${profileBanner}::int)`,
    // The ones waiting for an admin, then shared, taken off, and the rest.
    sharing: sql`case
      when ${SHARING_FILTER.waiting} then 0
      when ${SHARING_FILTER.shared} then 1
      when ${SHARING_FILTER.taken_down} then 2 else 3 end`,
    owner: users.name,
    size: customShellMedia.fileSize,
    created: pomodoroMediaUploads.createdAt,
  }[query.sort]

  const [rows, [totalRow]] = await Promise.all([
    db
      .select({
        mediaId: pomodoroMediaUploads.mediaId,
        userId: pomodoroMediaUploads.userId,
        ownerName: users.name,
        ownerEmail: users.email,
        // The name the member typed; an older row has only the file name.
        name: sql<string>`coalesce(${pomodoroMediaUploads.name}, ${customShellMedia.originalName})`,
        purpose: pomodoroMediaUploads.purpose,
        kind: pomodoroMediaUploads.kind,
        status: pomodoroMediaUploads.status,
        sourceMediaId: pomodoroMediaUploads.sourceMediaId,
        failureReason: pomodoroMediaUploads.failureReason,
        fileSize: customShellMedia.fileSize,
        storagePath: customShellMedia.storagePath,
        createdAt: pomodoroMediaUploads.createdAt,
        shared: pomodoroMediaUploads.shared,
        shareWaitingSince: pomodoroMediaUploads.shareWaitingSince,
        adminUnsharedAt: pomodoroMediaUploads.adminUnsharedAt,
        takenDownReason: pomodoroMediaUploads.adminUnshareReason,
        featuredAt: pomodoroMediaUploads.featuredAt,
        handle: creditHandle,
        generated: sql<boolean>`exists (
          select 1 from ${pomodoroGenerations}
          where ${pomodoroGenerations.mediaId} = ${pomodoroMediaUploads.mediaId})`,
        roomBackground,
        roomSound,
        profileBanner,
      })
      .from(pomodoroMediaUploads)
      .innerJoin(customShellMedia, eq(customShellMedia.id, pomodoroMediaUploads.mediaId))
      .innerJoin(users, eq(users.id, pomodoroMediaUploads.userId))
      .leftJoin(pomodoroProfiles, eq(pomodoroProfiles.userId, pomodoroMediaUploads.userId))
      .where(where)
      // The file's id breaks ties, so equal sizes keep one order between pages.
      .orderBy(order(sortColumn), asc(pomodoroMediaUploads.mediaId))
      .limit(query.pageSize)
      .offset((query.page - 1) * query.pageSize),
    db
      .select({ total: count() })
      .from(pomodoroMediaUploads)
      .innerJoin(customShellMedia, eq(customShellMedia.id, pomodoroMediaUploads.mediaId))
      .innerJoin(users, eq(users.id, pomodoroMediaUploads.userId))
      .where(where),
  ])

  return {
    rows: await Promise.all(
      rows.map(async ({ storagePath, sourceMediaId, roomBackground, roomSound, profileBanner, shared, shareWaitingSince, adminUnsharedAt, featuredAt, ...row }) => ({
        ...row,
        share: shareStateOf({ shared, shareWaitingSince, adminUnsharedAt }),
        featured: featuredAt !== null,
        purpose: row.purpose as PomodoroUploadPurpose,
        kind: row.kind as PomodoroUploadKind,
        usedAs: [
          roomBackground ? "room background" : null,
          roomSound ? "room sound" : null,
          profileBanner ? "profile banner" : null,
        ].filter((use): use is string => use !== null),
        url: uploadIsShowable({ status: row.status, sourceMediaId })
          ? await getPublicMediaUrl(storagePath)
          : "",
      }))
    ),
    total: totalRow?.total ?? 0,
  }
}

/**
 * Deletes member uploads, one id or many, through the shell's
 * `deleteMediaAsAdmin`. The upload row goes with the library row by the
 * cascade, and a generation that made the file keeps its record with no file.
 *
 * One transaction: the choices are cleared, the files and rows go, and one log
 * row names every id that went. A file the shell refuses to delete (one used
 * as a logo in a sent email) and an id that is not a member upload are
 * skipped.
 */
export async function deleteAdminUploads({
  mediaIds,
  actorUserId,
  resource = "member_uploads",
}: {
  mediaIds: string[]
  actorUserId: string
  /** What the log row calls them; the AI generations page passes its own. */
  resource?: string
}) {
  return db.transaction(async (tx) => {
    const found = await tx
      .select({
        id: customShellMedia.id,
        emailProtectedAt: customShellMedia.emailProtectedAt,
        sourceMediaId: pomodoroMediaUploads.sourceMediaId,
      })
      .from(pomodoroMediaUploads)
      .innerJoin(customShellMedia, eq(customShellMedia.id, pomodoroMediaUploads.mediaId))
      .where(inArray(pomodoroMediaUploads.mediaId, mediaIds))
    const deletable = found.filter((row) => !row.emailProtectedAt).map((row) => row.id)
    if (!deletable.length) return { deleted: [], skipped: mediaIds }

    await clearUploadChoices(tx, deletable)
    // The kept originals a re-trim cuts from go with their uploads.
    const sources = found
      .filter((row) => !row.emailProtectedAt && row.sourceMediaId)
      .map((row) => row.sourceMediaId as string)
    // A transaction is a database handle too; the shell's delete nests inside
    // it, so the cleared choices and the deleted rows commit together.
    await deleteMediaAsAdmin([...deletable, ...sources], tx)
    await tx
      .insert(pomodoroAuditLogs)
      .values({ actorUserId, action: "delete", resource, recordIds: deletable })
    const gone = new Set(deletable)
    return { deleted: deletable, skipped: mediaIds.filter((id) => !gone.has(id)) }
  })
}
