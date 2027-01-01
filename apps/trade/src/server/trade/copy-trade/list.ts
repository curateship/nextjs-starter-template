import { and, count, desc, eq, gt, ilike, inArray, isNotNull, isNull, ne, notInArray, or, sql } from "drizzle-orm"

import {
  matchesTraderFilters,
  TRADER_LISTS,
  traderListOf,
  type TraderFilters,
  type TraderListKey,
  type TraderOrder,
} from "@/lib/copy-trade/filters"
import { hearingNow, readListenState } from "@/lib/copy-trade/listen-state"
import { accountAgeDays, whyNotRanked, wonPer100 } from "@/lib/copy-trade/ranking"
import { compareByRating, ratingOf } from "@/lib/copy-trade/rating"
import { DEFAULT_TRADER_PERIOD, type TraderPeriod, type TraderRules } from "@/lib/copy-trade/rules"
import { firstTraderOrder, sortTraders } from "@/lib/copy-trade/sort-traders"
import { styleKeys } from "@/lib/copy-trade/style-labels"
import type { RunningCopy, TraderFigures, TraderFolder, TraderList, TraderRow } from "@/lib/copy-trade/trader"
import { shortAddress } from "@/lib/copy-trade/trader-names"
import { db, type CustomShellDb } from "@/server/db"
import { downloadFields, downloadOf, type DownloadFacts } from "@/server/trade/copy-trade/downloads"
import { rankFactsOf } from "@/server/trade/copy-trade/figures"
import { countReading, traderReadLimit } from "@/server/trade/copy-trade/reader"
import { loadTraderRules, theSettings } from "@/server/trade/copy-trade/settings"
import {
  tradeCopies,
  tradeCopyTradeSettings,
  tradeTraderFolders,
  tradeTraderHidden,
  tradeTraderListings,
  tradeTraderMarks,
  tradeTraderRecords,
  tradeWallets,
} from "@/server/trade/schema"

/**
 * The rows of the Traders table. Every wallet Trade has read is a row, ranked
 * or not; the filters decide which of them show. Nothing here asks
 * Hyperliquid anything.
 */

const records = tradeTraderRecords
const listings = tradeTraderListings
const marks = tradeTraderMarks

/** Names in Hyperliquid's file a search also looks through, read by Trade or not. */
const MOST_NAMES_FOUND = 50

/** One period out of the stored figures, so the rest never leaves the database. */
const figuresOf = (period: TraderPeriod) =>
  sql<TraderFigures | null>`${records.figures} -> ${period}`

const recordFields = (period: TraderPeriod) => ({
  address: records.address,
  kind: records.kind,
  masterAddress: records.masterAddress,
  ...downloadFields,
  accountValue: records.accountValue,
  monthVolume: records.monthVolume,
  allPnl: records.allPnl,
  firstDay: records.firstDay,
  recordStart: records.recordStart,
  figures: figuresOf(period),
  // The style labels are about the last 90 days, whichever period shows.
  styleFigures: figuresOf("90"),
  allTrades: sql<number>`coalesce((${records.figures} -> 'all' ->> 'trades')::int, 0)`,
})

type RecordFields = {
  address: string
  kind: (typeof records.$inferSelect)["kind"]
  masterAddress: string | null
  accountValue: number | null
  monthVolume: number | null
  allPnl: number | null
  firstDay: number | null
  recordStart: number | null
  figures: TraderFigures | null
  styleFigures: TraderFigures | null
  allTrades: number
} & DownloadFacts

const notRead = (address: string, touched: boolean): RecordFields => ({
  address,
  kind: null,
  masterAddress: null,
  readAt: null,
  triedAt: null,
  readError: null,
  progress: null,
  keepsTrades: false,
  touched,
  accountValue: null,
  monthVolume: null,
  allPnl: null,
  firstDay: null,
  recordStart: null,
  figures: null,
  styleFigures: null,
  allTrades: 0,
})

type Mark = Pick<typeof marks.$inferSelect, "followingSince" | "folderId" | "addedAt">

function rowOf(
  record: RecordFields,
  listing: typeof listings.$inferSelect | null,
  mark: Mark | undefined,
  hidden: boolean,
  running: RunningCopy[],
  { period, rules, now }: { period: TraderPeriod; rules: TraderRules; now: number }
): TraderRow {
  const facts = rankFactsOf(record, listing, record.figures, record.allTrades, period)
  const ageDays = accountAgeDays(record.firstDay, now)
  return {
    address: record.address,
    name: listing?.name ?? null,
    vault: record.kind === "vault",
    rating: ratingOf({ ...facts, ageDays }, rules),
    won: facts.won,
    trades: facts.trades,
    averageUsd: record.figures?.averageUsd ?? 0,
    averageWin: facts.averageWin,
    averageLoss: facts.averageLoss,
    ageDays,
    accountValue: facts.accountValue,
    made: facts.made,
    worstStretch: record.figures?.worstStretch ?? null,
    styles: record.styleFigures ? styleKeys(record.styleFigures, rules) : [],
    download: downloadOf(record, now),
    folderId: mark?.folderId ?? null,
    following: Boolean(mark?.followingSince),
    added: Boolean(mark?.addedAt),
    hidden,
    running,
    whyNot: record.masterAddress
      ? `Counted together with ${shortAddress(record.masterAddress)}, the wallet it is linked to.`
      : whyNotRanked(facts, rules, period, now),
  }
}

