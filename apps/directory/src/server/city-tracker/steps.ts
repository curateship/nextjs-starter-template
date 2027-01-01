import { and, asc, eq, inArray, isNotNull, lt, sql } from "drizzle-orm"

import { hasPassed, isStillToCome, readTrackerDate, sameTrackerDate, type TrackerDate } from "@/lib/city-tracker/tracker-date"
import {
  isUpcoming,
  readTrackerStage,
  readTrackerStatus,
  TRACKER_STAGE_START,
  type TrackerStage,
  type TrackerStanding,
  type TrackerStatus,
} from "@/lib/city-tracker/tracker-fields"
import { inTimeOrder, type StepBefore, type StepWhat, type TrackerStep } from "@/lib/city-tracker/tracker-timeline"
import { siteDay } from "@/lib/posts/site-day"
import { now, uuid } from "@/server/auth/security"
import { cityTrackerPlaces, cityTrackerSteps, type CityTrackerPlaceRow, type CityTrackerStepRow } from "@/server/city-tracker/schema"
import { trackerToday } from "@/server/city-tracker/status-now"
import { db, type CustomShellDb } from "@/server/db"
import { clearPublicDirectoryCache } from "@/server/directory/public-cache"
import { siteTimeZone } from "@/server/directory/settings"

/**
 * **The one writer of a place's status, stage and dates** (task
 * city-tracker/01, Parts 3, 4, 18 and 20), and of the timeline they leave.
 *
 * - A change writes a step. A change put back, or changed again, within 24
 *   hours replaces its own step, so a typing mistake leaves nothing behind.
 * - For Open and Closed the place's date is a copy of its step's, taken in the
 *   same save (`settle`), so a list can sort without reading the timeline and
 *   the two can never disagree.
 * - Every write locks the place first.
 */

export const TRACKER_STEP_ERRORS = {
  placeGone: "That place no longer exists.",
  stepGone: "That step is gone already.",
  notYet: "That day hasn't come yet.",
  closedNeedsDate: "Say when it closed.",
  neverOpened: "Only a place that hasn't opened yet can be cancelled.",
  lastDayGone: "That day has gone. Change the status to Closed instead.",
  lastDayNeedsOpen: "Only an open place can have a last day.",
  neededStep: "The place's status rests on this step. Change the status instead.",
  notByHand: "Only the date of this step can be changed. The site wrote the rest down itself.",
} as const

const REPLACE_WITHIN_MS = 24 * 60 * 60 * 1000

/** What an admin changes. A status without a date starts at today for Open and Closed. */
export type StandingChange = {
  status?: TrackerStatus
  stage?: TrackerStage
  cancelled?: boolean
  date?: TrackerDate | null
  lastDay?: string | null
}

const dateOf = (start: string | null, exact: string | null): TrackerDate | null => readTrackerDate({ start, exact })

/** How the row says the place stands. `standingToday` is what everybody but this file reads. */
export function storedStanding(row: CityTrackerPlaceRow): TrackerStanding {
  return {
    status: readTrackerStatus(row.status),
    stage: readTrackerStage(row.stage),
    cancelled: row.cancelled,
    date: dateOf(row.dateStart, row.dateExact),
    lastDay: row.lastDay,
  }
}

const beforeOf = ({ status, stage, cancelled, date }: TrackerStanding): StepBefore => ({ status, stage, cancelled, date })

function readBefore(value: unknown): StepBefore | null {
  if (!value || typeof value !== "object") return null
  const raw = value as Record<string, unknown>
  return {
    status: readTrackerStatus(raw.status),
    stage: readTrackerStage(raw.stage),
    cancelled: raw.cancelled === true,
    date: readTrackerDate(raw.date),
  }
}

export function toStep(row: CityTrackerStepRow): TrackerStep {
  return {
    id: row.id,
    what: row.what as StepWhat,
    status: row.status as TrackerStatus,
    stage: readTrackerStage(row.stage),
    cancelled: row.cancelled,
    happened: dateOf(row.happenedStart, row.happenedExact)!,
    expected: dateOf(row.expectedStart, row.expectedExact),
    before: readBefore(row.before),
    byHand: row.byHand,
    wasPublic: row.wasPublic,
    savedAt: row.savedAt,
  }
}

