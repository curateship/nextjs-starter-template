import { and, desc, eq, ne } from "drizzle-orm"
import sharp from "sharp"

import type { Day } from "@/lib/fitness/dates"
import { FITNESS_ERRORS } from "@/lib/fitness/errors"
import { now, uuid } from "@/server/auth/security"
import { db } from "@/server/db"
import { type FitnessDb } from "@/server/fitness/access"
import { keptPhotoDay } from "@/server/fitness/kept"
import { fitnessCoachClients, fitnessPhotoSessions } from "@/server/fitness/schema"
import { deleteFromR2, getFromR2, uploadToR2 } from "@/server/media/storage"

/**
 * Before and after photos. They are the most private thing in the app, so:
 *
 * - The storage key never leaves the server. The browser only ever sees
 *   `/api/fitness/photos/<session>/<slot>`, and that address checks who is
 *   asking on every request (`src/routes/api/fitness/photos.$sessionId.$slot.ts`).
 * - Only the owner can read them, plus a coach the owner switched photos on for.
 * - The key is an unguessable id under `fitness-photos/`. The bucket's public
 *   address could serve it to someone who knew the key, but nobody is ever
 *   told the key.
 */

export const PHOTO_SLOTS = ["front", "side", "back"] as const
export type PhotoSlot = (typeof PHOTO_SLOTS)[number]
export const PHOTO_MAX_BYTES = 15 * 1024 * 1024
type PhotoType = "image/jpeg" | "image/png" | "image/webp" | "image/heic" | "image/heif"

