import { and, desc, eq, gt, inArray, sql } from "drizzle-orm"

import { isStillToCome, readTrackerDate, type TrackerDate } from "@/lib/city-tracker/tracker-date"
import {
  isUpcoming,
  newsSourceOf,
  TRACKER_ADDRESS_MAX,
  TRACKER_NAME_MAX,
  TRACKER_NEWS_MAX,
  type TrackerNewsLink,
  type TrackerStatus,
} from "@/lib/city-tracker/tracker-fields"
import { TIP_EMAIL_MAX, TIP_WORDS_MAX } from "@/lib/city-tracker/send-a-tip"
import type { ReviewStatus } from "@/lib/directory/review-status"
import { looksLikeEmail } from "@/lib/directory/submission-fields"
import { postPhotoProblem } from "@/lib/real-estate/post-a-property"
import { hashToken, now, uuid } from "@/server/auth/security"
import { updateTrackerPlace, findTrackerPlace, writeNewTrackerPlace, TRACKER_ERRORS } from "@/server/city-tracker/places"
import { cityTrackerTips, type CityTrackerTipRow } from "@/server/city-tracker/schema"
import { trackerToday } from "@/server/city-tracker/status-now"
import { closePastLastDays, moveTrackerPlace, TRACKER_STEP_ERRORS } from "@/server/city-tracker/steps"
import { db, type CustomShellDb } from "@/server/db"
import { cleanPersonLink } from "@/server/directory-people/people"
import { deletePhoto, describePhoto, photoUrlOf } from "@/server/directory-people/suggestions"
import { freshLink } from "@/server/directory/claims"
import { clearPublicDirectoryCache } from "@/server/directory/public-cache"
import { photoContentProblem, storeUploads, type UploadedPhoto } from "@/server/real-estate/uploads"
import { customShellMedia } from "@/server/schema"

/**
 * What came in through /send-a-tip (task city-tracker/01, Part 12), by the
 * rule of a suggested person: a tip is not a place. No admin sees it until the
 * link in its email is clicked, and it changes the site only when an admin
 * says so. The sender's address and photo never reach a visitor; the photo
 * becomes the site's own only when an admin uses it.
 */

const PHOTO_FOLDER = "city-tracker-tips"
const DAY_MS = 24 * 60 * 60 * 1000

export const TIP_ERRORS = {
  gone: "That tip is gone.",
  answered: "Somebody has already dealt with this one.",
} as const

export type TipInput = {
  what: TrackerStatus
  name: string
  address: string
  date: TrackerDate | null
  link: string
  words: string
  contactEmail: string
  photo: UploadedPhoto | null
}

const oneLine = (value: string, max: number) => value.replace(/\s+/g, " ").trim().slice(0, max).trim()

export type SentTip =
  | { outcome: "sent"; id: string; contactEmail: string; token: string; name: string }
  /** The same place from the same address, still unconfirmed: a double click. */
  | { outcome: "merged"; contactEmail: string }

/** One tip, waiting on its email. The plain token is readable only here. */
export async function createTip(
  siteId: string,
  input: TipInput,
  database: CustomShellDb = db,
  store: typeof storeUploads = storeUploads,
  at: Date = now()
): Promise<SentTip> {
  const name = oneLine(input.name, TRACKER_NAME_MAX)
  const address = oneLine(input.address, TRACKER_ADDRESS_MAX)
  const contactEmail = input.contactEmail.trim().toLowerCase().slice(0, TIP_EMAIL_MAX)
  if (!name) throw new Error("Add the name of the place.")
  if (!address) throw new Error("Say where it is. A street corner is enough.")
  if (!looksLikeEmail(contactEmail)) throw new Error("That does not look like an email address.")
  if (input.date && !isUpcoming({ status: input.what }) && isStillToCome(input.date, await trackerToday(siteId, database, at))) {
    throw new Error(TRACKER_STEP_ERRORS.notYet)
  }
  const { photo } = input
  const wrong = photo
    ? (postPhotoProblem({ name: photo.name, type: photo.type, size: photo.bytes.byteLength }) ?? photoContentProblem(photo))
    : null
  if (wrong) throw new Error(wrong)

  const [twin] = await database
    .select({ id: cityTrackerTips.id })
    .from(cityTrackerTips)
    .where(and(unconfirmedFrom(siteId, contactEmail, name), gt(cityTrackerTips.createdAt, new Date(at.getTime() - DAY_MS))))
    .limit(1)
  if (twin) return { outcome: "merged", contactEmail }

  // Stored last, so nothing is stored for a form that is refused.
  const [stored] = photo
    ? await store([photo], PHOTO_FOLDER).catch(() => {
        throw new Error("The photo could not be saved. Try again, or send the form without it.")
      })
    : []
  const id = uuid()
  const { token, link } = freshLink(at)
  try {
    await database.insert(cityTrackerTips).values({
      id,
      workspaceId: siteId,
      what: input.what,
      name,
      address,
      dateStart: input.date?.start ?? null,
      dateExact: input.date?.exact ?? null,
      link: cleanPersonLink(input.link),
      words: input.words.trim().slice(0, TIP_WORDS_MAX),
      photo: stored?.path ?? "",
      contactEmail,
      ...link,
      createdAt: at,
    })
  } catch (error) {
    // A photo with no row would never be found again.
    if (stored) await deletePhoto(stored.path)
    throw error
  }
  return { outcome: "sent", id, contactEmail, token, name }
}