/** Every place's steps, oldest first. One read, however many places. */
export async function stepsOfPlaces(ids: string[], database: CustomShellDb = db): Promise<Map<string, TrackerStep[]>> {
  const steps = new Map<string, TrackerStep[]>(ids.map((id) => [id, []]))
  if (!ids.length) return steps
  const rows = await database.select().from(cityTrackerSteps).where(inArray(cityTrackerSteps.placeId, ids)).orderBy(asc(cityTrackerSteps.savedAt))
  for (const row of rows) steps.get(row.placeId)?.push(toStep(row))
  return new Map([...steps].map(([id, list]) => [id, inTimeOrder(list)]))
}

const sameStanding = (a: StepBefore, b: StepBefore) =>
  a.status === b.status && a.stage === b.stage && a.cancelled === b.cancelled && sameTrackerDate(a.date, b.date)

/** The most telling difference, or null when only an opened or closed date was put right. */
function whatChanged(from: StepBefore, to: StepBefore): StepWhat | null {
  if (from.status !== to.status || from.cancelled !== to.cancelled) return "status"
  if (from.stage !== to.stage) return "stage"
  return isUpcoming(to) && !sameTrackerDate(from.date, to.date) ? "date" : null
}

/** Where the place stands after this change, or a refusal in words. */
function standingAfter(from: TrackerStanding, change: StandingChange, today: string): TrackerStanding {
  const status = change.status ?? from.status
  const moved = status !== from.status
  const upcoming = isUpcoming({ status })
  const next: TrackerStanding = {
    status,
    stage: status === "building" ? (change.stage ?? (moved ? TRACKER_STAGE_START : from.stage)) : null,
    cancelled: status === "closed" && (change.cancelled ?? (!moved && from.cancelled)),
    // An expected opening is kept from Opening soon to Under construction. An opening or a closing starts at today.
    date:
      change.date !== undefined
        ? change.date
        : !moved || (upcoming && isUpcoming(from))
          ? from.date
          : upcoming || !status
            ? null
            : { start: today, exact: "day" },
    lastDay: status === "open" ? (change.lastDay === undefined ? (moved ? null : from.lastDay) : change.lastDay) : null,
  }
  if (next.status === "closed" && !next.date) throw new Error(TRACKER_STEP_ERRORS.closedNeedsDate)
  if (!upcoming && next.date && isStillToCome(next.date, today)) throw new Error(TRACKER_STEP_ERRORS.notYet)
  if (next.cancelled && !from.cancelled && !isUpcoming(from)) throw new Error(TRACKER_STEP_ERRORS.neverOpened)
  if (change.lastDay && status !== "open") throw new Error(TRACKER_STEP_ERRORS.lastDayNeedsOpen)
  if (change.lastDay && change.lastDay < today) throw new Error(TRACKER_STEP_ERRORS.lastDayGone)
  return next
}

/** Why this change can't be made to this place, in words, or null. */
export function standingProblem(from: TrackerStanding, change: StandingChange, today: string): string | null {
  try {
    standingAfter(from, change, today)
    return null
  } catch (error) {
    return (error as Error).message
  }
}

const standingColumns = (standing: TrackerStanding) => ({
  status: standing.status,
  stage: standing.stage,
  cancelled: standing.cancelled,
  dateStart: standing.date?.start ?? null,
  dateExact: standing.date?.exact ?? null,
  lastDay: standing.lastDay,
})

function stepColumns(to: TrackerStanding, happened: TrackerDate) {
  const expected = isUpcoming(to) ? to.date : null
  return {
    status: to.status!,
    stage: to.stage,
    cancelled: to.cancelled,
    happenedStart: happened.start,
    happenedExact: happened.exact,
    expectedStart: expected?.start ?? null,
    expectedExact: expected?.exact ?? null,
  }
}

