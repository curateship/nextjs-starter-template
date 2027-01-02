import { and, asc, desc, eq, gte, ilike, inArray, isNull, or, sql } from "drizzle-orm"

import type { RequestSort } from "@/lib/directory/request-sort"
import {
  EVENT_SUBMISSIONS_PER_HOUR,
  eventPhotoProblem,
  eventSubmissionProblems,
  submissionWhen,
  type EventSubmissionValues,
} from "@/lib/events/event-submission-fields"
import { eventHasStarted } from "@/lib/events/event-time"
import { sameEventKey } from "@/lib/events/same-event"
import { enforceRateLimit, RateLimitError } from "@/server/auth/rate-limit"
import { now, uuid } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { clearPublicDirectoryCache } from "@/server/directory/public-cache"
import { siteTimeZone } from "@/server/directory/settings"
import {
  createEvent,
  eventsBeforeChange,
  eventTitlesOnDays,
  updateEvent,
} from "@/server/events/events"
import { saveEventAndDates } from "@/server/events/repeats"
import { findEventPlace } from "@/server/events/public"
import { peopleOnLists } from "@/server/events/schedule"
import {
  eventSubmissions,
  type EventSubmissionRow,
} from "@/server/events/schema"
import {
  cleanOriginalName,
  getMediaFileType,
  storedFilename,
  validateMediaContent,
} from "@/server/media/library"
import {
  deleteFromR2,
  getPublicMediaUrl,
  uploadToR2,
} from "@/server/media/storage"
import { customShellMedia } from "@/server/schema"
import { sendDirectoryEmail } from "@/server/directory/mail"
import { ringBell } from "@/server/my-dashboard/notices"

/**
 * Events the public suggested on the Suggest an event page.
 *
 * **A suggestion is not an event.** It is a row of what somebody typed, and it
 * becomes a draft event only when an admin approves it, once, because the row
 * remembers what it became. Every read takes the site first and filters on it,
 * so a suggestion sent to alpha only ever becomes an event on alpha.
 *
 * A suggestion goes straight to the queue, with no email to confirm first.
 * Tyler chose that on 24 Sep 2026, the same as the old Directory app. What
 * keeps spam down is the hidden box a person never sees and a limit of five
 * an hour from one internet address on one site.
 */

export type EventSubmissionStatus = "pending" | "approved" | "rejected"

export const EVENT_SUBMISSION_STATUSES: EventSubmissionStatus[] = [
  "pending",
  "approved",
  "rejected",
]

export type EventSubmission = {
  id: string
  status: EventSubmissionStatus
  title: string
  startDate: string
  /** "21:00". */
  startTime: string
  endTime: string | null
  placeName: string
  placeAddress: string
  description: string
  /** Where an admin can look at the photo, or null with none. */
  photoUrl: string | null
  /** Sent by the listing's owner from the business dashboard, not the public form. */
  fromOwner: boolean
  /** The owner's listing, which is the place. Null for the public's. */
  listingId: string | null
  submitterName: string
  submitterEmail: string
  reviewedAt: Date | null
  reviewNote: string
  eventId: string | null
  /**
   * An owner's change to an event already on the site (task events/37,
   * Part 3): the event as it is now, so the window can show what the owner
   * asked for beside it. Null for a new event.
   */
  changes: {
    eventId: string
    /** What differs from what they last sent. Approving changes only these. */
    asked: AskedParts
    /** The description they last sent, which the change replaces. */
    lastDescription: string
    /**
     * Who is on the event's list, when approving moves it to a time still to
     * come, so the window can ask whether to email them. Null otherwise.
     */
    tell: { signedUp: number; waiting: number } | null
    current: {
      title: string
      slug: string
      startDate: string
      startTime: string
      endTime: string | null
      summary: string
      coverImage: string
    } | null
  } | null
  /**
   * An event already on the site with the same title on the same day, while
   * this one waits (task events/37, Part 4). A warning, never a block.
   */
  duplicateOf: { id: string; title: string; slug: string } | null
  createdAt: Date
}

