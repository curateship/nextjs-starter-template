import { eq } from "drizzle-orm"

import { readCoverImages, SKY_COVER } from "@/lib/notes/page-cover"
import { PROJECT_ERRORS } from "@/lib/project/errors"
import { NEW_MY_PAGE } from "@/lib/project/note-blocks"
import { onlyMovesBlocks, storedNotesForCopy } from "@/lib/project/notes"
import { now } from "@/server/auth/security"
import { db } from "@/server/db"
import { requireMembership } from "@/server/project/access"
import { checkCoverPictures } from "@/server/project/cover"
import { projectMyPages } from "@/server/project/schema"

/**
 * An employee's own page at the left of My dashboard (Shell look, part 41,
 * 1 Jan 2027): words and "/" blocks, a cover and a lock, as the site admin's
 * page has. Every function here takes only the person asking and reads or
 * saves only their own row, so nobody else can reach it, the site admin
 * included.
 */

export type MyPage = {
  notes: string
  locked: boolean
  cover: { url: string | null; images: string[] }
}

export async function loadMyPage(userId: string, database = db): Promise<MyPage> {
  const [row] = await database.select().from(projectMyPages).where(eq(projectMyPages.userId, userId))
  return {
    notes: row?.notes || NEW_MY_PAGE,
    locked: row?.notesLocked ?? false,
    cover: row ? { url: row.coverUrl, images: readCoverImages(row.coverImages) } : { url: SKY_COVER, images: [] },
  }
}

async function save(userId: string, change: Partial<typeof projectMyPages.$inferInsert>, database: typeof db) {
  const next = { ...change, updatedAt: now() }
  await database
    .insert(projectMyPages)
    .values({ userId, ...next })
    .onConflictDoUpdate({ target: projectMyPages.userId, set: next })
}

/** The page's words and blocks. The check-in block is put back on a page sent without it. */
export async function setMyPage(userId: string, notes: string, database = db) {
  await requireMembership(userId, database)
  const page = await loadMyPage(userId, database)
  const kept = storedNotesForCopy(notes, { noTask: true, me: true })
  if (page.locked && !onlyMovesBlocks(page.notes, kept, { me: true })) throw new Error(PROJECT_ERRORS.adminPageLocked)
  await save(userId, { notes: kept }, database)
}

/** The cover as its row in the ⋮ saves it. A picture new to the page must be my own upload. */
export async function setMyPageCover(
  userId: string,
  { coverUrl, coverImages }: { coverUrl: string; coverImages: string[] },
  database = db
) {
  await requireMembership(userId, database)
  const { cover } = await loadMyPage(userId, database)
  await checkCoverPictures(userId, { url: coverUrl, images: coverImages }, cover, database)
  await save(userId, { coverUrl: coverUrl || null, coverImages }, database)
}

export async function setMyPageLock(userId: string, locked: boolean, database = db) {
  await requireMembership(userId, database)
  await save(userId, { notesLocked: locked }, database)
}
