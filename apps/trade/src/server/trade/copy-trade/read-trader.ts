import { eq, isNotNull, isNull, lt, or, sql } from "drizzle-orm"

import { addHistories } from "@/lib/copy-trade/account-history"
import { addTradesToDays, dayResults, OLDER, oldestDayApart, sizeDays } from "@/lib/copy-trade/day-totals"
import type { ReadProgress } from "@/lib/copy-trade/download-status"
import { accountAgeDays, whyNotRanked } from "@/lib/copy-trade/ranking"
import {
  buildRoundTrips,
  type FinishedTrade,
  type TraderFill,
  type TradesCarry,
} from "@/lib/copy-trade/round-trips"
import { periodDays, TRADER_PERIODS, type TraderRules } from "@/lib/copy-trade/rules"
import { dayKeyOf, dayStart } from "@/lib/trade/pnl/periods"
import { db, type CustomShellDb } from "@/server/db"
import {
  FILLS_PER_PAGE,
  fillsPageCost,
  isTraderReadRefused,
  READ_COST,
  readLinkedWallets,
  readNewestTwaps,
  readTraderFillsPage,
  readTraderHistory,
  readTraderKind,
  readTwapPage,
} from "@/server/protocols/hyperliquid/trader-reads"
import {
  rankFactsOf,
  workOutFigures,
  type ReadWallet,
} from "@/server/trade/copy-trade/figures"
import {
  askHyperliquid,
  NoAllowance,
  type ReadFor,
} from "@/server/trade/copy-trade/read-allowance"
import { loadTraderRules } from "@/server/trade/copy-trade/settings"
import { stockMarkets } from "@/server/trade/copy-trade/stock-markets"
import {
  tradeTraderDays,
  tradeTraderListings,
  tradeTraderRecords,
  tradeTraderTrades,
} from "@/server/trade/schema"

/**
 * Reads one wallet from Hyperliquid and works out what the table and the
 * right panel say about it.
 *
 * The cheap question goes first. Its account history gives the wallet's first
 * day, and an account too young to rank is left there. Then its trades,
 * newest first, as far back as ranking needs (`enoughToRank`), then what its
 * TWAPs did, which Hyperliquid keeps in a list of its own, and only what is
 * new on every read after that. Then, only for a wallet worth showing,
 * whether it is a vault.
 *
 * A wallet somebody touched is read as far back as Hyperliquid goes, and
 * keeps its trades as well as its totals.
 */

/** Past this many trades a wallet's older ones are gone from Hyperliquid. */
const HYPERLIQUID_KEEPS = 10_000
/** Two more pages than 10,000 rows fill, because folded rows run a little over. */
const MOST_PAGES = 7
/** Seven pages covered 90 days of the busiest TWAPs measured. */
const MOST_TWAP_PAGES = 8
const DAY_MS = 86_400_000
/** Older than this, a trade is surely in Hyperliquid's history. */
const SURELY_IN_MS = 60_000
/** The periods with a length, shortest first. */
const PERIOD_DAYS = TRADER_PERIODS.map(periodDays).filter((days) => days !== null)
/** Tyler, 30 Dec 2026: at most 10 linked wallets are read. */
const MOST_LINKED = 10
/** A read nobody finished, after a restart say, can be started again after this. */
export const CLAIM_MS = 20 * 60_000

type Database =
  | CustomShellDb
  | Parameters<Parameters<CustomShellDb["transaction"]>[0]>[0]
type RecordRow = typeof tradeTraderRecords.$inferSelect
type ListingRow = typeof tradeTraderListings.$inferSelect

export type ReadOutcome =
  | "read"
  /** Too young to rank, and nobody touched it. */
  | "young"
  /** Something else is reading it now. */
  | "busy"
  /** No room in the allowance in the time there was. */
  | "no-room"
  | "failed"

type Reading = {
  who: ReadFor
  keepTrades: boolean
  now: number
  database: CustomShellDb
  /** Told after every page, for the Status column of the Traders table. */
  onPage: (page: { rows: number; oldest: number | null }) => Promise<unknown>
}

/** How long one question may stand in line for the allowance. */
const waitFor = (who: ReadFor) => (who === "person" ? 3 : 20) * 60_000