/** The parts of an event an owner can change. */
export type AskedParts = { title: boolean; when: boolean; description: boolean; photo: boolean }

type SentParts = Pick<EventSubmissionRow, "title" | "startDate" | "startTime" | "endTime" | "description" | "coverImage">

/**
 * What an owner's change really asks for: where it differs from what they
 * last sent, never from the event as it is now. Their Change window opens
 * with what they last sent, so anything the admin has edited since is not
 * something the owner asked to undo (task polish/38, Part 2).
 */
function askedParts(change: SentParts, last: SentParts | undefined): AskedParts {
  return {
    title: change.title !== last?.title,
    when: change.startDate !== last?.startDate || change.startTime !== last.startTime || change.endTime !== last.endTime,
    description: change.description !== last?.description,
    photo: Boolean(change.coverImage) && change.coverImage !== last?.coverImage,
  }
}

/** What each of these events' owners last sent, by event: their own record of it, not a change to it. */
async function lastSentBy(workspaceId: string, eventIds: string[], database: CustomShellDb): Promise<Map<string, SentParts>> {
  if (!eventIds.length) return new Map()
  const rows = await database
    .select()
    .from(eventSubmissions)
    .where(
      and(
        eq(eventSubmissions.workspaceId, workspaceId),
        inArray(eventSubmissions.eventId, eventIds),
        eq(eventSubmissions.fromOwner, true),
        isNull(eventSubmissions.changesEventId)
      )
    )
  return new Map(rows.flatMap((row) => (row.eventId ? [[row.eventId, row] as const] : [])))
}

/** "21:00:00" from the database as "21:00". */
function clock(value: string | null): string | null {
  return value ? value.slice(0, 5) : null
}

export async function toSubmission(
  row: EventSubmissionRow
): Promise<EventSubmission> {
  return {
    id: row.id,
    // The table's own check allows these three and nothing else.
    status: row.status as EventSubmissionStatus,
    title: row.title,
    startDate: row.startDate,
    startTime: clock(row.startTime) ?? "",
    endTime: clock(row.endTime),
    placeName: row.placeName,
    placeAddress: row.placeAddress,
    description: row.description,
    // An owner's photo is already a Media library address.
    photoUrl:
      row.coverImage ||
      (row.photoPath
        ? await getPublicMediaUrl(row.photoPath).catch(() => null)
        : null),
    fromOwner: row.fromOwner,
    listingId: row.listingId,
    submitterName: row.submitterName,
    submitterEmail: row.submitterEmail,
    reviewedAt: row.reviewedAt,
    reviewNote: row.reviewNote,
    eventId: row.eventId,
    changes: row.changesEventId
      ? {
          eventId: row.changesEventId,
          asked: askedParts(row, undefined),
          lastDescription: "",
          tell: null,
          current: null,
        }
      : null,
    duplicateOf: null,
    createdAt: row.createdAt,
  }
}

/**
 * The queue's rows with what the window needs beside them: a change's event
 * as it is now, what its owner last sent and who is on its list, and, for a
 * waiting new event, an event already on the site with the same title on the
 * same day. A few queries for a whole page, however many rows it has.
 */
