import type { WidgetLayout } from "@/lib/admin-dashboard/overview-widgets"
import {
  datingPageBlockTypes,
  defaultDatingPage,
  readDatingWidgetLayout,
  readSectionList,
  withDatingSectionsBlock,
  type DatingSections,
} from "@/lib/dating/dating-page"
import { PAGE_MAX_LENGTH, storedPageBody, type StoredPage } from "@/lib/notes/page-body"
import { readCoverImages } from "@/lib/notes/page-cover"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { listAccounts } from "@/server/dating/accounts"
import { memberIsOwner, type DatingMember } from "@/server/dating/members"
import { datePages } from "@/server/dating/schema"

/**
 * The Dating dashboard's left page, one per member per site: what is written
 * on it, its cover photo, its lock, and Overview's widget layout. Built as
 * the shell's Automations page is (`server/automations/page.ts`). Every
 * function takes the signed-in member (`requestMember`) and no id from the
 * browser, so a page is only ever read or written by its owner.
 */

export const DATING_PAGE_LOCKED = "The page is locked. Unlock it in the ⋮ to write on it."
export const DATING_PAGE_TOO_LONG = "The page is too long to save. Take something off it."

/** A page with nothing on it: one empty line. */
const EMPTY_PAGE = JSON.stringify({ type: "doc", content: [{ type: "paragraph" }] })

/** A page's words cleaned to what it may hold, its Dashboards block kept. */
function cleanPage(text: string) {
  const stored = storedPageBody(text, datingPageBlockTypes()) || EMPTY_PAGE
  return JSON.stringify(withDatingSectionsBlock(JSON.parse(stored)))
}

async function readRow(member: DatingMember, db: CustomShellDb) {
  const [row] = await db.select().from(datePages).where(memberIsOwner(datePages, member)).limit(1)
  return row ?? null
}

export async function getDatingPage(member: DatingMember, db: CustomShellDb = defaultDb): Promise<StoredPage> {
  const row = await readRow(member, db)
  // Only a page never saved starts with the standard blocks, for the apps set up now.
  const body = row?.body ? cleanPage(row.body) : JSON.stringify(defaultDatingPage((await listAccounts(member, db)).map((account) => account.app)))
  return {
    body,
    locked: row?.locked ?? false,
    coverUrl: row?.coverUrl ?? null,
    coverImages: readCoverImages(row?.coverImages),
  }
}

async function upsertPage(
  member: DatingMember,
  values: Partial<{
    body: string
    locked: boolean
    coverUrl: string | null
    coverImages: string[]
    widgets: WidgetLayout
    hiddenSections: string[]
    sectionOrder: string[]
  }>,
  db: CustomShellDb,
  now: Date
) {
  await db
    .insert(datePages)
    .values({ userId: member.userId, workspaceId: member.workspaceId, body: "", locked: false, coverUrl: null, ...values, updatedAt: now })
    .onConflictDoUpdate({ target: [datePages.userId, datePages.workspaceId], set: { ...values, updatedAt: now } })
}

/** Saves what is written, cleaned first. Refused while the page is locked. */
export async function saveDatingPageBody(member: DatingMember, body: string, db: CustomShellDb = defaultDb, now: Date = new Date()) {
  if (body.length > PAGE_MAX_LENGTH) throw new Error(DATING_PAGE_TOO_LONG)
  const row = await readRow(member, db)
  if (row?.locked) throw new Error(DATING_PAGE_LOCKED)
  await upsertPage(member, { body: cleanPage(body) }, db, now)
}

export async function setDatingPageLock(member: DatingMember, locked: boolean, db: CustomShellDb = defaultDb, now: Date = new Date()) {
  await upsertPage(member, { locked }, db, now)
}

/** The cover picked (none, the sky or a picture) and the page's pictures, saved together. */
export async function setDatingPageCover(
  member: DatingMember,
  cover: { coverUrl: string | null; coverImages: string[] },
  db: CustomShellDb = defaultDb,
  now: Date = new Date()
) {
  await upsertPage(member, cover, db, now)
}

/** Overview's layout; a member who never changed it has the starting widgets. */
export async function getDatingWidgets(member: DatingMember, db: CustomShellDb = defaultDb): Promise<WidgetLayout> {
  const row = await readRow(member, db)
  return readDatingWidgetLayout(row?.widgets)
}

/** Saves Overview's layout, cleaned, and answers with it as stored. */
export async function saveDatingWidgets(
  member: DatingMember,
  layout: unknown,
  db: CustomShellDb = defaultDb,
  now: Date = new Date()
): Promise<WidgetLayout> {
  const widgets = readDatingWidgetLayout(layout)
  await upsertPage(member, { widgets }, db, now)
  return widgets
}

/** The Dashboards block's hidden rows and their order. */
export async function getDatingSections(member: DatingMember, db: CustomShellDb = defaultDb): Promise<DatingSections> {
  const row = await readRow(member, db)
  return { hidden: readSectionList(row?.hiddenSections), order: readSectionList(row?.sectionOrder) }
}

/** Saves which rows the Dashboards block hides, cleaned, and answers with them. */
export async function saveDatingHiddenSections(member: DatingMember, hidden: unknown, db: CustomShellDb = defaultDb, now: Date = new Date()) {
  const hiddenSections = readSectionList(hidden)
  await upsertPage(member, { hiddenSections }, db, now)
  return hiddenSections
}

/** Saves the Dashboards block's dragged order, cleaned, and answers with it. */
export async function saveDatingSectionOrder(member: DatingMember, order: unknown, db: CustomShellDb = defaultDb, now: Date = new Date()) {
  const sectionOrder = readSectionList(order)
  await upsertPage(member, { sectionOrder }, db, now)
  return sectionOrder
}