/** The photo type the file's first bytes show, or null for anything that isn't one. */
export function imageTypeOf(data: Uint8Array): PhotoType | null {
  const text = (from: number, to: number) => String.fromCharCode(...data.subarray(from, to))
  if (data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return "image/jpeg"
  if (data[0] === 0x89 && text(1, 4) === "PNG") return "image/png"
  if (text(0, 4) === "RIFF" && text(8, 12) === "WEBP") return "image/webp"
  if (text(4, 8) === "ftyp") {
    const brand = text(8, 12)
    if (["heic", "heix", "hevc", "hevx"].includes(brand)) return "image/heic"
    if (["mif1", "msf1", "heif"].includes(brand)) return "image/heif"
  }
  return null
}

/** Where photos are written. Tests hand in a fake so they never reach the bucket. */
export type PhotoStorage = {
  put: (path: string, data: Uint8Array, mimeType: string) => Promise<void>
  remove: (path: string) => Promise<void>
}
type ReadablePhotoStorage = PhotoStorage & { read: (path: string) => Promise<Uint8Array> }

export const photoBucket: ReadablePhotoStorage = {
  read: async (path) => {
    const object = await getFromR2(path)
    if (!object.Body) throw new Error("The photo is empty")
    return new Uint8Array(await object.Body.transformToByteArray())
  },
  put: async (path, data, mimeType) => {
    await uploadToR2(path, data, mimeType)
  },
  remove: async (path) => {
    await deleteFromR2(path)
  },
}

type SessionRow = typeof fitnessPhotoSessions.$inferSelect

export type PhotoSession = {
  id: string
  day: Day
  bodyweightKg: number | null
  chestCm: number | null
  waistCm: number | null
  hipsCm: number | null
  armCm: number | null
  thighCm: number | null
  note: string
  photos: Record<PhotoSlot, string | null>
}

function keyColumn(slot: PhotoSlot) {
  return slot === "front" ? "frontKey" : slot === "side" ? "sideKey" : "backKey"
}

function smallKeyColumn(slot: PhotoSlot) {
  return slot === "front" ? "frontSmallKey" : slot === "side" ? "sideSmallKey" : "backSmallKey"
}

/** Every file a photo day keeps in storage: its photos and their small copies. */
export function photoDayFiles(row: SessionRow) {
  return PHOTO_SLOTS.flatMap((slot) => [row[keyColumn(slot)], row[smallKeyColumn(slot)]]).filter((key): key is string => Boolean(key))
}

function toSession(row: SessionRow): PhotoSession {
  const address = (slot: PhotoSlot) =>
    row[keyColumn(slot)] ? `/api/fitness/photos/${row.id}/${slot}?v=${encodeURIComponent(row[keyColumn(slot)]!.slice(-8))}` : null
  return {
    id: row.id,
    day: row.day,
    bodyweightKg: row.bodyweightKg,
    chestCm: row.chestCm,
    waistCm: row.waistCm,
    hipsCm: row.hipsCm,
    armCm: row.armCm,
    thighCm: row.thighCm,
    note: row.note,
    photos: { front: address("front"), side: address("side"), back: address("back") },
  }
}

/** True when the actor may see this person's photos. */
export async function canSeePhotos(actorId: string, personId: string, database: FitnessDb = db) {
  if (actorId === personId) return true
  const [link] = await database
    .select({ allowed: fitnessCoachClients.photosAllowed, acceptedAt: fitnessCoachClients.acceptedAt })
    .from(fitnessCoachClients)
    .where(and(eq(fitnessCoachClients.coachUserId, actorId), eq(fitnessCoachClients.clientUserId, personId)))
    .limit(1)
  return Boolean(link?.allowed && link.acceptedAt)
}

export async function listPhotoSessions(actorId: string, personId: string, database: FitnessDb = db) {
  if (!(await canSeePhotos(actorId, personId, database))) throw new Error(FITNESS_ERRORS.photoNotFound)
  const rows = await database
    .select()
    .from(fitnessPhotoSessions)
    .where(and(eq(fitnessPhotoSessions.userId, personId), keptPhotoDay))
    .orderBy(desc(fitnessPhotoSessions.day), desc(fitnessPhotoSessions.createdAt))
  return rows.map(toSession)
}

type PhotoSessionInput = Omit<PhotoSession, "id" | "photos">

async function ownSession(userId: string, sessionId: string, database: FitnessDb) {
  const [row] = await database
    .select()
    .from(fitnessPhotoSessions)
    .where(and(eq(fitnessPhotoSessions.id, sessionId), eq(fitnessPhotoSessions.userId, userId), keptPhotoDay))
    .limit(1)
  if (!row) throw new Error(FITNESS_ERRORS.photoNotFound)
  return row
}

/** One photo day a date. Two made on one date before this rule stay as they are. */
async function refuseTakenDay(userId: string, day: Day, except: string | null, database: FitnessDb) {
  const [taken] = await database
    .select({ id: fitnessPhotoSessions.id })
    .from(fitnessPhotoSessions)
    .where(
      and(
        eq(fitnessPhotoSessions.userId, userId),
        eq(fitnessPhotoSessions.day, day),
        except ? ne(fitnessPhotoSessions.id, except) : undefined,
        keptPhotoDay
      )
    )
    .limit(1)
  if (taken) throw new Error(FITNESS_ERRORS.photoDayTaken)
}

export async function createPhotoSession(userId: string, input: PhotoSessionInput, database: FitnessDb = db) {
  await refuseTakenDay(userId, input.day, null, database)
  const [row] = await database
    .insert(fitnessPhotoSessions)
    .values({ id: uuid(), userId, ...input, note: input.note.trim(), createdAt: now() })
    .returning()
  return toSession(row)
}

export async function updatePhotoSession(
  userId: string,
  sessionId: string,
  input: Partial<PhotoSessionInput>,
  database: FitnessDb = db
) {
  const was = await ownSession(userId, sessionId, database)
  if (input.day !== undefined && input.day !== was.day) await refuseTakenDay(userId, input.day, sessionId, database)
  const [row] = await database
    .update(fitnessPhotoSessions)
    .set({ ...input, ...(input.note !== undefined ? { note: input.note.trim() } : {}) })
    .where(eq(fitnessPhotoSessions.id, sessionId))
    .returning()
  return toSession(row)
}

/** Puts one photo in a slot, replacing and deleting whatever was there. */
export async function savePhoto(
  userId: string,
  input: { sessionId: string; slot: PhotoSlot; mimeType: string; data: Uint8Array },
  database: FitnessDb = db,
  storage: PhotoStorage = photoBucket
) {
  if (input.data.byteLength > PHOTO_MAX_BYTES) throw new Error(FITNESS_ERRORS.photoTooBig)
  // The browser's word for the file's type is not trusted: the type stored and
  // later served is read from the file's own first bytes.
  const mimeType = imageTypeOf(input.data)
  if (!mimeType) throw new Error(FITNESS_ERRORS.photoType)
  const column = keyColumn(input.slot)
  const before = (await ownSession(userId, input.sessionId, database))[column]
  const key = `fitness-photos/${userId}/${uuid()}`
  await storage.put(key, input.data, mimeType)
  try {
    return await fillSlot(userId, input.sessionId, input.slot, key, before, database, storage)
  } catch (error) {
    await storage.remove(key).catch(() => undefined)
    throw error
  }
}

/**
 * Puts a new photo, or none, in a slot and then deletes what was there. The day
 * is held while the slot is read and changed. When `before` is given and the
 * slot holds something else by now, such as a photo swapped in during the
 * upload, it is refused: the file deleted would be one nobody replaced.
 */
async function fillSlot(
  userId: string,
  sessionId: string,
  slot: PhotoSlot,
  key: string | null,
  before: string | null | undefined,
  database: FitnessDb,
  storage: PhotoStorage
) {
  const column = keyColumn(slot)
  const { old, saved } = await database.transaction(async (tx) => {
    await tx.select({ id: fitnessPhotoSessions.id }).from(fitnessPhotoSessions).where(eq(fitnessPhotoSessions.id, sessionId)).for("update")
    const row = await ownSession(userId, sessionId, tx)
    if (before !== undefined && row[column] !== before) throw new Error(FITNESS_ERRORS.photoPlaceChanged)
    const [changed] = await tx
      .update(fitnessPhotoSessions)
      .set({ [column]: key, [smallKeyColumn(slot)]: null })
      .where(eq(fitnessPhotoSessions.id, sessionId))
      .returning()
    return { old: [row[column], row[smallKeyColumn(slot)]], saved: changed }
  })
  for (const file of old) if (file) await storage.remove(file).catch(() => undefined)
  return toSession(saved)
}

/** Puts two of a day's photos in each other's place, for a side saved as a front. An empty place is a move. */
export async function swapPhotos(userId: string, sessionId: string, from: PhotoSlot, to: PhotoSlot, database: FitnessDb = db) {
  await ownSession(userId, sessionId, database)
  const [saved] = await database
    .update(fitnessPhotoSessions)
    // The columns read the row as it was before the update, so neither needs the other's old value first.
    .set({
      [keyColumn(from)]: fitnessPhotoSessions[keyColumn(to)],
      [keyColumn(to)]: fitnessPhotoSessions[keyColumn(from)],
      [smallKeyColumn(from)]: fitnessPhotoSessions[smallKeyColumn(to)],
      [smallKeyColumn(to)]: fitnessPhotoSessions[smallKeyColumn(from)],
    })
    .where(eq(fitnessPhotoSessions.id, sessionId))
    .returning()
  return toSession(saved)
}

export async function removePhoto(
  userId: string,
  sessionId: string,
  slot: PhotoSlot,
  database: FitnessDb = db,
  storage: PhotoStorage = photoBucket
) {
  return fillSlot(userId, sessionId, slot, null, undefined, database, storage)
}

/** The photo day a photo is on, for the actor allowed to see it, or null. */
async function visibleSession(actorId: string, sessionId: string, database: FitnessDb) {
  const [row] = await database
    .select()
    .from(fitnessPhotoSessions)
    .where(and(eq(fitnessPhotoSessions.id, sessionId), keptPhotoDay))
    .limit(1)
  return row && (await canSeePhotos(actorId, row.userId, database)) ? row : null
}

/** The storage key behind one photo, for the actor allowed to see it, or null. */
export async function photoKeyFor(actorId: string, sessionId: string, slot: PhotoSlot, database: FitnessDb = db) {
  return (await visibleSession(actorId, sessionId, database))?.[keyColumn(slot)] ?? null
}

/** Twice the widest box a list draws, for a phone's sharper screen. */
const SMALL_WIDTH = 480
/** A 50 megapixel phone photo is read; anything past it is served as it is. */
const MAX_INPUT_PIXELS = 60_000_000

/** The cuts running now, so a list asking twice for one photo makes one copy. */
const cutting = new Map<string, Promise<string>>()

/**
 * The storage key of a photo's small copy, behind the same check as the photo
 * itself. It is cut the first time a list asks, so photos from before have
 * one too. One that can't be cut, such as a HEIC the server can't read, is
 * served whole.
 */
export async function smallPhotoKeyFor(
  actorId: string,
  sessionId: string,
  slot: PhotoSlot,
  database: FitnessDb = db,
  storage: ReadablePhotoStorage = photoBucket
) {
  const row = await visibleSession(actorId, sessionId, database)
  const key = row?.[keyColumn(slot)]
  if (!row || !key) return null
  const ready = row[smallKeyColumn(slot)]
  if (ready) return ready
  const running = cutting.get(key)
  if (running) return running
  const started = cutSmall(row, slot, key, database, storage)
    .catch(() => key)
    .finally(() => cutting.delete(key))
  cutting.set(key, started)
  return started
}

async function cutSmall(row: SessionRow, slot: PhotoSlot, key: string, database: FitnessDb, storage: ReadablePhotoStorage) {
  const whole = await storage.read(key)
  // `rotate` with no angle turns the photo the way the camera was held.
  const data = await sharp(whole, { limitInputPixels: MAX_INPUT_PIXELS })
    .rotate()
    .resize({ width: SMALL_WIDTH, withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer()
    .catch(() => null)
  // One that can't be cut is its own small copy, so it isn't tried at every look.
  const small = data ? `fitness-photos/${row.userId}/${uuid()}` : key
  if (data) await storage.put(small, new Uint8Array(data), "image/webp")
  const column = keyColumn(slot)
  const [saved] = await database
    .update(fitnessPhotoSessions)
    .set({ [smallKeyColumn(slot)]: small })
    .where(and(eq(fitnessPhotoSessions.id, row.id), eq(fitnessPhotoSessions[column], key)))
    .returning({ id: fitnessPhotoSessions.id })
  // The photo was replaced, moved or deleted while its copy was being cut.
  if (!saved && small !== key) await storage.remove(small).catch(() => undefined)
  return saved ? small : key
}
