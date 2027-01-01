import { and, eq, inArray } from "drizzle-orm"

import { readTraderFilters } from "@/lib/copy-trade/filters"
import { DEFAULT_TRADER_PERIOD, type TraderPeriod } from "@/lib/copy-trade/rules"
import { TRADER_VIEWS_SCREEN, type TraderScan } from "@/lib/copy-trade/scans"
import type { TraderRow } from "@/lib/copy-trade/trader"
import { db, type CustomShellDb } from "@/server/db"
import { listSavedViews } from "@/server/saved-views"
import { customShellSavedViews } from "@/server/schema"
import { loadTraderRows, pickTraders } from "@/server/trade/copy-trade/list"
import { loadTraderRules } from "@/server/trade/copy-trade/settings"
import { tradeTraderScans } from "@/server/trade/schema"

/**
 * The Trader scanner. A scan is a saved view of the Traders table, a name and
 * a set of its filters, plus who had passed when it was last opened. So a view
 * saved in the table is a scan on the left page, and the other way round.
 */

async function passing(
  userId: string,
  filters: Record<string, unknown>[],
  database: CustomShellDb
): Promise<string[][]> {
  const read = filters.map(readTraderFilters)
  const rules = await loadTraderRules(database)
  const rowsOf = new Map<TraderPeriod, TraderRow[]>()
  for (const one of read) {
    const period = one.period ?? DEFAULT_TRADER_PERIOD
    if (!rowsOf.has(period)) {
      rowsOf.set(period, await loadTraderRows(userId, period, { rules }, database))
    }
  }
  return read.map((one) =>
    pickTraders(rowsOf.get(one.period ?? DEFAULT_TRADER_PERIOD) ?? [], one)
      .slice(0, rules.tableShows)
      .map((row) => row.address)
  )
}

/** This admin's scans, each with how many traders passed since it was last opened. */
export async function loadTraderScans(userId: string, database: CustomShellDb = db): Promise<TraderScan[]> {
  const views = await listSavedViews(userId, TRADER_VIEWS_SCREEN, database)
  if (views.length === 0) return []
  const [now, seenRows] = await Promise.all([
    passing(userId, views.map((view) => view.filters), database),
    database
      .select()
      .from(tradeTraderScans)
      .where(inArray(tradeTraderScans.viewId, views.map((view) => view.id))),
  ])
  const seenBy = new Map(seenRows.map((row) => [row.viewId, new Set(row.seen)]))
  return views.map((view, at) => {
    const seen = seenBy.get(view.id)
    return {
      id: view.id,
      name: view.name,
      filters: view.filters,
      names: view.names,
      passing: now[at].length,
      // A scan nobody opened yet has nothing to compare with, so all are new.
      fresh: seen ? now[at].filter((address) => !seen.has(address)).length : now[at].length,
    }
  })
}

/** Opens a scan: says which traders are new in it, and counts them all as seen. */
export async function openTraderScan(
  userId: string,
  viewId: string,
  database: CustomShellDb = db
): Promise<{ fresh: string[] }> {
  const [view] = await database
    .select({ filters: customShellSavedViews.filters })
    .from(customShellSavedViews)
    .where(
      and(
        eq(customShellSavedViews.id, viewId),
        eq(customShellSavedViews.userId, userId),
        eq(customShellSavedViews.screen, TRADER_VIEWS_SCREEN)
      )
    )
  if (!view) return { fresh: [] }
  const [[passes], [before]] = await Promise.all([
    passing(userId, [view.filters], database),
    database.select().from(tradeTraderScans).where(eq(tradeTraderScans.viewId, viewId)),
  ])
  await database
    .insert(tradeTraderScans)
    .values({ viewId, seen: passes, seenAt: new Date() })
    .onConflictDoUpdate({ target: tradeTraderScans.viewId, set: { seen: passes, seenAt: new Date() } })
  const seen = new Set(before?.seen ?? [])
  return { fresh: passes.filter((address) => !seen.has(address)) }
}