async function withChangesAndTwins(
  workspaceId: string,
  submissions: EventSubmission[],
  database: CustomShellDb,
  at: Date = now()
): Promise<EventSubmission[]> {
  const changed = submissions.flatMap((row) =>
    row.changes ? [row.changes.eventId] : []
  )
  const waitingNew = submissions.filter(
    (row) => row.status === "pending" && !row.changes
  )
  const [before, lastSent, lists, timeZone, sameDay] = await Promise.all([
    eventsBeforeChange(workspaceId, changed, database),
    lastSentBy(workspaceId, changed, database),
    peopleOnLists(changed, database),
    siteTimeZone(workspaceId, database),
    eventTitlesOnDays(
      workspaceId,
      [...new Set(waitingNew.map((row) => row.startDate))],
      database
    ),
  ])
  const twins = new Map(
    sameDay.map((row) => [sameEventKey(row.title, row.startDate), row])
  )
  return submissions.map((row) => {
    if (row.changes) {
      const { eventId } = row.changes
      const current = before.get(eventId) ?? null
      const last = lastSent.get(eventId)
      // The database keeps seconds, which the row has already dropped.
      const asked = askedParts(
        { ...row, coverImage: row.photoUrl ?? "" },
        last && { ...last, startTime: clock(last.startTime) ?? "", endTime: clock(last.endTime) }
      )
      const moves =
        asked.when &&
        current !== null &&
        current.goingAhead &&
        !current.repeats &&
        (current.startDate !== row.startDate || current.startTime !== row.startTime) &&
        !eventHasStarted(row, timeZone, at)
      return {
        ...row,
        changes: { eventId, asked, lastDescription: last?.description ?? "", tell: moves ? (lists.get(eventId) ?? null) : null, current },
      }
    }
    const twin =
      row.status === "pending"
        ? twins.get(sameEventKey(row.title, row.startDate))
        : undefined
    return twin
      ? { ...row, duplicateOf: { id: twin.id, title: twin.title, slug: twin.slug } }
      : row
  })
}

/** A photo as it arrived, before anything is stored. */
export type EventSubmissionPhoto = {
  name: string
  type: string
  bytes: Uint8Array
}

/**
 * What happened to a suggestion. `refused` carries the words to show the
 * person, so a wrong answer is never an error page and never the server's
 * own wording.
 */
export type EventSubmissionOutcome =
  | { outcome: "sent"; submission: EventSubmission }
  | { outcome: "merged" }
  | { outcome: "refused"; problem: string }

/** A second send of the same event, by the same person, inside this long. */
const DUPLICATE_WINDOW_MS = 24 * 60 * 60 * 1000

/** Where a photo waits for its decision. Not a person's folder, on purpose. */
const PHOTO_FOLDER = "event-submissions"

/**
 * A new suggestion, straight into the queue.
 *
 * In this order: the answers are checked, then the photo, then the limit, so
 * a person fixing a typo does not use up their five. A second send of the
 * same title from the same email inside a day, while the first is still
 * waiting, is taken as a double click: nothing new is written, and the person
 * is told it arrived. The photo is stored last, so nothing is stored for a
 * suggestion that was refused.
 */
export async function createEventSubmission(
  workspaceId: string,
  input: EventSubmissionValues & { photo?: EventSubmissionPhoto | null },
  context: { ip: string; today: string },
  database: CustomShellDb = db
): Promise<EventSubmissionOutcome> {
  const problems = eventSubmissionProblems(input, context.today)
  const first = Object.values(problems)[0]
  if (first) return { outcome: "refused", problem: first }

  const photo = input.photo ?? null
  if (photo) {
    const problem =
      eventPhotoProblem({ type: photo.type, size: photo.bytes.byteLength }) ??
      contentProblem(photo)
    if (problem) return { outcome: "refused", problem }
  }

  try {
    await enforceRateLimit(
      `event-submit:${workspaceId}:${context.ip}`,
      { maxAttempts: EVENT_SUBMISSIONS_PER_HOUR, windowSeconds: 60 * 60 },
      database
    )
  } catch (error) {
    if (error instanceof RateLimitError) {
      return {
        outcome: "refused",
        problem: `You have sent ${EVENT_SUBMISSIONS_PER_HOUR} events in the last hour, which is as many as this site takes. Please try again in an hour.`,
      }
    }
    throw error
  }

  // One line, because the title goes into email subjects.
  const title = input.title.replace(/\s+/g, " ").trim()
  const submitterEmail = input.submitterEmail.trim().toLowerCase()
  const at = now()
  // A place picked from the directory is that listing, if it is still a
  // published one here. Anything else keeps the place as typed.
  const placeListing = input.placeListing?.trim()
    ? await findEventPlace(workspaceId, input.placeListing.trim(), database)
    : null

  if (await hasPendingTwin(workspaceId, submitterEmail, title, at, database)) {
    return { outcome: "merged" }
  }

  // Cleaned the way the Media library cleans a name, so a name sent with
  // folders in it, like "../x.png", keeps only its last part.
  const photoName = photo ? cleanOriginalName(photo.name) : null
  const photoPath =
    photo && photoName
      ? `${PHOTO_FOLDER}/${storedFilename(photoName, photo.type)}`
      : null
  if (photo && photoPath) {
    try {
      await uploadToR2(photoPath, photo.bytes, photo.type)
    } catch {
      return {
        outcome: "refused",
        problem:
          "The photo could not be saved. Try again, or send the event without it.",
      }
    }
  }

  try {
    const [row] = await database
      .insert(eventSubmissions)
      .values({
        id: uuid(),
        workspaceId,
        title,
        startDate: input.startDate.trim(),
        startTime: input.startTime.trim(),
        endTime: input.endTime.trim() || null,
        placeName: placeListing?.title ?? input.placeName.trim(),
        placeAddress: placeListing ? "" : input.placeAddress.trim(),
        listingId: placeListing?.id ?? null,
        description: input.description.trim(),
        photoPath,
        photoName,
        photoType: photo ? photo.type : null,
        photoSize: photo ? photo.bytes.byteLength : null,
        submitterName: input.submitterName.trim(),
        submitterEmail,
        createdAt: at,
        updatedAt: at,
      })
      .returning()
    if (!row) throw new Error("The suggestion was not saved.")
    return { outcome: "sent", submission: await toSubmission(row) }
  } catch (error) {
    // A photo with no row would never be found again.
    if (photoPath) await deleteFromR2(photoPath).catch(() => undefined)
    throw error
  }
}