/** Every wallet known for one period, before any filter. */
export async function loadTraderRows(
  userId: string,
  period: TraderPeriod,
  {
    now = Date.now(),
    rules,
    search,
  }: { now?: number; rules: TraderRules; search?: string },
  database: CustomShellDb = db
): Promise<TraderRow[]> {
  const [marked, hiddenRows, copies] = await Promise.all([
    database
      .select({
        address: marks.address,
        followingSince: marks.followingSince,
        folderId: marks.folderId,
        addedAt: marks.addedAt,
      })
      .from(marks)
      .where(
        and(
          eq(marks.userId, userId),
          or(isNotNull(marks.followingSince), isNotNull(marks.folderId), isNotNull(marks.addedAt))
        )
      ),
    database.select({ address: tradeTraderHidden.address }).from(tradeTraderHidden),
    runningCopies(userId, database),
  ])
  const markOf = new Map(marked.map((mark) => [mark.address, mark]))
  const hidden = new Set(hiddenRows.map((row) => row.address))
  const picked = [...new Set([...markOf.keys(), ...hidden, ...copies.keys()])]

  const read = await database
    .select({ record: recordFields(period), listing: listings })
    .from(records)
    .leftJoin(listings, eq(listings.address, records.address))
    .where(
      and(
        isNotNull(records.readAt),
        // A linked wallet is counted in the wallet it belongs to. It has a row
        // of its own only when somebody marked it.
        picked.length > 0
          ? or(isNull(records.masterAddress), inArray(records.address, picked))
          : isNull(records.masterAddress)
      )
    )
  const known = new Set(read.map((row) => row.record.address))

  const missing = picked.filter((address) => !known.has(address))
  const found = missing.length || search
    ? await database
        .select()
        .from(listings)
        .where(
          or(
            missing.length > 0 ? inArray(listings.address, missing) : undefined,
            search
              ? inArray(
                  listings.address,
                  database
                    .select({ address: listings.address })
                    .from(listings)
                    .where(namedLike(search))
                    .limit(MOST_NAMES_FOUND)
                )
              : undefined
          )
        )
    : []
  const listingOf = new Map(found.map((listing) => [listing.address, listing]))
  const unread = [...new Set([...missing, ...listingOf.keys()])].filter((address) => !known.has(address))

  const context = { period, rules, now }
  const row = (record: RecordFields, listing: typeof listings.$inferSelect | null) =>
    rowOf(
      record,
      listing,
      markOf.get(record.address),
      hidden.has(record.address),
      copies.get(record.address) ?? [],
      context
    )
  return [
    ...read.map(({ record, listing }) => row(record, listing)),
    ...unread.map((address) => {
      const mark = markOf.get(address)
      return row(notRead(address, Boolean(mark?.followingSince || mark?.addedAt)), listingOf.get(address) ?? null)
    }),
  ]
}

/** A name or an address holding what was typed, whatever signs are in it. */
function namedLike(search: string) {
  const typed = `%${search.trim().replace(/[\\%_]/g, "\\$&")}%`
  return or(ilike(listings.name, typed), ilike(listings.address, typed))
}

export async function loadTraderFolders(userId: string, database: CustomShellDb = db): Promise<TraderFolder[]> {
  return await database
    .select({
      id: tradeTraderFolders.id,
      name: tradeTraderFolders.name,
      traders: count(marks.address),
    })
    .from(tradeTraderFolders)
    .leftJoin(marks, eq(marks.folderId, tradeTraderFolders.id))
    .where(eq(tradeTraderFolders.userId, userId))
    .groupBy(tradeTraderFolders.id, tradeTraderFolders.name)
    .orderBy(sql`lower(${tradeTraderFolders.name})`)
}

/** This account's copies that run or are paused, by the trader copied. */
async function runningCopies(userId: string, database: CustomShellDb): Promise<Map<string, RunningCopy[]>> {
  const copies = await database
    .select({ id: tradeCopies.id, address: tradeCopies.traderAddress, kind: tradeWallets.kind })
    .from(tradeCopies)
    .leftJoin(
      tradeWallets,
      and(eq(tradeWallets.userId, tradeCopies.copierUserId), eq(tradeWallets.id, tradeCopies.copierWalletId))
    )
    .where(
      and(
        eq(tradeCopies.copierUserId, userId),
        isNotNull(tradeCopies.traderAddress),
        ne(tradeCopies.status, "stopped")
      )
    )
    .orderBy(desc(tradeCopies.createdAt))
  const by = new Map<string, RunningCopy[]>()
  for (const { id, address, kind } of copies) {
    if (!address) continue
    by.set(address, [...(by.get(address) ?? []), { id, money: kind === "live" ? "real" : "practice" }])
  }
  return by
}