const ask = <Answer>(
  { who }: Reading,
  cost: number,
  question: () => Promise<Answer>,
  realCost?: (answer: Answer) => number
) =>
  askHyperliquid(question, {
    cost,
    who,
    waitMs: waitFor(who),
    isRefused: isTraderReadRefused,
    realCost,
  })

/**
 * Whether a wallet nobody touched has been read far enough. Yes once the
 * longest period is covered with the trades ranking needs, and only trades
 * that count are trades here. Yes too once it is
 * plain it never will be: a wallet whose latest 2,000 orders cover two days
 * would need far more than the 10,000 Hyperliquid keeps, and reading them all
 * costs what twenty quieter wallets do.
 */
export function enoughToRank(
  { fills, rows, oldest }: { fills: readonly TraderFill[]; rows: number; oldest: number },
  rules: Pick<TraderRules, "tradesNeeded" | "smallestTradeUsd">,
  now: number
): boolean {
  // How much further the rest could go. Half as much again on top, because a
  // wallet may only lately have become this busy, or this quiet.
  const further = (HYPERLIQUID_KEEPS / rows) * 1.5
  const covered = (now - oldest) / DAY_MS
  const goal = PERIOD_DAYS.find((days) => covered < days)
  if (goal !== undefined) return covered * further < goal
  const finished = buildRoundTrips(fills, {}).trades.filter((trade) => trade.usd >= rules.smallestTradeUsd).length
  return finished >= rules.tradesNeeded || finished * further < rules.tradesNeeded
}

type Reached = { fills: TraderFill[]; cutAt: number | null }

/** Every buy and sell since a moment, and where the record starts if it was cut. */
async function readFillsSince(
  address: string,
  from: number,
  reading: Reading,
  enough: Parameters<typeof readOrdersSince>[3]
): Promise<Reached> {
  const orders = await readOrdersSince(address, from, reading, enough)
  const twaps = await readTwapsSince(address, orders.cutAt ?? from, reading)
  // The record starts where both lists do. Before that one of them is missing,
  // and a trade counted from the other alone would be a made-up one.
  const cutAt =
    twaps.cutAt === null ? orders.cutAt : Math.max(twaps.cutAt, orders.cutAt ?? 0)
  // It ends where both do too. The second list is asked minutes later when the
  // allowance is short, and a piece from after the first would move the next
  // read's start past orders nobody ever read.
  const until = reading.now - SURELY_IN_MS
  const fills = [...orders.fills, ...twaps.fills].filter(
    (fill) => fill.at >= (cutAt ?? 0) && fill.at <= until
  )
  return { fills, cutAt }
}

/**
 * What its TWAPs did, oldest first because Hyperliquid answers it no other
 * way. A wallet with more than fits is asked for the longest period alone,
 * and one that still has more for its newest 2,000 pieces.
 */
async function readTwapsSince(
  address: string,
  from: number,
  reading: Reading
): Promise<Reached> {
  const lately = reading.now - (Math.max(...PERIOD_DAYS) + 10) * DAY_MS
  for (const start of from < lately ? [from, lately] : [from]) {
    const fills = new Map<string, TraderFill>()
    let since = start
    for (let page = 0; page < MOST_TWAP_PAGES; page += 1) {
      const answer = await ask(
        reading,
        READ_COST.fillsPage,
        () => readTwapPage(address, since),
        (read) => fillsPageCost(read.rows)
      )
      for (const fill of answer.fills) fills.set(fill.fillId, fill)
      // This list starts at its oldest, so it does not say how far back the read has come.
      await reading.onPage({ rows: answer.rows, oldest: null })
      if (answer.rows < FILLS_PER_PAGE || answer.newest === null) {
        return { fills: [...fills.values()], cutAt: start === from ? null : start }
      }
      // The same moment again, because its pieces can be split between pages.
      since = Math.max(answer.newest, since + 1)
    }
  }
  const newest = await ask(
    reading,
    READ_COST.fillsPage,
    () => readNewestTwaps(address),
    (read) => fillsPageCost(read.rows)
  )
  return { fills: newest.fills, cutAt: newest.oldest }
}