/**
 * Whether the same person already sent the same title inside a day and it is
 * still waiting, which is taken as a double click.
 */
export async function hasPendingTwin(
  workspaceId: string,
  submitterEmail: string,
  title: string,
  at: Date,
  database: CustomShellDb
): Promise<boolean> {
  const [duplicate] = await database
    .select({ id: eventSubmissions.id })
    .from(eventSubmissions)
    .where(
      and(
        eq(eventSubmissions.workspaceId, workspaceId),
        eq(eventSubmissions.status, "pending"),
        eq(eventSubmissions.submitterEmail, submitterEmail),
        sql`lower(${eventSubmissions.title}) = ${title.toLowerCase()}`,
        gte(
          eventSubmissions.createdAt,
          new Date(at.getTime() - DUPLICATE_WINDOW_MS)
        )
      )
    )
    .limit(1)
  return Boolean(duplicate)
}

/** The shell's own check that the bytes are the picture they claim to be. */
function contentProblem(photo: EventSubmissionPhoto): string | null {
  try {
    validateMediaContent(photo.type, photo.bytes)
    return null
  } catch {
    return "That file is not the picture it says it is. Try another photo."
  }
}

/**
 * One tab of the queue, newest first, searched by title, email, name or
 * place, so an owner's events are found by their listing's name.
 */
export async function listEventSubmissions(
  workspaceId: string,
  options: RequestSort & {
    /** `all` is the waiting and the answered ones together. */
    status: EventSubmissionStatus | "all"
    search?: string
    limit?: number
    offset?: number
  },
  database: CustomShellDb = db
): Promise<{ submissions: EventSubmission[]; total: number }> {
  const limit = Math.min(Math.max(options.limit ?? 50, 1), 200)
  const offset = Math.max(options.offset ?? 0, 0)
  const search = options.search?.trim()
  const pattern = search ? `%${search}%` : null
  // The site's own suggestions always. The search only narrows inside that.
  const where = and(
    eq(eventSubmissions.workspaceId, workspaceId),
    options.status === "all" ? undefined : eq(eventSubmissions.status, options.status),
    pattern
      ? or(
          ilike(eventSubmissions.title, pattern),
          ilike(eventSubmissions.submitterEmail, pattern),
          ilike(eventSubmissions.submitterName, pattern),
          ilike(eventSubmissions.placeName, pattern)
        )
      : undefined
  )

  const way = (options.direction ?? "desc") === "asc" ? asc : desc
  const order = way(options.sort === "name" ? sql`lower(${eventSubmissions.title})` : eventSubmissions.createdAt)

  const [rows, [countRow]] = await Promise.all([
    database
      .select()
      .from(eventSubmissions)
      .where(where)
      // The id breaks ties so a page boundary never repeats or skips a row.
      .orderBy(order, asc(eventSubmissions.id))
      .limit(limit)
      .offset(offset),
    database
      .select({ total: sql<number>`count(*)::int` })
      .from(eventSubmissions)
      .where(where),
  ])
  return {
    submissions: await withChangesAndTwins(
      workspaceId,
      await Promise.all(rows.map(toSubmission)),
      database
    ),
    total: countRow?.total ?? 0,
  }
}

