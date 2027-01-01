import { and, eq } from "drizzle-orm"

import { FITNESS_ERRORS } from "@/lib/fitness/errors"
import {
  PROGRAMS_PAGE_BLOCK_TYPES,
  PROGRAM_PAGE_BLOCK_TYPES,
  defaultProgramPage,
  defaultProgramsPage,
  withProgramsSectionsBlock,
} from "@/lib/fitness/program-pages"
import { PROGRAMS_SECTIONS, type ProgramsSection } from "@/lib/fitness/programs-search"
import { PAGE_MAX_LENGTH, storedPageBody, type StoredPage } from "@/lib/notes/page-body"
import { SKY_COVER, readCoverImages } from "@/lib/notes/page-cover"
import { now } from "@/server/auth/security"
import { db } from "@/server/db"
import { programFor, type FitnessDb } from "@/server/fitness/access"
import { fitnessProgramPages, fitnessPrograms, fitnessProgramsPages } from "@/server/fitness/schema"
import { isOwnedImageUrl } from "@/server/media/library"

/**
 * The two left pages (Tyler, 1 Jan 2027, fix F6 and pick 21), each person's
 * own. A program's cover is the program's banner, so everyone who opens the
 * program sees the same one; what is written beside it is each person's.
 */

const EMPTY_PAGE = JSON.stringify({ type: "doc", content: [{ type: "paragraph" }] })

type Cover = { coverUrl: string | null; coverImages: string[] }

/** A cover is the sky, one already on this page, or the person's own upload. */
async function checkCover(userId: string, next: Cover, held: Cover, database: FitnessDb) {
  const known = new Set([SKY_COVER, held.coverUrl, ...held.coverImages])
  for (const url of new Set([next.coverUrl, ...next.coverImages])) {
    if (!url || known.has(url)) continue
    if (!(await isOwnedImageUrl(userId, url, database))) throw new Error(FITNESS_ERRORS.pictureNotYours)
  }
}

async function programPageRow(userId: string, programId: string, database: FitnessDb) {
  const [row] = await database
    .select()
    .from(fitnessProgramPages)
    .where(and(eq(fitnessProgramPages.userId, userId), eq(fitnessProgramPages.programId, programId)))
    .limit(1)
  return row
}

export async function getProgramPage(userId: string, programId: string, database: FitnessDb = db): Promise<StoredPage> {
  const program = await programFor(userId, programId, database)
  const row = await programPageRow(userId, programId, database)
  return {
    body: row?.body || JSON.stringify(defaultProgramPage({ notes: program.userId === userId })),
    locked: row?.locked ?? false,
    coverUrl: program.bannerUrl,
    coverImages: readCoverImages(row?.coverImages),
  }
}

async function upsertProgramPage(
  userId: string,
  programId: string,
  values: Partial<{ body: string; locked: boolean; coverImages: string[] }>,
  database: FitnessDb
) {
  const at = now()
  await database
    .insert(fitnessProgramPages)
    .values({ userId, programId, body: "", locked: false, coverImages: [], ...values, updatedAt: at })
    .onConflictDoUpdate({
      target: [fitnessProgramPages.userId, fitnessProgramPages.programId],
      set: { ...values, updatedAt: at },
    })
}

export async function saveProgramPageBody(userId: string, programId: string, body: string, database: FitnessDb = db) {
  if ((await getProgramPage(userId, programId, database)).locked) throw new Error(FITNESS_ERRORS.pageLocked)
  // An emptied page is kept as one empty line, or the starting blocks would come back.
  const stored = storedPageBody(body.slice(0, PAGE_MAX_LENGTH), PROGRAM_PAGE_BLOCK_TYPES) || EMPTY_PAGE
  await upsertProgramPage(userId, programId, { body: stored }, database)
}

export async function setProgramPageLock(userId: string, programId: string, locked: boolean, database: FitnessDb = db) {
  await programFor(userId, programId, database)
  await upsertProgramPage(userId, programId, { locked }, database)
}

export async function setProgramPageCover(userId: string, programId: string, cover: Cover, database: FitnessDb = db) {
  const program = await programFor(userId, programId, database, { forChange: true })
  await checkCover(userId, cover, await getProgramPage(userId, programId, database), database)
  await upsertProgramPage(userId, programId, { coverImages: cover.coverImages }, database)
  if (cover.coverUrl !== program.bannerUrl) {
    await database
      .update(fitnessPrograms)
      .set({ bannerUrl: cover.coverUrl, updatedAt: now() })
      .where(eq(fitnessPrograms.id, programId))
  }
}

export type ProgramsSections = { hidden: ProgramsSection[]; order: ProgramsSection[] }

const readSections = (value: unknown): ProgramsSection[] =>
  Array.isArray(value)
    ? PROGRAMS_SECTIONS.filter((section) => section !== "overview" && value.includes(section)).sort(
        (a, b) => value.indexOf(a) - value.indexOf(b)
      )
    : []

const cleanProgramsPage = (text: string) =>
  JSON.stringify(withProgramsSectionsBlock(JSON.parse(storedPageBody(text, PROGRAMS_PAGE_BLOCK_TYPES) || EMPTY_PAGE)))

async function programsPageRow(userId: string, database: FitnessDb) {
  const [row] = await database.select().from(fitnessProgramsPages).where(eq(fitnessProgramsPages.userId, userId)).limit(1)
  return row
}

/** The Programs dashboard's page, the Dashboards block's rows and Overview's saved layout, from one read. */
export async function getProgramsPage(userId: string, database: FitnessDb = db) {
  const row = await programsPageRow(userId, database)
  const page: StoredPage = {
    body: row?.body ? cleanProgramsPage(row.body) : JSON.stringify(defaultProgramsPage()),
    locked: row?.locked ?? false,
    coverUrl: row?.coverUrl ?? null,
    coverImages: readCoverImages(row?.coverImages),
  }
  return {
    page,
    sections: { hidden: readSections(row?.sections.hidden), order: readSections(row?.sections.order) },
    widgets: row?.widgets ?? null,
  }
}

export async function upsertProgramsPage(
  userId: string,
  values: Partial<Omit<typeof fitnessProgramsPages.$inferInsert, "userId" | "updatedAt">>,
  database: FitnessDb = db
) {
  const at = now()
  await database
    .insert(fitnessProgramsPages)
    .values({ userId, body: "", locked: false, coverImages: [], sections: {}, ...values, updatedAt: at })
    .onConflictDoUpdate({ target: fitnessProgramsPages.userId, set: { ...values, updatedAt: at } })
}

export async function saveProgramsPageBody(userId: string, body: string, database: FitnessDb = db) {
  if ((await getProgramsPage(userId, database)).page.locked) throw new Error(FITNESS_ERRORS.pageLocked)
  await upsertProgramsPage(userId, { body: cleanProgramsPage(body.slice(0, PAGE_MAX_LENGTH)) }, database)
}

export async function setProgramsPageCover(userId: string, cover: Cover, database: FitnessDb = db) {
  await checkCover(userId, cover, (await getProgramsPage(userId, database)).page, database)
  await upsertProgramsPage(userId, cover, database)
}

export async function saveProgramsSections(userId: string, sections: ProgramsSections, database: FitnessDb = db) {
  await upsertProgramsPage(
    userId,
    { sections: { hidden: readSections(sections.hidden), order: readSections(sections.order) } },
    database
  )
}