/** Writes, replaces or takes back the step one change leaves. */
async function writeStep(
  tx: CustomShellDb,
  place: CityTrackerPlaceRow,
  from: TrackerStanding,
  to: TrackerStanding,
  what: StepWhat,
  at: Date,
  today: string
): Promise<void> {
  const own = (await stepRows(tx, place.id)).filter((row) => !row.byHand)
  const last = own.at(-1)
  const happened = isUpcoming(to) ? ({ start: today, exact: "day" } as const) : to.date
  // A status takes in whatever is set straight after it, so choosing Under construction and then Planned is one step.
  const replaces = last && at.getTime() - last.savedAt.getTime() < REPLACE_WITHIN_MS && (last.what === "status" || last.what === what)
  if (last && replaces) {
    const base = readBefore(last.before)
    const since = base ? whatChanged(base, beforeOf(to)) : "status"
    // Put back, or open with a day nobody knows, which has no opened step (Part 3).
    if (!since || !happened) {
      await tx.delete(cityTrackerSteps).where(eq(cityTrackerSteps.id, last.id))
      if (!since && !sameTrackerDate(base!.date, to.date)) await correctDate(tx, place, to, at)
      return
    }
    const sameStatus = last.status === to.status && last.stage === to.stage && isUpcoming(to)
    await tx
      .update(cityTrackerSteps)
      .set({
        ...stepColumns(to, sameStatus ? { start: last.happenedStart, exact: "day" } : happened),
        ...(sameStatus ? { happenedExact: last.happenedExact } : {}),
        what: since,
        wasPublic: last.wasPublic || (base !== null && place.state === "published"),
      })
      .where(eq(cityTrackerSteps.id, last.id))
    return
  }
  if (!happened) return
  // Back to where the timeline already stands, as after an opening nobody knew the day of.
  if (last && sameStanding(standingOfStep(last), beforeOf(to))) return
  await tx.insert(cityTrackerSteps).values({
    id: uuid(),
    workspaceId: place.workspaceId,
    placeId: place.id,
    what,
    ...stepColumns(to, happened),
    before: from.status ? beforeOf(from) : null,
    wasPublic: place.state === "published" && from.status !== null,
    savedAt: at,
  })
}

const stepRows = (tx: CustomShellDb, placeId: string) =>
  tx.select().from(cityTrackerSteps).where(eq(cityTrackerSteps.placeId, placeId)).orderBy(asc(cityTrackerSteps.savedAt), asc(cityTrackerSteps.id))

function standingOfStep(row: CityTrackerStepRow): StepBefore {
  const step = toStep(row)
  return { status: step.status, stage: step.stage, cancelled: step.cancelled, date: isUpcoming(step) ? step.expected : step.happened }
}

/** The step an open or closed place's date comes from: the latest one that says so. */
function stepBehind(steps: TrackerStep[], place: Pick<TrackerStanding, "status" | "cancelled">): TrackerStep | undefined {
  return inTimeOrder(steps)
    .filter((step) => step.what !== "date" && step.status === place.status && step.cancelled === place.cancelled)
    .at(-1)
}

/** Puts an opened or closed date right on the step it belongs to. "Not known" takes the step away. */
async function correctDate(tx: CustomShellDb, place: CityTrackerPlaceRow, to: TrackerStanding, at: Date): Promise<void> {
  const behind = stepBehind((await stepRows(tx, place.id)).map(toStep), to)
  if (!to.date) {
    if (behind) await tx.delete(cityTrackerSteps).where(eq(cityTrackerSteps.id, behind.id))
  } else if (behind) {
    await tx
      .update(cityTrackerSteps)
      .set({ happenedStart: to.date.start, happenedExact: to.date.exact })
      .where(eq(cityTrackerSteps.id, behind.id))
  } else {
    await tx.insert(cityTrackerSteps).values({
      id: uuid(),
      workspaceId: place.workspaceId,
      placeId: place.id,
      what: "status",
      ...stepColumns(to, to.date),
      savedAt: at,
    })
  }
}

/** Copies what the timeline says back onto the place: an opened or closed date, and the last change visitors could see. */
async function settle(tx: CustomShellDb, placeId: string, at: Date): Promise<CityTrackerPlaceRow> {
  const [place] = await tx.select().from(cityTrackerPlaces).where(eq(cityTrackerPlaces.id, placeId))
  if (!place) throw new Error(TRACKER_STEP_ERRORS.placeGone)
  const standing = storedStanding(place)
  const steps = (await stepRows(tx, placeId)).map(toStep)
  const values: Partial<CityTrackerPlaceRow> = { updatedAt: at }
  if (standing.status === "open" || standing.status === "closed") {
    const date = stepBehind(steps, standing)?.happened ?? null
    if (!date && standing.status === "closed") throw new Error(TRACKER_STEP_ERRORS.neededStep)
    values.dateStart = date?.start ?? null
    values.dateExact = date?.exact ?? null
  }
  const news = steps.filter((step) => step.wasPublic && !step.byHand && step.before).map((step) => step.savedAt)
  if (place.lastDaySetAt && place.firstPublishedAt && place.lastDaySetAt >= place.firstPublishedAt) news.push(place.lastDaySetAt)
  values.changedAt = news.length ? new Date(Math.max(...news.map((day) => day.getTime()))) : null
  const [settled] = await tx.update(cityTrackerPlaces).set(values).where(eq(cityTrackerPlaces.id, placeId)).returning()
  return settled!
}