/** How many are waiting, for the number on Needs you. */
export async function pendingEventSubmissionCount(
  workspaceId: string,
  database: CustomShellDb = db
): Promise<number> {
  return (await waitingEventSubmissions(workspaceId, database)).total
}

/** How many suggestions wait, and since when the longest has, for Overview's Needs you. */
export async function waitingEventSubmissions(
  workspaceId: string,
  database: CustomShellDb = db
): Promise<{ total: number; since: Date | null }> {
  const [row] = await database
    .select({
      total: sql<number>`count(*)::int`,
      since: sql`min(${eventSubmissions.createdAt})`.mapWith(eventSubmissions.createdAt),
    })
    .from(eventSubmissions)
    .where(
      and(
        eq(eventSubmissions.workspaceId, workspaceId),
        eq(eventSubmissions.status, "pending")
      )
    )
  // The first of nothing is null, which the column's own reading would call 1970.
  return { total: row?.total ?? 0, since: row?.total ? row.since : null }
}

/**
 * The description as a body: its paragraphs as plain text. `updateEvent`
 * runs it through the post body's own cleaner, so nothing typed on a public
 * form reaches the page as markup.
 */
function bodyFromDescription(description: string) {
  const paragraphs = description
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter(Boolean)
  return {
    type: "doc",
    content: paragraphs.map((text) => ({
      type: "paragraph",
      content: [{ type: "text", text }],
    })),
  }
}

/** The first sentence or so of the description, for the event's summary. */
function summaryFromDescription(description: string) {
  const firstParagraph = description.split(/\n{2,}/)[0]?.trim() ?? ""
  return firstParagraph.replace(/\s+/g, " ").slice(0, 300)
}

/**
 * An admin's answer.
 *
 * Approving makes an event in one transaction, with every field the person
 * filled in: the title, the day and times, the place, the description as both
 * the summary and the body, and the photo as its cover. A public suggestion's
 * photo is filed in the Media library under the admin who approved it, and the
 * event stays a draft, so nothing is public until the admin publishes it.
 *
 * **An owner's event is published**, with their listing as the place. The
 * owner wrote it for their own place, and Tyler chose on 24 Sep 2026 that
 * approving it puts it straight on the Events page. Their photo is already in
 * the Media library under their own account.
 *
 * **Approving twice cannot make two events**: the status is part of the final
 * match, and the second finds nothing to change.
 *
 * Rejecting keeps the row, as a record, and deletes the photo, because a
 * picture nobody will use should not stay in the site's storage.
 */