async function readOrdersSince(
  address: string,
  from: number,
  reading: Reading,
  enough: (soFar: { fills: TraderFill[]; rows: number; oldest: number }) => boolean
): Promise<Reached> {
  const fills = new Map<string, TraderFill>()
  let rows = 0
  let to: number | undefined
  let stopped = false
  for (let page = 0; page < MOST_PAGES; page += 1) {
    const answer = await ask(
      reading,
      READ_COST.fillsPage,
      () => readTraderFillsPage(address, { from, to }),
      (read) => fillsPageCost(read.rows)
    )
    rows += answer.rows
    for (const fill of answer.fills) fills.set(fill.fillId, fill)
    await reading.onPage({ rows: answer.rows, oldest: answer.oldest })
    // The next page is asked for up to and including the oldest moment here,
    // because one moment's pieces can be split between two pages.
    const reached = answer.oldest
    if (answer.rows < FILLS_PER_PAGE || reached === null || reached === to) break
    if (enough({ fills: [...fills.values()], rows, oldest: reached })) {
      stopped = true
      break
    }
    to = reached
  }
  const oldest = [...fills.values()].reduce<number | null>(
    (least, fill) => (least === null ? fill.at : Math.min(least, fill.at)),
    null
  )
  return {
    fills: [...fills.values()],
    cutAt: stopped || rows >= HYPERLIQUID_KEEPS ? oldest : null,
  }
}

/**
 * The trades still open, from a full read beside the ones carried on. The
 * full read has each one's orders; the carried one may know a trade that
 * began before Hyperliquid's record does now.
 */
function openTradesFrom(carried: TradesCarry, full: TradesCarry): TradesCarry {
  return Object.fromEntries(
    Object.entries(carried).map(([marketId, coin]) => [
      marketId,
      full[marketId]?.trade ? full[marketId] : coin,
    ])
  )
}

/**
 * Where the record starts after a later read. A read of what is new that ran
 * into Hyperliquid's limit has a hole behind it, so the record starts again
 * there. Reading everything again does not move the start.
 */
const startOf = (before: { recordStart: number | null }, cutAt: number | null, whole: boolean) =>
  whole ? before.recordStart : (cutAt ?? before.recordStart)

const emptyRecord = {
  readUpTo: 0,
  openTrades: {},
  days: [],
  recordStart: null,
  lastTradeAt: null,
  keepsTrades: false,
  sizesCounted: false,
} satisfies Partial<RecordRow>

type WalletFacts = Pick<
  RecordRow,
  "accountValue" | "allPnl" | "allVolume" | "firstDay" | "history"
> & { monthVolume: number }

type WalletRow = WalletFacts &
  Pick<
    RecordRow,
    | "days"
    | "openTrades"
    | "readUpTo"
    | "lastTradeAt"
    | "recordStart"
    | "keepsTrades"
    | "sizesCounted"
  >

type WalletRead =
  | { young: true; facts: WalletFacts }
  | { young: false; facts: WalletFacts; row: WalletRow; trades: FinishedTrade[] }

type KnownTrade = Pick<FinishedTrade, "openedAt" | "closedAt" | "usd" | "pnl">

/** The trades kept of a wallet somebody touched. */
const keptTrades = (address: string, database: CustomShellDb): Promise<KnownTrade[]> =>
  database
    .select({
      openedAt: tradeTraderTrades.openedAt,
      closedAt: tradeTraderTrades.closedAt,
      usd: tradeTraderTrades.usd,
      pnl: tradeTraderTrades.pnl,
    })
    .from(tradeTraderTrades)
    .where(eq(tradeTraderTrades.address, address))

/**
 * The days of a wallet last read before its trades' sizes were kept, with the
 * sizes filled in from the trades read again, or from the ones kept. The days
 * there are keep their totals. When the new read went further back than the
 * record, the days before the record's first one are added too.
 */