/** One place, locked, with a last day that has gone by written down first. */
async function lockPlace(tx: CustomShellDb, workspaceId: string, placeId: string, at: Date, today: string): Promise<CityTrackerPlaceRow> {
  const [place] = await tx
    .select()
    .from(cityTrackerPlaces)
    .where(and(eq(cityTrackerPlaces.workspaceId, workspaceId), eq(cityTrackerPlaces.id, placeId)))
    .for("update")
  if (!place) throw new Error(TRACKER_STEP_ERRORS.placeGone)
  return (await closeOverdue(tx, place, at, today)) ?? place
}

/**
 * Changes how a place stands, inside the caller's transaction. A new place
 * comes through here too, for its first step.
 */
export async function moveTrackerPlace(
  tx: CustomShellDb,
  workspaceId: string,
  placeId: string,
  change: StandingChange,
  at: Date,
  today: string
): Promise<CityTrackerPlaceRow> {
  const place = await lockPlace(tx, workspaceId, placeId, at, today)
  const from = storedStanding(place)
  const to = standingAfter(from, change, today)
  const what = whatChanged(beforeOf(from), beforeOf(to))
  if (what) await writeStep(tx, place, from, to, what, at, today)
  else if (to.status && !sameTrackerDate(from.date, to.date)) await correctDate(tx, place, to, at)
  await tx
    .update(cityTrackerPlaces)
    .set({ ...standingColumns(to), lastDaySetAt: to.lastDay ? (to.lastDay === from.lastDay ? place.lastDaySetAt : at) : null })
    .where(eq(cityTrackerPlaces.id, placeId))
  return settle(tx, placeId, at)
}

/**
 * How the place stood before its last change, while that change can still be
 * put back without a trace. Choosing that status again needs no date typed.
 */
export function canPutBackTo(steps: readonly TrackerStep[], at: Date): StepBefore | null {
  const last = steps.filter((step) => !step.byHand).reduce<TrackerStep | null>((newest, step) => (!newest || step.savedAt >= newest.savedAt ? step : newest), null)
  return last?.what === "status" && at.getTime() - last.savedAt.getTime() < REPLACE_WITHIN_MS ? last.before : null
}