export async function reviewEventSubmission(
  workspaceId: string,
  id: string,
  input: {
    decision: "approve" | "reject"
    note?: string
    /** Emails everybody on the event's list when an owner's change moves it. */
    tellPeople?: boolean
    reviewerId: string
  },
  database: CustomShellDb = db
): Promise<{ submission: EventSubmission; eventId: string | null }> {
  const [row] = await database
    .select()
    .from(eventSubmissions)
    .where(
      and(
        eq(eventSubmissions.id, id),
        eq(eventSubmissions.workspaceId, workspaceId)
      )
    )
    .limit(1)
  if (!row) throw new Error("That suggestion no longer exists.")
  if (row.status !== "pending") {
    throw new Error("Somebody has already dealt with this one.")
  }

  const at = now()
  const note = (input.note ?? "").trim().slice(0, 500)
  const decided = {
    reviewedAt: at,
    reviewedByUserId: input.reviewerId,
    reviewNote: note,
    updatedAt: at,
  }
  const stillPending = and(
    eq(eventSubmissions.id, row.id),
    eq(eventSubmissions.status, "pending")
  )

  if (input.decision === "reject") {
    const [updated] = await database
      .update(eventSubmissions)
      .set({ ...decided, status: "rejected" })
      .where(stillPending)
      .returning()
    if (!updated) throw new Error("Somebody has already dealt with this one.")
    // After the decision, and never undoing it: a file left behind is the
    // smaller harm than a rejection that did not stick.
    if (row.photoPath) await deleteFromR2(row.photoPath).catch(() => undefined)
    return { submission: await toSubmission(updated), eventId: null }
  }

  const coverImage =
    row.coverImage ||
    (row.photoPath
      ? await getPublicMediaUrl(row.photoPath).catch(() => "")
      : "")

  // An owner's change writes what they changed onto the event they sent,
  // which stays published, rather than making a new one. Everything they left
  // as they last sent it keeps what the event has now, the admin's edits too.
  const changesEventId = row.changesEventId
  if (changesEventId) {
    const changed = await database.transaction(async (tx) => {
      const asked = askedParts(row, (await lastSentBy(workspaceId, [changesEventId], tx)).get(changesEventId))
      const startTime = clock(row.startTime) ?? ""
      // Through the repeat's own save, so the dates of an event an admin has
      // since made repeat follow the change like any other edit.
      await saveEventAndDates(
        workspaceId,
        changesEventId,
        {
          ...(asked.title ? { title: row.title } : {}),
          ...(asked.when
            ? {
                when: submissionWhen({ startDate: row.startDate, startTime, endTime: clock(row.endTime) }),
                tellMovedTo: input.tellPeople ? { startDate: row.startDate, startTime } : null,
              }
            : {}),
          ...(asked.description
            ? { summary: summaryFromDescription(row.description), body: bodyFromDescription(row.description) }
            : {}),
          ...(asked.photo ? { coverImage } : {}),
        },
        tx
      )
      const [updated] = await tx
        .update(eventSubmissions)
        .set({ ...decided, status: "approved", eventId: changesEventId })
        .where(stillPending)
        .returning()
      if (!updated) throw new Error("Somebody has already dealt with this one.")
      // The owner's own record takes the change too, so the business dashboard shows the
      // event as it is now and its Change opens with what is live.
      await tx
        .update(eventSubmissions)
        .set({
          title: row.title,
          startDate: row.startDate,
          startTime: row.startTime,
          endTime: row.endTime,
          description: row.description,
          ...(row.coverImage ? { coverImage: row.coverImage } : {}),
          updatedAt: at,
        })
        .where(
          and(
            eq(eventSubmissions.eventId, changesEventId),
            eq(eventSubmissions.fromOwner, true),
            isNull(eventSubmissions.changesEventId)
          )
        )
      return { submission: await toSubmission(updated), eventId: changesEventId }
    })
    clearPublicDirectoryCache(workspaceId)
    return changed
  }

  const result = await database.transaction(async (tx) => {
    const event = await createEvent(
      workspaceId,
      {
        title: row.title,
        when: submissionWhen({
          startDate: row.startDate,
          startTime: clock(row.startTime) ?? "",
          endTime: clock(row.endTime),
        }),
      },
      tx
    )
    await updateEvent(
      workspaceId,
      event.id,
      {
        summary: summaryFromDescription(row.description),
        body: bodyFromDescription(row.description),
        placeName: row.placeName,
        placeAddress: row.placeAddress,
        // The listing's current name and address win over the ones copied
        // when it was sent. A listing deleted since leaves those copies.
        ...(row.listingId ? { listingId: row.listingId } : {}),
        coverImage,
        ...(row.fromOwner ? { status: "published" as const } : {}),
      },
      tx
    )
    if (row.photoPath && coverImage) {
      await tx.insert(customShellMedia).values({
        id: uuid(),
        workspaceId,
        userId: input.reviewerId,
        filename: row.photoPath.slice(PHOTO_FOLDER.length + 1),
        originalName: row.photoName ?? "photo",
        altText: row.title,
        fileSize: row.photoSize ?? 0,
        mimeType: row.photoType ?? "image/jpeg",
        fileType: getMediaFileType(row.photoType ?? "image/jpeg"),
        storagePath: row.photoPath,
        emailProtectedAt: null,
        createdAt: at,
        updatedAt: at,
      })
    }

    const [updated] = await tx
      .update(eventSubmissions)
      .set({ ...decided, status: "approved", eventId: event.id })
      .where(stillPending)
      .returning()
    if (!updated) throw new Error("Somebody has already dealt with this one.")
    return { submission: await toSubmission(updated), eventId: event.id }
  })
  // Again after the commit: `updateEvent` cleared the public cache inside the
  // transaction, and a visitor reading in between would have put the old list
  // back for a minute.
  if (row.fromOwner) clearPublicDirectoryCache(workspaceId)
  return result
}