function unconfirmedFrom(siteId: string, email: string, name: string) {
  return and(
    eq(cityTrackerTips.workspaceId, siteId),
    eq(cityTrackerTips.status, "pending_verification"),
    eq(cityTrackerTips.contactEmail, email.trim().toLowerCase()),
    sql`lower(${cityTrackerTips.name}) = ${name.toLowerCase()}`
  )
}

const unconfirmed = (id: string) => and(eq(cityTrackerTips.id, id), eq(cityTrackerTips.status, "pending_verification"))

/** "Send it again": a new link for the newest one still unconfirmed, or null when there is none. */
export async function resendTip(
  siteId: string,
  sent: { email: string; name: string },
  database: CustomShellDb = db
): Promise<{ contactEmail: string; token: string; name: string } | null> {
  const [row] = await database
    .select()
    .from(cityTrackerTips)
    .where(unconfirmedFrom(siteId, sent.email, oneLine(sent.name, TRACKER_NAME_MAX)))
    .orderBy(desc(cityTrackerTips.createdAt))
    .limit(1)
  if (!row) return null
  const { token, link } = freshLink(now())
  const [fresh] = await database.update(cityTrackerTips).set(link).where(unconfirmed(row.id)).returning({ id: cityTrackerTips.id })
  return fresh ? { contactEmail: row.contactEmail, token, name: row.name } : null
}

/** Takes back one whose link could not be emailed: it could never be confirmed. */
export async function forgetTip(siteId: string, id: string, database: CustomShellDb = db): Promise<void> {
  const [gone] = await database
    .delete(cityTrackerTips)
    .where(and(eq(cityTrackerTips.workspaceId, siteId), unconfirmed(id)))
    .returning({ photo: cityTrackerTips.photo })
  if (gone) await deletePhoto(gone.photo)
}

/** Deletes what nobody confirmed, with its photo, four days after its link ran out. Answers how many went. */
export async function sweepUnconfirmedTips(database: CustomShellDb = db, at: Date = now()): Promise<number> {
  const gone = await database
    .delete(cityTrackerTips)
    .where(
      and(
        eq(cityTrackerTips.status, "pending_verification"),
        sql`${cityTrackerTips.verifyExpiresAt} < ${new Date(at.getTime() - 4 * DAY_MS).toISOString()}::timestamptz`
      )
    )
    .returning({ photo: cityTrackerTips.photo })
  await Promise.all(gone.map((row) => deletePhoto(row.photo)))
  return gone.length
}

let lastTickAt = 0
const TICK_EVERY_MS = 15 * 60 * 1000

/**
 * The background ticker's turn, at most every quarter of an hour on this
 * server: closes places whose last day has gone by, and deletes the tips
 * nobody confirmed. Every read works the day out itself, so a late turn never
 * shows the wrong thing.
 */
export async function cityTrackerTick(): Promise<void> {
  const at = Date.now()
  if (at - lastTickAt < TICK_EVERY_MS) return
  lastTickAt = at
  // First, so a place that can't be closed never keeps somebody's email and photo here.
  await sweepUnconfirmedTips()
  await closePastLastDays()
}

export type VerifiedTip =
  | { outcome: "verified"; siteId: string; name: string }
  | { outcome: "expired" }
  | { outcome: "unknown" }
  /** `waiting` is whether an admin still has it to answer. */
  | { outcome: "already"; waiting: boolean }

/** The link in the email was clicked. */
export async function verifyTip(token: string, database: CustomShellDb = db): Promise<VerifiedTip> {
  const [row] = await database.select().from(cityTrackerTips).where(eq(cityTrackerTips.verifyTokenHash, hashToken(token))).limit(1)
  if (!row) return { outcome: "unknown" }
  if (row.status !== "pending_verification") return { outcome: "already", waiting: row.status === "pending_review" }
  const at = now()
  if (!row.verifyExpiresAt || row.verifyExpiresAt <= at) return { outcome: "expired" }
  // Two clicks at the same moment: only one of them confirms it.
  const [confirmed] = await database
    .update(cityTrackerTips)
    .set({ status: "pending_review", verifiedAt: at, verifyExpiresAt: null, updatedAt: at })
    .where(unconfirmed(row.id))
    .returning({ id: cityTrackerTips.id })
  return confirmed ? { outcome: "verified", siteId: row.workspaceId, name: row.name } : { outcome: "already", waiting: true }
}

// ---------------------------------------------------------------------------
// The admin's side
// ---------------------------------------------------------------------------