/** The same as one save of its own, for the dashboard. */
export async function changeStanding(
  workspaceId: string,
  placeId: string,
  change: StandingChange,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<void> {
  const today = await trackerToday(workspaceId, database, at)
  await database.transaction((tx) => moveTrackerPlace(tx, workspaceId, placeId, change, at, today))
  clearPublicDirectoryCache(workspaceId)
}

// ---------------------------------------------------------------------------
// Steps typed by hand
// ---------------------------------------------------------------------------

export type HandStep = { status: TrackerStatus; stage?: TrackerStage | null; cancelled?: boolean; happened: TrackerDate }

async function changeSteps(
  workspaceId: string,
  placeId: string,
  database: CustomShellDb,
  at: Date,
  change: (tx: CustomShellDb, place: CityTrackerPlaceRow, today: string) => Promise<void>
): Promise<void> {
  const today = await trackerToday(workspaceId, database, at)
  await database.transaction(async (tx) => {
    await change(tx, await lockPlace(tx, workspaceId, placeId, at, today), today)
    await settle(tx, placeId, at)
  })
  clearPublicDirectoryCache(workspaceId)
}

function handColumns(step: HandStep, today: string) {
  if (isStillToCome(step.happened, today)) throw new Error(TRACKER_STEP_ERRORS.notYet)
  return stepColumns(
    {
      status: step.status,
      stage: step.status === "building" ? (step.stage ?? TRACKER_STAGE_START) : null,
      cancelled: step.status === "closed" && step.cancelled === true,
      date: null,
      lastDay: null,
    },
    step.happened
  )
}

/** Something that happened before the site knew the place (Part 4). */
export async function addStep(workspaceId: string, placeId: string, step: HandStep, database: CustomShellDb = db, at: Date = now()) {
  await changeSteps(workspaceId, placeId, database, at, async (tx, _place, today) => {
    await tx
      .insert(cityTrackerSteps)
      .values({ id: uuid(), workspaceId, placeId, what: "status", ...handColumns(step, today), byHand: true, savedAt: at })
  })
}

const thisStep = (placeId: string, stepId: string) => and(eq(cityTrackerSteps.id, stepId), eq(cityTrackerSteps.placeId, placeId))

/** Changes when a step happened, and what it was when it was typed by hand. */
export async function editStep(
  workspaceId: string,
  placeId: string,
  stepId: string,
  patch: { happened: TrackerDate; what?: Omit<HandStep, "happened"> },
  database: CustomShellDb = db,
  at: Date = now()
) {
  await changeSteps(workspaceId, placeId, database, at, async (tx, _place, today) => {
    const [row] = await tx.select().from(cityTrackerSteps).where(thisStep(placeId, stepId))
    if (!row) throw new Error(TRACKER_STEP_ERRORS.stepGone)
    if (patch.what && !row.byHand) throw new Error(TRACKER_STEP_ERRORS.notByHand)
    if (isStillToCome(patch.happened, today)) throw new Error(TRACKER_STEP_ERRORS.notYet)
    await tx
      .update(cityTrackerSteps)
      .set(
        patch.what
          ? handColumns({ ...patch.what, happened: patch.happened }, today)
          : { happenedStart: patch.happened.start, happenedExact: patch.happened.exact }
      )
      .where(eq(cityTrackerSteps.id, stepId))
  })
}

export async function deleteStep(workspaceId: string, placeId: string, stepId: string, database: CustomShellDb = db, at: Date = now()) {
  await changeSteps(workspaceId, placeId, database, at, async (tx) => {
    const [gone] = await tx.delete(cityTrackerSteps).where(thisStep(placeId, stepId)).returning({ id: cityTrackerSteps.id })
    if (!gone) throw new Error(TRACKER_STEP_ERRORS.stepGone)
  })
}

// ---------------------------------------------------------------------------
// The day after a last day
// ---------------------------------------------------------------------------

/** Closes one locked place whose last day is behind it, with a step on that day. Null when it isn't. */
async function closeOverdue(tx: CustomShellDb, place: CityTrackerPlaceRow, at: Date, today: string): Promise<CityTrackerPlaceRow | null> {
  if (place.status !== "open" || !place.lastDay || !hasPassed({ start: place.lastDay, exact: "day" }, today)) return null
  const from = storedStanding(place)
  const to: TrackerStanding = { status: "closed", stage: null, cancelled: false, date: { start: place.lastDay, exact: "day" }, lastDay: null }
  await tx.insert(cityTrackerSteps).values({
    id: uuid(),
    workspaceId: place.workspaceId,
    placeId: place.id,
    what: "status",
    ...stepColumns(to, to.date!),
    before: beforeOf(from),
    wasPublic: place.state === "published",
    // Just before whatever change found it, so the two keep their order.
    savedAt: new Date(at.getTime() - 1),
  })
  await tx
    .update(cityTrackerPlaces)
    .set({ ...standingColumns(to), lastDaySetAt: null })
    .where(eq(cityTrackerPlaces.id, place.id))
  return settle(tx, place.id, at)
}

/**
 * Every place whose last day has gone by, each by its own site's clock. The
 * row is locked and read again before it is closed, so two servers running
 * this at once write one step.
 */
export async function closePastLastDays(database: CustomShellDb = db, at: Date = now()): Promise<number> {
  // No clock on earth is a day ahead of this.
  const tomorrow = siteDay("UTC", new Date(at.getTime() + REPLACE_WITHIN_MS))
  const due = await database
    .select({ id: cityTrackerPlaces.id, workspaceId: cityTrackerPlaces.workspaceId })
    .from(cityTrackerPlaces)
    .where(and(eq(cityTrackerPlaces.status, "open"), isNotNull(cityTrackerPlaces.lastDay), lt(cityTrackerPlaces.lastDay, sql`${tomorrow}::date`)))
  const days = new Map<string, string>()
  let closed = 0
  for (const { id, workspaceId } of due) {
    const today = days.get(workspaceId) ?? siteDay(await siteTimeZone(workspaceId, database), at)
    days.set(workspaceId, today)
    const done = await database.transaction(async (tx) => {
      const [place] = await tx.select().from(cityTrackerPlaces).where(eq(cityTrackerPlaces.id, id)).for("update")
      return place ? closeOverdue(tx, place, at, today) : null
    })
    if (!done) continue
    closed += 1
    clearPublicDirectoryCache(workspaceId)
  }
  return closed
}