/**
 * The decision, then the email to the sender about it.
 *
 * The same rule as a listing's, in `workspace/docs/submission-review-email.md`:
 * telling the sender is a courtesy, not part of the decision. The decision is
 * saved first, and a failed email is caught rather than thrown, so a mail
 * server having a bad afternoon never undoes it. `emailed` is whether the
 * sender was actually told, so the screen never claims a send that did not
 * happen.
 */
export async function decideEventSubmission(
  workspaceId: string,
  id: string,
  input: {
    decision: "approve" | "reject"
    note?: string
    tellPeople?: boolean
    reviewerId: string
  },
  database: CustomShellDb = db,
  send: typeof sendDirectoryEmail = sendDirectoryEmail
): Promise<{
  eventId: string | null
  emailed: boolean
  submission: EventSubmission
}> {
  const { submission, eventId } = await reviewEventSubmission(
    workspaceId,
    id,
    input,
    database
  )

  const yes = input.decision === "approve"
  await ringBell(
    {
      siteId: workspaceId,
      to: submission.fromOwner && submission.listingId ? { ownerOfListing: submission.listingId } : { email: submission.submitterEmail },
      text: submission.changes
        ? yes
          ? `Your change to ${submission.title} is live`
          : `Your change to ${submission.title} was not made`
        : !yes
          ? `${submission.title} was not added`
          : submission.fromOwner
            ? `${submission.title} is on the Events page`
            : `${submission.title} was accepted`,
      href: submission.fromOwner && submission.listingId ? `/my/business/events?listing=${submission.listingId}` : "/my/sent",
    },
    database
  )
  let emailed = false
  try {
    const sent = await send(
      {
        workspaceId,
        to: submission.submitterEmail,
        subject:
          input.decision === "approve"
            ? submission.changes
              ? `Your change to ${submission.title} is live`
              : submission.fromOwner
                ? `${submission.title} is on the Events page`
                : `${submission.title} has been accepted`
            : submission.changes
              ? `About your change to ${submission.title}`
              : `About your event, ${submission.title}`,
        lines:
          input.decision === "approve"
            ? [
                submission.changes
                  ? `Your change to ${submission.title} has been approved, and the event's page shows it now.`
                  : submission.fromOwner
                    ? `${submission.title} has been approved and is on the site's Events page now.`
                    : `Thank you for suggesting ${submission.title}. It has been accepted, and it will be on the site's Events page once it is published.`,
                submission.reviewNote,
              ].filter(Boolean)
            : [
                submission.changes
                  ? `We are keeping ${submission.title} as it is for now, without your change.`
                  : `We are not adding ${submission.title} to the site at the moment.`,
                submission.reviewNote ||
                  "If you think this is a mistake, reply to this email.",
              ],
      },
      database
    )
    emailed = sent.delivered
  } catch {
    // The decision stands. `emailed` stays false, and the screen says so.
  }
  return { eventId, emailed, submission }
}