/**
 * Why each of these wallets is out of Winners, by address. One that passes, or
 * that Trade has not read yet, is left out.
 */
export async function whyOutOfWinners(
  addresses: readonly string[],
  database: CustomShellDb = db,
  now: number = Date.now()
): Promise<Map<string, string>> {
  if (addresses.length === 0) return new Map()
  const [rules, read] = await Promise.all([
    loadTraderRules(database),
    database
      .select({ record: recordFields(DEFAULT_TRADER_PERIOD), listing: listings })
      .from(records)
      .leftJoin(listings, eq(listings.address, records.address))
      .where(and(inArray(records.address, [...addresses]), isNotNull(records.readAt))),
  ])
  const context = { period: DEFAULT_TRADER_PERIOD, rules, now }
  return new Map(
    read.flatMap(({ record, listing }): [string, string][] => {
      const { whyNot } = rowOf(record, listing, undefined, false, [], context)
      return whyNot === null ? [] : [[record.address, whyNot]]
    })
  )
}

/** The rows that pass, best Rating first. */
export function pickTraders(rows: readonly TraderRow[], filters: TraderFilters): TraderRow[] {
  return rows
    .filter((row) => matchesTraderFilters(row, filters, wonPer100(row.won, row.trades)))
    .sort(compareByRating)
}

/**
 * What a tab lists. Winners is only ever the best Ratings, as many as The list
 * allows, whatever heading sorts them (Tyler, 1 Jan 2027, of what the Rating
 * decides: "Who is in the top 500"). The other two list everybody in them.
 */
export function listedTraders(rows: readonly TraderRow[], filters: TraderFilters, rules: TraderRules): TraderRow[] {
  const matching = pickTraders(rows, filters)
  return traderListOf(filters) === "winners" ? matching.slice(0, rules.tableShows) : matching
}

export async function loadTraderList(
  userId: string,
  filters: TraderFilters,
  database: CustomShellDb = db,
  now: number = Date.now(),
  // All can hold thousands, so it is put in order here and sent a page at a time.
  { sort, dir, page: asked = 1 }: TraderOrder & { page?: number } = {}
): Promise<TraderList> {
  const rules = await loadTraderRules(database)
  const period = filters.period ?? DEFAULT_TRADER_PERIOD
  const [rows, folders, reading, [settings], ranked] = await Promise.all([
    loadTraderRows(userId, period, { rules, now, search: filters.q }, database),
    loadTraderFolders(userId, database),
    countReading(rules, database, now),
    database.select().from(tradeCopyTradeSettings).where(theSettings),
    countRanked(database),
  ])
  const list = traderListOf(filters)
  const listed = Object.fromEntries(
    TRADER_LISTS.map((key) => [key, listedTraders(rows, { ...filters, list: key }, rules)])
  ) as Record<TraderListKey, TraderRow[]>
  const order = firstTraderOrder(sort, dir)
  const pageSize = rules.tableShows
  const page = Math.min(asked, Math.max(1, Math.ceil(listed[list].length / pageSize)))
  return {
    rows: sortTraders(listed[list], order.sort, order.dir).slice((page - 1) * pageSize, page * pageSize),
    matches: pickTraders(rows, filters).length,
    counts: { winners: listed.winners.length, all: listed.all.length, favorites: listed.favorites.length },
    page,
    pageSize,
    folders,
    rules,
    state: {
      fileReadAt: settings?.fileReadAt?.getTime() ?? null,
      fileError: settings?.fileError ?? null,
      ...reading,
      readLimit: traderReadLimit(),
      ranked,
      hearing: hearingNow(settings?.listen ?? false, readListenState(settings?.listenState), now),
    },
  }
}

/** Traders in the table as it opens, for the Dashboards block. Hidden ones are not. */
export async function countRanked(database: CustomShellDb = db): Promise<number> {
  const [row] = await database
    .select({ traders: count() })
    .from(records)
    .where(and(eq(records.ranked, true), notHidden(database)))
  return row.traders
}

const notHidden = (database: CustomShellDb) =>
  notInArray(records.address, database.select({ address: tradeTraderHidden.address }).from(tradeTraderHidden))

export type BestToday = { address: string; name: string | null; percent: number }

/** The ranked traders who made the most percent today, from the hourly file. */
export async function loadBestToday(most: number, database: CustomShellDb = db): Promise<BestToday[]> {
  return await database
    .select({ address: listings.address, name: listings.name, percent: listings.dayPercent })
    .from(records)
    .innerJoin(listings, eq(listings.address, records.address))
    .where(
      and(eq(records.ranked, true), eq(listings.listed, true), gt(listings.dayPercent, 0), notHidden(database))
    )
    .orderBy(desc(listings.dayPercent))
    .limit(most)
}
