import { eq } from "drizzle-orm"

import type { WidgetLayout } from "@/lib/admin-dashboard/overview-widgets"
import {
  COPY_TRADE_PAGE_BLOCK_TYPES,
  COPY_TRADE_PAGE_LOCKED,
  COPY_TRADE_PAGE_TOO_LONG,
  defaultCopyTradePage,
  withCopyTradeSections,
} from "@/lib/copy-trade/copy-trade-page"
import { readCopyTradeSections, type CopyTradeSections } from "@/lib/copy-trade/copy-trade-search"
import { readCopyTradeWidgets } from "@/lib/copy-trade/copy-trade-widgets"
import { readHiddenTraderColumns, type HidableTraderColumn } from "@/lib/copy-trade/trader-columns"
import { PAGE_MAX_LENGTH, storedPageBody, type StoredPage } from "@/lib/notes/page-body"
import { readCoverImages } from "@/lib/notes/page-cover"
import { db, type CustomShellDb } from "@/server/db"
import { tradeCopyTradePages } from "@/server/trade/schema"

/**
 * One admin's own Copy trade: the left page, the Overview's widgets, the
 * Dashboards block's rows and the table's hidden columns. Read and written
 * only by them. A locked page refuses a save here as well as on screen.
 */

const EMPTY_PAGE = JSON.stringify({ type: "doc", content: [{ type: "paragraph" }] })

/** The words cleaned to what the page may hold, always keeping its Dashboards block. */
function cleanPage(text: string) {
  const stored = storedPageBody(text, COPY_TRADE_PAGE_BLOCK_TYPES) || EMPTY_PAGE
  return JSON.stringify(withCopyTradeSections(JSON.parse(stored)))
}

const rowOf = async (userId: string, database: CustomShellDb) =>
  (await database.select().from(tradeCopyTradePages).where(eq(tradeCopyTradePages.userId, userId)))[0]

async function change(
  userId: string,
  values: Partial<Omit<typeof tradeCopyTradePages.$inferInsert, "userId">>,
  database: CustomShellDb
) {
  const updatedAt = new Date()
  await database
    .insert(tradeCopyTradePages)
    .values({ userId, ...values, updatedAt })
    .onConflictDoUpdate({ target: tradeCopyTradePages.userId, set: { ...values, updatedAt } })
}

export async function getCopyTradePage(userId: string, database: CustomShellDb = db): Promise<StoredPage> {
  const row = await rowOf(userId, database)
  return {
    body: row?.body ? cleanPage(row.body) : JSON.stringify(defaultCopyTradePage()),
    locked: row?.locked ?? false,
    coverUrl: row?.coverUrl ?? null,
    coverImages: readCoverImages(row?.coverImages),
  }
}

export async function saveCopyTradePageBody(userId: string, body: string, database: CustomShellDb = db) {
  if (body.length > PAGE_MAX_LENGTH) throw new Error(COPY_TRADE_PAGE_TOO_LONG)
  if ((await rowOf(userId, database))?.locked) throw new Error(COPY_TRADE_PAGE_LOCKED)
  await change(userId, { body: cleanPage(body) }, database)
}

export async function setCopyTradePageLock(userId: string, locked: boolean, database: CustomShellDb = db) {
  await change(userId, { locked }, database)
}

export async function setCopyTradePageCover(
  userId: string,
  cover: { coverUrl: string | null; coverImages: string[] },
  database: CustomShellDb = db
) {
  await change(userId, { coverUrl: cover.coverUrl, coverImages: readCoverImages(cover.coverImages) }, database)
}

export async function loadCopyTradeWidgets(userId: string, database: CustomShellDb = db): Promise<WidgetLayout> {
  return readCopyTradeWidgets((await rowOf(userId, database))?.widgets)
}

export async function saveCopyTradeWidgets(
  userId: string,
  layout: unknown,
  database: CustomShellDb = db
): Promise<WidgetLayout> {
  const widgets = readCopyTradeWidgets(layout)
  await change(userId, { widgets }, database)
  return widgets
}

export async function loadCopyTradeSections(
  userId: string,
  database: CustomShellDb = db
): Promise<CopyTradeSections> {
  const row = await rowOf(userId, database)
  return readCopyTradeSections(row?.hiddenSections, row?.sectionOrder)
}

/** Saves the rows hidden, their order, or both, and answers with what is stored. */
export async function saveCopyTradeSections(
  userId: string,
  given: { hidden?: unknown; order?: unknown },
  database: CustomShellDb = db
): Promise<CopyTradeSections> {
  const cleaned = readCopyTradeSections(given.hidden, given.order)
  await change(
    userId,
    {
      ...(given.hidden === undefined ? {} : { hiddenSections: cleaned.hidden }),
      ...(given.order === undefined ? {} : { sectionOrder: cleaned.order }),
    },
    database
  )
  return await loadCopyTradeSections(userId, database)
}

export async function loadHiddenTraderColumns(
  userId: string,
  database: CustomShellDb = db
): Promise<HidableTraderColumn[]> {
  return readHiddenTraderColumns((await rowOf(userId, database))?.hiddenColumns)
}

export async function saveHiddenTraderColumns(
  userId: string,
  hidden: unknown,
  database: CustomShellDb = db
): Promise<HidableTraderColumn[]> {
  const hiddenColumns = readHiddenTraderColumns(hidden)
  await change(userId, { hiddenColumns }, database)
  return hiddenColumns
}
