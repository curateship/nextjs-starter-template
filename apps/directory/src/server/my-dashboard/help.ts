import { HELP_PAGE_PATH } from "@/lib/my-dashboard/entries"
import type { FrontPageListedPage, FrontPageRow } from "@/lib/pages/front-page"
import { readVisiblePageBlocks } from "@/server/content/page-blocks"
import { readListedPages, readWrittenPageForViewer } from "@/server/content/pages"
import type { WrittenPage } from "@/server/content/written-pages"
import { db, type CustomShellDb } from "@/server/db"

/**
 * Help, on both dashboards (task directory/52, Part 38): the page the admin
 * wrote at /help in Admin, Pages. Its own switch there decides who reads it,
 * so one switched off is no Help entry. Whoever asks is signed in.
 */
export type HelpPage = { page: WrittenPage; blocks: FrontPageRow[]; listedPages: Record<string, FrontPageListedPage[]> }

/** Null for a page with only a title too: nothing is written on it, so there is nothing to open. */
async function written(siteId: string, database: CustomShellDb) {
  const found = await readWrittenPageForViewer(siteId, HELP_PAGE_PATH, true, database)
  if (found.status !== "ok") return null
  const blocks = await readVisiblePageBlocks(siteId, HELP_PAGE_PATH, database)
  return blocks.length || found.page.image ? { page: found.page, blocks } : null
}

export async function hasHelpPage(siteId: string, database: CustomShellDb = db): Promise<boolean> {
  return (await written(siteId, database)) !== null
}

export async function readHelpPage(siteId: string, database: CustomShellDb = db): Promise<HelpPage | null> {
  const found = await written(siteId, database)
  return found && { ...found, listedPages: await readListedPages(siteId, found.blocks, true, database) }
}