function sizedDays(
  before: Pick<RecordRow, "days" | "recordStart" | "readUpTo">,
  known: { read: readonly FinishedTrade[]; from: number | null } | { kept: readonly KnownTrade[] },
  fresh: readonly FinishedTrade[],
  now: number
) {
  const again = "read" in known ? known.read.filter((trade) => trade.closedAt <= before.readUpTo) : []
  const start = before.recordStart ?? 0
  const firstDay = dayKeyOf(start)
  const further =
    before.recordStart !== null &&
    "read" in known &&
    (known.from === null || known.from < start) &&
    // A record that starts again after a hole still has its days from before it.
    before.days.every((day) => (day.day === OLDER ? firstDay < oldestDayApart(now) : day.day >= firstDay))
  const earlier = further ? again.filter((trade) => trade.closedAt < dayStart(firstDay)) : []
  const counted: KnownTrade[] = [
    ...earlier,
    ...("read" in known ? again : known.kept.filter((trade) => trade.closedAt <= before.readUpTo)).filter(
      (trade) => trade.openedAt >= start
    ),
    ...fresh,
  ]
  return { further, days: sizeDays(addTradesToDays(before.days, [...earlier, ...fresh], now), counted, now) }
}

/** One wallet's own history and trades, ready to save to its own row. */
async function readWallet(
  address: string,
  reading: Reading,
  options: Pick<TraderRules, "daysOldNeeded" | "tradesNeeded" | "smallestTradeUsd"> & { linked?: boolean }
): Promise<WalletRead> {
  const { database, now, keepTrades } = reading
  const [saved] = await database
    .select()
    .from(tradeTraderRecords)
    .where(eq(tradeTraderRecords.address, address))
  const before = { ...emptyRecord, ...saved }

  const history = await ask(reading, READ_COST.history, () => readTraderHistory(address))
  const facts = {
    accountValue: history.accountValue,
    monthVolume: history.monthVolume,
    allPnl: history.allPnl,
    allVolume: history.allVolume,
    firstDay: history.firstDay,
    history: history.line,
  }
  const age = accountAgeDays(history.firstDay, now)
  const young = age === null || age < options.daysOldNeeded
  if (young && !keepTrades && !options.linked) {
    return { young: true, facts }
  }

  const whole = keepTrades && !before.keepsTrades
  const unsized = before.readUpTo > 0 && !before.sizesCounted
  const fromStart = whole || before.readUpTo === 0 || (unsized && !before.keepsTrades)
  const { fills, cutAt } = await readFillsSince(
    address,
    fromStart ? 0 : before.readUpTo + 1,
    reading,
    (soFar) => fromStart && !keepTrades && enoughToRank(soFar, options, now)
  )
  const fresh = fills.filter((fill) => fill.at > before.readUpTo)
  const carried = buildRoundTrips(fresh, before.openTrades, { keepOrders: keepTrades })
  const full = whole || (fromStart && unsized) ? buildRoundTrips(fills, {}, { keepOrders: keepTrades }) : null
  if (carried.holes > 0) {
    console.info(`[copy-trade] ${address}: ${carried.holes} gaps in Hyperliquid's answer`)
  }

  // A full read usually goes further back than the first one did, and then its
  // trades are counted afresh. A record kept for months can be the longer one.
  const longer =
    whole &&
    full !== null &&
    (before.readUpTo === 0 ||
      (before.recordStart !== null && (cutAt === null || cutAt < before.recordStart)))
  const sized =
    unsized && !longer
      ? sizedDays(
          before,
          full ? { read: full.trades, from: cutAt } : { kept: await keptTrades(address, database) },
          carried.trades,
          now
        )
      : null
  const row = {
    ...facts,
    days: longer
      ? addTradesToDays([], full.trades, now)
      : (sized?.days ?? addTradesToDays(before.days, carried.trades, now)),
    sizesCounted: true,
    openTrades: longer
      ? full.carry
      : whole && full
        ? openTradesFrom(carried.carry, full.carry)
        : carried.carry,
    readUpTo: fresh.reduce((newest, fill) => Math.max(newest, fill.at), before.readUpTo),
    lastTradeAt: fresh.reduce<number | null>(
      (newest, fill) => Math.max(newest ?? 0, fill.at),
      before.lastTradeAt
    ),
    recordStart:
      longer || sized?.further || before.readUpTo === 0 ? cutAt : startOf(before, cutAt, fromStart),
    keepsTrades: before.keepsTrades || keepTrades,
  }
  const trades = keepTrades ? (whole && full ? full : carried).trades : []
  return { young: false, facts, row, trades }
}

