import { and, asc, between, count, desc, eq, gte, inArray, lt, sql } from "drizzle-orm"

import { dayResult, dayResults, oldestDayApart, type DayResult } from "@/lib/copy-trade/day-totals"
import { accountLine, addHistories, type AccountLine } from "@/lib/copy-trade/account-history"
import { whyNotRanked } from "@/lib/copy-trade/ranking"
import { TRADER_PERIODS, type TraderPeriod } from "@/lib/copy-trade/rules"
import { styleKeys } from "@/lib/copy-trade/style-labels"
import type {
  ChartedTrade,
  TraderDetail,
  TraderFiguresByPeriod,
  TraderReading,
  TraderTradePage,
  TraderTradeQuery,
  TraderTradeSort,
} from "@/lib/copy-trade/trader"
import type { LatestMove } from "@/lib/copy-trade/trader-moves"
import type { TraderPosition } from "@/lib/copy-trade/warning-signs"
import { dayEnd, dayStart, PNL_TIMEZONE } from "@/lib/trade/pnl/periods"
import { db, type CustomShellDb } from "@/server/db"
import {
  hostOf,
  isTraderReadRefused,
  READ_COST,
  readTraderPositions,
} from "@/server/protocols/hyperliquid/trader-reads"
import { madeFor, rankFactsOf } from "@/server/trade/copy-trade/figures"
import { markTraders } from "@/server/trade/copy-trade/marks"
import { askHyperliquid } from "@/server/trade/copy-trade/read-allowance"
import { isBeingRead, readTrader, type ReadOutcome } from "@/server/trade/copy-trade/read-trader"
import { loadTraderRules } from "@/server/trade/copy-trade/settings"
import {
  tradeTraderDays,
  tradeTraderHidden,
  tradeTraderListings,
  tradeTraderMarks,
  tradeTraderRecords,
  tradeTraderTrades,
} from "@/server/trade/schema"

/** One trader: the right panel, the finished trades, and a fresh read of both. */

const records = tradeTraderRecords
const trades = tradeTraderTrades

/** What opening a wallet reads again: nothing younger than this. */
const FRESH_MS = 10 * 60_000
/** How long one request waits for a read before it tells the browser to ask again. */
const WAIT_MS = 25_000

export async function loadTrader(
  userId: string,
  address: string,
  database: CustomShellDb = db,
  now: number = Date.now()
): Promise<TraderDetail> {
  const [rules, [record], [listing], [mark], [hidden], saved] = await Promise.all([
    loadTraderRules(database),
    database.select().from(records).where(eq(records.address, address)),
    database.select().from(tradeTraderListings).where(eq(tradeTraderListings.address, address)),
    database
      .select()
      .from(tradeTraderMarks)
      .where(and(eq(tradeTraderMarks.userId, userId), eq(tradeTraderMarks.address, address))),
    database.select().from(tradeTraderHidden).where(eq(tradeTraderHidden.address, address)),
    database
      .select({
        day: tradeTraderDays.day,
        pnl: tradeTraderDays.pnl,
        percent: tradeTraderDays.percent,
        trades: tradeTraderDays.trades,
        won: tradeTraderDays.won,
      })
      .from(tradeTraderDays)
      .where(eq(tradeTraderDays.address, address))
      .orderBy(asc(tradeTraderDays.day)),
  ])

  const figures: Partial<TraderFiguresByPeriod> = {}
  const whyNot: TraderDetail["whyNot"] = {}
  for (const period of TRADER_PERIODS) {
    const worked = record?.figures[period]
    if (worked) figures[period] = { ...worked, made: madeFor(period, worked.made, listing) }
    whyNot[period] = record
      ? whyNotRanked(
          rankFactsOf(record, listing ?? null, worked, record.figures.all?.trades ?? 0, period),
          rules,
          period,
          now
        )
      : "Trade has not read this wallet yet."
  }

  return {
    address,
    name: listing?.name ?? null,
    kind: record?.kind ?? null,
    accountValue: (listing?.listed ? listing.accountValue : record?.accountValue) ?? null,
    firstDay: record?.firstDay ?? null,
    recordStart: record?.recordStart ?? null,
    lastTradeAt: record?.lastTradeAt ?? null,
    readAt: record?.readAt?.getTime() ?? null,
    readError: record?.readError ?? null,
    reading: isBeingRead(record, now),
    hasTrades: record?.keepsTrades ?? false,
    figures,
    styles: figures["90"] ? styleKeys(figures["90"], rules) : [],
    whyNot,
    linked: {
      counted: record?.linked ?? [],
      total: record?.linkedTotal ?? 0,
      master: record?.masterAddress ?? null,
    },
    rules,
    days: await allDays(address, record, saved, database, now),
    folderId: mark?.folderId ?? null,
    notes: mark?.notes ?? "",
    following: Boolean(mark?.followingSince),
    added: Boolean(mark?.addedAt),
    hidden: Boolean(hidden),
  }
}