export type TrackerTip = {
  id: string
  what: TrackerStatus
  name: string
  address: string
  date: TrackerDate | null
  link: string
  words: string
  photoUrl: string
  contactEmail: string
  status: ReviewStatus
  reviewNote: string
  reviewedAt: Date | null
  placeId: string | null
  createdAt: Date
}

const tipDate = (row: CityTrackerTipRow) => readTrackerDate({ start: row.dateStart, exact: row.dateExact })

/** One tip, or null once it is gone. One nobody confirmed is not work, so it is left out. */
export async function findTip(siteId: string, id: string, database: CustomShellDb = db): Promise<TrackerTip | null> {
  const [row] = await database
    .select()
    .from(cityTrackerTips)
    .where(
      and(
        eq(cityTrackerTips.workspaceId, siteId),
        eq(cityTrackerTips.id, id),
        inArray(cityTrackerTips.status, ["pending_review", "approved", "rejected"])
      )
    )
    .limit(1)
  if (!row) return null
  return {
    id: row.id,
    what: row.what as TrackerStatus,
    name: row.name,
    address: row.address,
    date: tipDate(row),
    link: row.link,
    words: row.words,
    photoUrl: await photoUrlOf(row.photo),
    contactEmail: row.contactEmail,
    status: row.status as ReviewStatus,
    reviewNote: row.reviewNote,
    reviewedAt: row.reviewedAt,
    placeId: row.placeId,
    createdAt: row.createdAt,
  }
}

export type TipAnswer =
  | { kind: "draft"; usePhoto: boolean }
  | { kind: "add"; placeId: string; usePhoto: boolean }
  | { kind: "reject"; note: string }

export type AnsweredTip = { contactEmail: string; name: string; used: boolean; note: string; placeId: string | null }

/** The tip's link as one of the place's news links, dated the day it was sent. */
function newsFrom(row: CityTrackerTipRow, day: string): TrackerNewsLink[] {
  return row.link ? [{ url: row.link, title: "", source: newsSourceOf(row.link), date: day }] : []
}

/**
 * An admin's answer, in one step with what it does, so a tip never becomes two
 * places. A photo nobody used is deleted.
 */
export async function answerTip(
  siteId: string,
  id: string,
  answer: TipAnswer,
  reviewerId: string,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<AnsweredTip> {
  const [before] = await database
    .select()
    .from(cityTrackerTips)
    .where(and(eq(cityTrackerTips.workspaceId, siteId), eq(cityTrackerTips.id, id)))
    .limit(1)
  if (!before) throw new Error(TIP_ERRORS.gone)
  const today = await trackerToday(siteId, database, at)
  const photo =
    before.photo && answer.kind !== "reject" && answer.usePhoto ? await describePhoto(before.photo, PHOTO_FOLDER, before.name) : null
  const note = answer.kind === "reject" ? answer.note.trim().slice(0, 500) : ""
  const placeId = await database.transaction(async (tx) => {
    const [row] = await tx
      .update(cityTrackerTips)
      .set({
        status: answer.kind === "reject" ? "rejected" : "approved",
        photo: "",
        reviewedByUserId: reviewerId,
        reviewedAt: at,
        reviewNote: note,
        updatedAt: at,
      })
      .where(and(eq(cityTrackerTips.id, id), eq(cityTrackerTips.status, "pending_review")))
      .returning()
    if (!row) throw new Error(TIP_ERRORS.answered)
    if (answer.kind === "reject") return null
    if (photo) {
      await tx.insert(customShellMedia).values({ ...photo.media, workspaceId: siteId, userId: reviewerId, createdAt: at, updatedAt: at })
    }
    const status = row.what as TrackerStatus
    // A closing nobody dated starts at today, and an opening nobody dated is "Not known".
    const date = tipDate(row) ?? (status === "open" ? null : undefined)
    let used: string
    if (answer.kind === "draft") {
      const made = await writeNewTrackerPlace(
        tx,
        siteId,
        { name: row.name, address: row.address, photo: photo?.url ?? "", news: newsFrom(row, today) },
        { standing: { status, date }, userId: reviewerId },
        at
      )
      used = made.id
    } else {
      const place = await findTrackerPlace(siteId, answer.placeId, tx, at)
      if (!place) throw new Error(TRACKER_ERRORS.gone)
      const news = [...newsFrom(row, today), ...place.news].slice(0, TRACKER_NEWS_MAX)
      await updateTrackerPlace(siteId, place.id, { news, ...(photo ? { photo: photo.url } : {}) }, tx, at)
      if (status !== place.status || date) await moveTrackerPlace(tx, siteId, place.id, { status, date }, at, today)
      used = place.id
    }
    await tx.update(cityTrackerTips).set({ placeId: used }).where(eq(cityTrackerTips.id, id))
    return used
  })
  if (!photo) await deletePhoto(before.photo)
  clearPublicDirectoryCache(siteId)
  return { contactEmail: before.contactEmail, name: before.name, used: placeId !== null, note, placeId }
}