async function saveTrades(
  address: string,
  trades: readonly FinishedTrade[],
  database: Database
) {
  for (let at = 0; at < trades.length; at += 500) {
    await database
      .insert(tradeTraderTrades)
      .values(
        trades.slice(at, at + 500).map(({ addedWhileLosing: _, orders, ...trade }) => ({
          ...trade,
          address,
          orders: orders ?? [],
        }))
      )
      .onConflictDoNothing()
  }
}

/** SQL for "nobody is reading it now", the opposite of `isBeingRead`. */
export function notBeingRead(now: number) {
  const { readAt, triedAt, readError } = tradeTraderRecords
  return or(
    isNull(triedAt),
    lt(triedAt, new Date(now - CLAIM_MS)),
    // The last try ended, one way or the other.
    sql`${readAt} >= ${triedAt}`,
    isNotNull(readError)
  )
}

/** Marks a wallet as being read, or says somebody else already is. */
async function claim(address: string, now: number, database: CustomShellDb) {
  // The last try's error goes, or this read would look like one that ended.
  const started = { triedAt: new Date(now), readError: null, progress: null }
  const rows = await database
    .insert(tradeTraderRecords)
    .values({ address, ...started })
    .onConflictDoUpdate({
      target: tradeTraderRecords.address,
      set: started,
      setWhere: notBeingRead(now),
    })
    .returning({ address: tradeTraderRecords.address })
  return rows.length > 0
}

/** Is a wallet somebody opened being read at this moment? */
export function isBeingRead(
  record: Pick<RecordRow, "readAt" | "triedAt" | "readError"> | undefined,
  now: number
): boolean {
  if (!record?.triedAt || record.readError) return false
  if (record.readAt && record.readAt >= record.triedAt) return false
  return record.triedAt.getTime() > now - CLAIM_MS
}

/** The linked wallets worth asking about: only when the file counts more than the wallet itself. */
function mayHaveLinked(own: { monthVolume: number }, listing: ListingRow | undefined, keepTrades: boolean) {
  return keepTrades || (listing?.listed === true && listing.monthVolume > own.monthVolume * 1.05 + 1_000)
}

