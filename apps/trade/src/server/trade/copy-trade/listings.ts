import { and, eq, inArray, isNull, lt, or, sql } from "drizzle-orm"

import { db, type CustomShellDb } from "@/server/db"
import {
  readHyperliquidLeaderboard,
  type LeaderboardRead,
  type ListedWallet,
} from "@/server/protocols/hyperliquid/leaderboard"
import { theSettings } from "@/server/trade/copy-trade/settings"
import {
  tradeCopyTradeSettings,
  tradeTraderListings,
} from "@/server/trade/schema"

/**
 * The hourly read of the file behind Hyperliquid's leaderboard page.
 *
 * A read that fails, or that comes back as something else, changes nothing:
 * the last copy stays and the header says how old it is.
 */
const EVERY_MS = 60 * 60_000
const TRY_AGAIN_MS = 10 * 60_000

/**
 * A file with fewer than this share of the last one's wallets is not the list.
 * Its rows are still good rows and are kept. What it must not do is mark every
 * wallet it left out as gone.
 */
const SAME_LIST_SHARE = 0.5

type ReadFile = (
  onWallets: (wallets: ListedWallet[]) => Promise<void>
) => Promise<LeaderboardRead>

/**
 * Reads the file when an hour has passed, and says whether it did. Two
 * processes may both ask, as they do while a release swaps one worker for
 * another, and the row they both have to change lets only one through.
 */
export async function readListingsWhenDue(
  now: number = Date.now(),
  database: CustomShellDb = db,
  readFile: ReadFile = readHyperliquidLeaderboard
): Promise<boolean> {
  const settings = tradeCopyTradeSettings
  const claimed = await database
    .update(settings)
    .set({ fileTriedAt: new Date(now) })
    .where(
      and(
        theSettings,
        or(isNull(settings.fileReadAt), lt(settings.fileReadAt, new Date(now - EVERY_MS))),
        or(isNull(settings.fileTriedAt), lt(settings.fileTriedAt, new Date(now - TRY_AGAIN_MS)))
      )
    )
    .returning({ wallets: settings.fileWallets })
  if (claimed.length === 0) return false

  try {
    const seen: string[] = []
    const result = await readFile(async (wallets) => {
      seen.push(...(await saveListings(wallets, database)))
    })
    if (result.read === 0) {
      throw new Error("Hyperliquid's leaderboard file had no wallets Trade could read.")
    }
    const whole = result.complete && result.read >= claimed[0].wallets * SAME_LIST_SHARE
    if (!whole) {
      throw new Error(
        `Hyperliquid's leaderboard file held ${result.read.toLocaleString("en-US")} wallets, where the last one held ${claimed[0].wallets.toLocaleString("en-US")}.`
      )
    }
    await markGone(seen, database)
    await database
      .update(settings)
      .set({
        fileReadAt: new Date(now),
        fileError: null,
        fileWallets: result.read,
        fileSkipped: result.skipped,
      })
      .where(theSettings)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    console.warn("[copy-trade] the leaderboard file could not be read", message)
    await database
      .update(settings)
      .set({ fileError: message.slice(0, 500) })
      .where(theSettings)
  }
  return true
}

/** The columns the file fills, written only where one of them moved. */
const FILE_COLUMNS = [
  "name",
  "accountValue",
  "dayPnl",
  "dayPercent",
  "monthPnl",
  "monthPercent",
  "monthVolume",
  "allPnl",
  "allPercent",
  "allVolume",
] as const

async function saveListings(
  wallets: readonly ListedWallet[],
  database: CustomShellDb
): Promise<string[]> {
  // One address twice in a batch would make the whole insert fail.
  const rows = [...new Map(wallets.map((one) => [one.address, one])).values()]
  if (rows.length === 0) return []
  const table = tradeTraderListings
  const incoming = (column: (typeof FILE_COLUMNS)[number]) =>
    sql.raw(`excluded."${table[column].name}"`)
  const list = <Item>(items: readonly Item[], one: (item: Item) => ReturnType<typeof sql>) =>
    sql.join(items.map(one), sql`, `)
  await database
    .insert(table)
    .values(rows)
    .onConflictDoUpdate({
      target: table.address,
      set: {
        ...Object.fromEntries(FILE_COLUMNS.map((column) => [column, incoming(column)])),
        listed: true,
      },
      setWhere: sql`(${list(FILE_COLUMNS, (column) => sql`${table[column]}`)}, ${table.listed}) is distinct from (${list(FILE_COLUMNS, (column) => sql`${incoming(column)}`)}, true)`,
    })
  return rows.map((row) => row.address)
}

/** Marks the wallets the file no longer has. Their last figures stay. */
async function markGone(seen: readonly string[], database: CustomShellDb): Promise<void> {
  const still = new Set(seen)
  const listed = await database
    .select({ address: tradeTraderListings.address })
    .from(tradeTraderListings)
    .where(eq(tradeTraderListings.listed, true))
  const gone = listed.map((row) => row.address).filter((address) => !still.has(address))
  for (let at = 0; at < gone.length; at += 1_000) {
    await database
      .update(tradeTraderListings)
      .set({ listed: false })
      .where(inArray(tradeTraderListings.address, gone.slice(at, at + 1_000)))
  }
}