/**
 * The days saved for good, any the record holds that were not saved yet, and
 * the ones before those, added up from the trades kept. A record keeps the last
 * 100 days apart, so without the kept trades the calendar stopped there
 * (Tyler, 1 Jan 2027: "The calender is capped at september").
 */
async function allDays(
  address: string,
  record: typeof records.$inferSelect | undefined,
  saved: DayResult[],
  database: CustomShellDb,
  now: number
): Promise<DayResult[]> {
  if (!record) return saved
  const linked = record.linked.length
    ? await database
        .select({ days: records.days, history: records.history })
        .from(records)
        .where(inArray(records.address, record.linked))
    : []
  const wallets = [record, ...linked]
  const history = addHistories(wallets.map((wallet) => wallet.history))
  const worked = dayResults(wallets.flatMap((wallet) => wallet.days), history, now)
  const day = sql<string>`to_char(to_timestamp(${trades.closedAt} / 1000.0) at time zone ${sql.raw(`'${PNL_TIMEZONE}'`)}, 'YYYY-MM-DD')`
  const earlier = await database
    .select({
      day,
      pnl: sql<number>`sum(${trades.pnl})`.mapWith(Number),
      trades: count(),
      won: sql<number>`count(*) filter (where ${trades.pnl} > 0)`.mapWith(Number),
    })
    .from(trades)
    .where(
      and(
        inArray(trades.address, [address, ...record.linked]),
        lt(trades.closedAt, dayStart(oldestDayApart(now)))
      )
    )
    .groupBy(day)
  const byDay = new Map(
    [...earlier.map((total) => dayResult(total, history)), ...worked, ...saved].map((one) => [one.day, one])
  )
  return [...byDay.values()].sort((left, right) => left.day.localeCompare(right.day))
}

/** The wallets one trader is counted from: its own, then the linked ones. */
async function countedWallets(address: string, database: CustomShellDb): Promise<string[]> {
  const [record] = await database
    .select({ linked: records.linked })
    .from(records)
    .where(eq(records.address, address))
  return [address, ...(record?.linked ?? [])]
}

/** The account of a trader and its linked wallets as one line, or null when Hyperliquid has no history to draw. */
export async function loadTraderAccount(
  address: string,
  period: TraderPeriod,
  database: CustomShellDb = db,
  now: number = Date.now()
): Promise<AccountLine | null> {
  const [[record], [listing]] = await Promise.all([
    database
      .select({ history: records.history, linked: records.linked, figures: records.figures })
      .from(records)
      .where(eq(records.address, address)),
    database.select().from(tradeTraderListings).where(eq(tradeTraderListings.address, address)),
  ])
  if (!record) return null
  const linked = record.linked.length
    ? await database.select({ history: records.history }).from(records).where(inArray(records.address, record.linked))
    : []
  const history = addHistories([record, ...linked].map((wallet) => wallet.history))
  return accountLine(history, period, now, madeFor(period, record.figures[period]?.made, listing))
}

const SORT_COLUMNS = {
  opened: sql`${trades.openedAt}`,
  closed: sql`${trades.closedAt}`,
  coin: sql`lower(${trades.marketId})`,
  side: sql`${trades.direction}`,
  held: sql`${trades.closedAt} - ${trades.openedAt}`,
  size: sql`${trades.usd}`,
  made: sql`${trades.pnl} / nullif(${trades.usd}, 0)`,
} satisfies Record<TraderTradeSort, unknown>

const tradeFields = {
  id: trades.id,
  address: trades.address,
  marketId: trades.marketId,
  direction: trades.direction,
  openedAt: trades.openedAt,
  closedAt: trades.closedAt,
  entryPx: trades.entryPx,
  exitPx: trades.exitPx,
  usd: trades.usd,
  pnl: trades.pnl,
  fees: trades.fees,
  buys: trades.buys,
  sells: trades.sells,
  liquidated: trades.liquidated,
}

export async function loadTraderTrades(
  address: string,
  { sort, dir, page: asked, pageSize, day }: TraderTradeQuery,
  database: CustomShellDb = db
): Promise<TraderTradePage> {
  const mine = and(
    inArray(trades.address, await countedWallets(address, database)),
    day ? and(gte(trades.closedAt, dayStart(day)), lt(trades.closedAt, dayEnd(day))) : undefined
  )
  const way = dir === "asc" ? asc : desc
  const [{ total }] = await database.select({ total: count() }).from(trades).where(mine)
  const page = Math.min(asked, Math.max(1, Math.ceil(total / pageSize)))
  const rows = await database
    .select(tradeFields)
    .from(trades)
    .where(mine)
    .orderBy(way(SORT_COLUMNS[sort]), desc(trades.closedAt), asc(trades.id))
    .limit(pageSize)
    .offset((page - 1) * pageSize)
  return { trades: rows, total, page }
}