export async function readTrader(
  typed: string,
  options: { who: ReadFor; keepTrades: boolean; now?: number },
  database: CustomShellDb = db
): Promise<ReadOutcome> {
  const address = typed.toLowerCase()
  const now = options.now ?? Date.now()
  // The linked wallets are read in the same go, so all of it counts as this one's.
  let progress: ReadProgress = { fills: 0, backTo: null }
  const reading: Reading = {
    who: options.who,
    keepTrades: options.keepTrades,
    now,
    database,
    onPage: async ({ rows, oldest }) => {
      if (rows === 0) return
      progress = {
        fills: progress.fills + rows,
        backTo: oldest === null ? progress.backTo : Math.min(oldest, progress.backTo ?? oldest),
      }
      await database.update(tradeTraderRecords).set({ progress }).where(eq(tradeTraderRecords.address, address))
    },
  }
  if (!(await claim(address, now, database))) return "busy"

  try {
    const [rules, [listing], [saved]] = await Promise.all([
      loadTraderRules(database),
      database.select().from(tradeTraderListings).where(eq(tradeTraderListings.address, address)),
      database
        .select({ kind: tradeTraderRecords.kind, ranked: tradeTraderRecords.ranked })
        .from(tradeTraderRecords)
        .where(eq(tradeTraderRecords.address, address)),
    ])
    const own = await readWallet(address, reading, rules)
    const done = {
      readAt: new Date(now),
      readError: null,
      progress: null,
      failures: 0,
      listedVolume: listing?.allVolume ?? null,
    }
    if (own.young) {
      await database
        .update(tradeTraderRecords)
        .set({ ...own.facts, ...done })
        .where(eq(tradeTraderRecords.address, address))
      return "young"
    }

    const all = mayHaveLinked(own.facts, listing, options.keepTrades)
      ? await ask(reading, READ_COST.linkedWallets, () => readLinkedWallets(address))
      : []
    const linked: { address: string; row: WalletRow; trades: FinishedTrade[] }[] = []
    for (const one of all.slice(0, MOST_LINKED)) {
      const read = await readWallet(one, reading, { ...rules, linked: true })
      if (!read.young) linked.push({ address: one, row: read.row, trades: read.trades })
    }

    const wallets = [own.row, ...linked.map((one) => one.row)]
    const counting = { smallestUsd: rules.smallestTradeUsd, stocks: await stockMarkets() }
    const figures = workOutFigures(wallets, now, counting)
    const newest = (pick: (row: WalletRow) => number | null) =>
      wallets.reduce<number | null>((most, row) => {
        const value = pick(row)
        return value === null ? most : Math.max(most ?? 0, value)
      }, null)
    const together = {
      ...own.row,
      recordStart: newest((row) => row.recordStart),
      lastTradeAt: newest((row) => row.lastTradeAt),
    }

    const worthNaming =
      options.keepTrades ||
      TRADER_PERIODS.some(
        (period) =>
          whyNotRanked(
            rankFactsOf(
              { address, ...together, readAt: done.readAt },
              listing ?? null,
              figures[period],
              figures.all.trades,
              period
            ),
            rules,
            period,
            now
          ) === null
      )
    const asked =
      worthNaming && !saved?.kind
        ? await ask(reading, READ_COST.kind, () => readTraderKind(address))
        : null

    await database.transaction(async (tx) => {
      await tx
        .update(tradeTraderRecords)
        .set({
          ...together,
          ...done,
          ...(asked ? { kind: asked.kind } : {}),
          ...(asked?.kind === "linked" ? { masterAddress: asked.master } : {}),
          figures,
          figuresSmallestUsd: counting.smallestUsd,
          linked: linked.map((one) => one.address),
          linkedTotal: all.length,
        })
        .where(eq(tradeTraderRecords.address, address))
      await saveTrades(address, own.trades, tx)
      for (const one of linked) {
        const row = {
          ...one.row,
          kind: "linked" as const,
          masterAddress: address,
          readAt: done.readAt,
        }
        await tx
          .insert(tradeTraderRecords)
          .values({ ...row, address: one.address })
          .onConflictDoUpdate({ target: tradeTraderRecords.address, set: row })
        await saveTrades(one.address, one.trades, tx)
      }
      if (options.keepTrades || saved?.ranked) {
        await saveDays(address, wallets, now, tx)
      }
    })
    return "read"
  } catch (error) {
    const noRoom = error instanceof NoAllowance
    const refused = isTraderReadRefused(error)
    const message = error instanceof Error ? error.message : String(error)
    if (!noRoom && !refused) {
      console.warn(`[copy-trade] reading ${address} failed`, message)
    }
    await database
      .update(tradeTraderRecords)
      .set(
        // Being told to wait says nothing about this wallet, so it is not a
        // failure of it: the claim is let go and it is tried again.
        noRoom || refused
          ? { triedAt: null, progress: null }
          : {
              progress: null,
              readError: message.slice(0, 500),
              failures: sql`${tradeTraderRecords.failures} + 1`,
            }
      )
      .where(eq(tradeTraderRecords.address, address))
    return noRoom || refused ? "no-room" : "failed"
  }
}

/**
 * Keeps each finished day for good. A day already saved is only written over
 * by one that counted more trades, as when a linked wallet was found since.
 */
async function saveDays(
  address: string,
  wallets: readonly ReadWallet[],
  now: number,
  database: Database
) {
  const history = addHistories(wallets.map((wallet) => wallet.history))
  const results = dayResults(wallets.flatMap((wallet) => wallet.days), history, now)
  if (results.length === 0) return
  const table = tradeTraderDays
  await database
    .insert(table)
    .values(results.map((result) => ({ address, ...result })))
    .onConflictDoUpdate({
      target: [table.address, table.day],
      set: {
        pnl: sql`excluded.pnl`,
        percent: sql`excluded.percent`,
        trades: sql`excluded.trades`,
        won: sql`excluded.won`,
      },
      setWhere: sql`excluded.trades > ${table.trades}`,
    })
}