/** One finished trade with its orders, for its chart. */
export async function loadTraderTrade(
  address: string,
  tradeId: string,
  database: CustomShellDb = db
): Promise<ChartedTrade | null> {
  const [trade] = await database
    .select({ ...tradeFields, orders: trades.orders })
    .from(trades)
    .where(and(inArray(trades.address, await countedWallets(address, database)), eq(trades.id, tradeId)))
    .limit(1)
  return trade ?? null
}

/** A move is heard piece by piece and a trade is read later, so their times can differ by a little. */
const SAME_MOMENT_MS = 60_000

/**
 * The trade one of Latest trades' lines was the start or the end of, or null
 * when Trade holds no record of it. One that is still held is read from the
 * trades its last read left open.
 */
export async function loadTradeOfMove(
  move: Pick<LatestMove, "address" | "marketId" | "at" | "kind" | "direction">,
  database: CustomShellDb = db
): Promise<ChartedTrade | null> {
  const when = move.kind === "opened" ? trades.openedAt : trades.closedAt
  const [finished] = await database
    .select({ ...tradeFields, orders: trades.orders })
    .from(trades)
    .where(
      and(
        eq(trades.address, move.address),
        eq(trades.marketId, move.marketId),
        eq(trades.direction, move.direction),
        between(when, move.at - SAME_MOMENT_MS, move.at + SAME_MOMENT_MS)
      )
    )
    .orderBy(sql`abs(${when} - ${move.at})`)
    .limit(1)
  if (finished || move.kind === "closed") return finished ?? null
  const [record] = await database
    .select({ coins: records.openTrades })
    .from(records)
    .where(eq(records.address, move.address))
  const open = record?.coins[move.marketId]?.trade
  if (!open?.orders || open.direction !== move.direction) return null
  if (Math.abs(open.openedAt - move.at) > SAME_MOMENT_MS) return null
  return {
    id: `${move.marketId}:${open.openFillId}`,
    marketId: move.marketId,
    direction: open.direction,
    openedAt: open.openedAt,
    closedAt: null,
    entryPx: open.openCost / open.openSz,
    exitPx: null,
    usd: open.mostUsd,
    pnl: null,
    orders: open.orders,
  }
}

/** Reads going on in this process, so a second request waits for the first. */
const reads = new Map<string, Promise<ReadOutcome>>()

/**
 * Marks a wallet as opened and reads its trades. The read can take minutes for
 * a busy wallet, so a request waits only a little while and then says it is
 * still going, and the browser asks again.
 */
export async function openTrader(
  userId: string,
  address: string,
  database: CustomShellDb = db
): Promise<TraderReading> {
  await markTraders(userId, [address], { openedAt: new Date() }, database)
  const until = Date.now() + WAIT_MS
  while (Date.now() < until) {
    const [record] = await database.select().from(records).where(eq(records.address, address))
    const now = Date.now()
    if (record?.keepsTrades && record.readAt && now - record.readAt.getTime() < FRESH_MS) return "read"
    if (reads.has(address) || !isBeingRead(record, now)) {
      const outcome = await Promise.race([
        startRead(address, database),
        new Promise<"reading">((resolve) => setTimeout(() => resolve("reading"), until - Date.now())),
      ])
      if (outcome === "reading") return outcome
      if (outcome !== "busy") return outcome === "young" ? "read" : outcome
    }
    // The worker, or another server, is reading it: look again shortly.
    await new Promise((resolve) => setTimeout(resolve, 1_500))
  }
  return "reading"
}

function startRead(address: string, database: CustomShellDb): Promise<ReadOutcome> {
  const going = reads.get(address)
  if (going) return going
  const read = readTrader(address, { who: "person", keepTrades: true }, database).finally(() => {
    reads.delete(address)
  })
  reads.set(address, read)
  return read
}

/**
 * What the trader holds this minute, over every wallet counted. Read when the
 * panel opens. A market another group hosts is asked for when the wallet was
 * in one at its last read, because that is where a loss nobody closed can sit.
 */
export async function loadTraderPositions(
  address: string,
  database: CustomShellDb = db
): Promise<TraderPosition[]> {
  const wallets = await countedWallets(address, database)
  const open = await database
    .select({ address: records.address, coins: records.openTrades })
    .from(records)
    .where(inArray(records.address, wallets))
  const hostsOf = new Map(
    open.map((row) => [
      row.address,
      Object.entries(row.coins).flatMap(([coin, { held }]) => (held === 0 ? [] : hostOf(coin))),
    ])
  )
  const held: TraderPosition[] = []
  for (const one of wallets) {
    for (const host of new Set(["", ...(hostsOf.get(one) ?? [])])) {
      held.push(
        ...(await askHyperliquid(() => readTraderPositions(one, host), {
          cost: READ_COST.positions,
          who: "person",
          waitMs: 20_000,
          isRefused: isTraderReadRefused,
        }))
      )
    }
  }
  return held.sort((left, right) => right.usd - left.usd)
}
