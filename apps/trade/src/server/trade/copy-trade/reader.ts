import {
  and,
  asc,
  count,
  desc,
  eq,
  exists,
  gt,
  inArray,
  isNotNull,
  isNull,
  lt,
  ne,
  or,
  sql,
  type SQL,
} from "drizzle-orm"

import { accountAgeDays, whyNotRanked } from "@/lib/copy-trade/ranking"
import { compareByRating, ratingOf } from "@/lib/copy-trade/rating"
import { DEFAULT_TRADER_PERIOD, type TraderRules } from "@/lib/copy-trade/rules"
import { dayKeyOf, dayStart } from "@/lib/trade/pnl/periods"
import { db, type CustomShellDb } from "@/server/db"
import { isTouched } from "@/server/trade/copy-trade/downloads"
import { rankFactsOf, workOutFigures, type CountedFigures } from "@/server/trade/copy-trade/figures"
import { readListingsWhenDue } from "@/server/trade/copy-trade/listings"
import { notBeingRead, readTrader } from "@/server/trade/copy-trade/read-trader"
import { loadTraderRules, saveTraderRules } from "@/server/trade/copy-trade/settings"
import { stockMarkets } from "@/server/trade/copy-trade/stock-markets"
import {
  tradeTraderListings,
  tradeTraderMarks,
  tradeTraderRecords,
} from "@/server/trade/schema"

/**
 * Keeps Copy trade's list of traders fresh, from the shell's worker.
 *
 * Each pass reads Hyperliquid's file if an hour has gone by, moves every
 * wallet's figures on to today, then reads wallets one after another until
 * the allowance or the pass runs out. In order:
 *
 * 1. The wallets somebody touched, once a night.
 * 2. The wallets in the table, once a night.
 * 3. Wallets that pass the first cut and were never read.
 * 4. Wallets the file shows have traded since, at most once a day, and the ones
 *    last read before the sizes of trades were kept (1 Jan 2027), once.
 *
 * Only 1 and 2 are a read on a clock, and Tyler agreed to both on 30 Dec 2026
 * ("Top 500 + ones you touch"). The rest is driven by what the file shows.
 */
const PASS_MS = 4 * 60_000
const DAY_MS = 86_400_000

const records = tradeTraderRecords
const listings = tradeTraderListings
const marks = tradeTraderMarks

/** Reads on Tyler's Mac stop here, so a dev server never spends two days on it. */
const READ_LIMIT_ON_A_MAC = 50

/** How many wallets may be read for the first time, or null for no limit. */
export function traderReadLimit(env: NodeJS.ProcessEnv = process.env): number | null {
  const set = Number(env.TRADE_TRADER_READ_LIMIT)
  if (env.TRADE_TRADER_READ_LIMIT && Number.isInteger(set) && set >= 0) return set
  return env.NODE_ENV === "production" ? null : READ_LIMIT_ON_A_MAC
}

let running: Promise<void> | null = null

/**
 * The worker's tick. It starts a pass and does not wait for it, so a slow
 * read never holds up the other jobs.
 */
export async function keepTradersFresh(): Promise<void> {
  if (running) return
  running = onePass()
    .catch((error) => {
      console.error("[copy-trade] keeping the list of traders fresh failed", error)
    })
    .finally(() => {
      running = null
    })
}

export async function onePass(database: CustomShellDb = db): Promise<void> {
  const until = Date.now() + PASS_MS
  await readListingsWhenDue(Date.now(), database)
  await moveFiguresToToday(Date.now(), database)
  const rules = await loadTraderRules(database)
  let read = 0
  while (Date.now() < until) {
    const next = await nextToRead(rules, Date.now(), database)
    if (!next) break
    const outcome = await readTrader(
      next.address,
      { who: "background", keepTrades: next.keepTrades },
      database
    )
    // Out of room, or told to wait: the next pass asks again.
    if (outcome === "no-room") break
    read += 1
  }
  // A wallet read for the first time may belong in the table, and Best today
  // and the Traders count go by the mark.
  if (read > 0) await markRanked(Date.now(), database)
}

/**
 * New rules put other wallets in the table, so the marks move with them. A new
 * smallest trade changes every wallet's figures as well. That takes longer
 * than a person waits for a setting, so it goes on after the answer, and the
 * background pass finishes it if the server stops meanwhile.
 */
export async function changeTraderRules(
  change: Partial<TraderRules>
): Promise<TraderRules> {
  const rules = await saveTraderRules(change)
  await markRanked()
  if (change.smallestTradeUsd !== undefined) {
    void moveFiguresToToday().catch((error) => {
      console.error("[copy-trade] working the figures out again failed", error)
    })
  }
  return rules
}

/**
 * The first cut: which wallets are worth reading at all. All of it comes from
 * Hyperliquid's hourly file, so it costs nothing to ask.
 */
const firstCut = (rules: TraderRules) =>
  and(
    eq(listings.listed, true),
    gt(listings.monthVolume, 0),
    gt(listings.allPnl, 0),
    sql`${listings.accountValue} >= ${rules.smallestAccountUsd}`
  )

/**
 * A wallet somebody is reading now is passed over, or a pass would ask for the
 * same one over and over until that read ended. One whose last read failed
 * waits ten minutes, then twenty, up to about a day, so one that always fails
 * cannot take the place of the rest.
 */
const canBeRead = (now: number) =>
  and(
    notBeingRead(now),
    or(
      isNull(records.triedAt),
      eq(records.failures, 0),
      sql`${records.triedAt} < to_timestamp(${now / 1000}::double precision - 600 * power(2, least(7, ${records.failures} - 1)))`
    )
  )

/**
 * Last read before the sizes of trades were kept. A young account nobody
 * touched is left after the one cheap question and would be asked for ever, so
 * it is not one.
 */
const toSize = (rules: TraderRules, now: number) =>
  and(
    eq(records.sizesCounted, false),
    gt(records.readUpTo, 0),
    or(eq(records.keepsTrades, true), lt(records.firstDay, now - rules.daysOldNeeded * DAY_MS))
  )

/** Read before this Toronto day began. */
const notReadToday = (now: number) => lt(records.readAt, new Date(dayStart(dayKeyOf(now))))

export async function nextToRead(
  rules: TraderRules,
  now: number = Date.now(),
  database: CustomShellDb = db,
  limit: number | null = traderReadLimit()
): Promise<{ address: string; keepTrades: boolean } | null> {
  const [touched] = await database
    .selectDistinctOn([marks.address], { address: marks.address })
    .from(marks)
    .leftJoin(records, eq(records.address, marks.address))
    .where(
      and(
        isTouched,
        or(isNull(records.readAt), eq(records.keepsTrades, false), notReadToday(now), toSize(rules, now)),
        canBeRead(now)
      )
    )
    .limit(1)
  if (touched) return { address: touched.address, keepTrades: true }

  const [ranked] = await database
    .select({ address: records.address, keepTrades: records.keepsTrades })
    .from(records)
    .where(and(eq(records.ranked, true), or(notReadToday(now), toSize(rules, now)), canBeRead(now)))
    .orderBy(asc(records.readAt))
    .limit(1)
  if (ranked) return ranked

  const [{ read }] = await database
    .select({ read: count() })
    .from(records)
    .where(and(isNotNull(records.readAt), isNull(records.masterAddress)))
  if (limit === null || read < limit) {
    const [unread] = await database
      .select({ address: listings.address })
      .from(listings)
      .leftJoin(records, eq(records.address, listings.address))
      .where(and(firstCut(rules), isNull(records.readAt), canBeRead(now)))
      // An account that has traded several times its last month's volume is an
      // older one, and only an account 180 days old can be ranked. After that
      // the order is a shuffle that stays the same.
      .orderBy(
        desc(sql`${listings.allVolume} >= 4 * ${listings.monthVolume}`),
        sql`md5(${listings.address})`
      )
      .limit(1)
    if (unread) return { address: unread.address, keepTrades: false }
  }

  const oldEnough = now - rules.daysOldNeeded * DAY_MS
  const [traded] = await database
    .select({ address: records.address, keepTrades: records.keepsTrades })
    .from(records)
    .innerJoin(listings, eq(listings.address, records.address))
    .where(
      and(
        firstCut(rules),
        lt(records.readAt, new Date(now - DAY_MS)),
        lt(records.firstDay, oldEnough),
        // Never read past its first day, or the file shows trades since.
        or(
          eq(records.readUpTo, 0),
          sql`${listings.allVolume} is distinct from ${records.listedVolume}`,
          // A linked wallet is read with the one it is counted in.
          and(toSize(rules, now), isNull(records.masterAddress))
        ),
        canBeRead(now)
      )
    )
    .orderBy(asc(records.readAt))
    .limit(1)
  return traded ?? null
}

/** Figures worked out on another day, or with another smallest trade. */
const figuresAreOld = (rules: TraderRules, now: number) =>
  and(
    isNotNull(records.readAt),
    gt(records.readUpTo, 0),
    or(
      isNull(records.figuresDay),
      ne(records.figuresDay, dayKeyOf(now)),
      sql`${records.figuresSmallestUsd} is distinct from ${rules.smallestTradeUsd}::double precision`
    )
  )

/**
 * Works every wallet's periods out again once a day, from the totals already
 * kept: the 90 days move on by one whether or not the wallet traded. And when
 * the smallest trade that counts is changed. Then marks the wallets the table
 * shows, which are the ones read every night.
 */
export async function moveFiguresToToday(
  now: number = Date.now(),
  database: CustomShellDb = db
): Promise<void> {
  const today = dayKeyOf(now)
  const stocks = await stockMarkets()
  let moved = 0
  for (;;) {
    // Read for each hundred, so two of these at once agree on a setting just changed.
    const rules = await loadTraderRules(database)
    const counting = { smallestUsd: rules.smallestTradeUsd, stocks }
    const rows = await database
      .select({
        address: records.address,
        days: records.days,
        history: records.history,
        linked: records.linked,
      })
      .from(records)
      .where(figuresAreOld(rules, now))
      .limit(100)
    if (rows.length === 0) break
    const linkedAddresses = rows.flatMap((row) => row.linked)
    const linked = new Map(
      linkedAddresses.length === 0
        ? []
        : (
            await database
              .select({
                address: records.address,
                days: records.days,
                history: records.history,
              })
              .from(records)
              .where(inArray(records.address, linkedAddresses))
          ).map((row) => [row.address, row])
    )
    for (const row of rows) {
      const wallets = [row, ...row.linked.flatMap((address) => linked.get(address) ?? [])]
      await database
        .update(records)
        .set({
          figures: workOutFigures(wallets, now, counting),
          figuresDay: today,
          figuresSmallestUsd: counting.smallestUsd,
        })
        .where(eq(records.address, row.address))
    }
    moved += rows.length
  }
  if (moved > 0) await markRanked(now, database)
}

/** Marks the wallets in the table for its opening period. */
export async function markRanked(
  now: number = Date.now(),
  database: CustomShellDb = db
): Promise<void> {
  const rules = await loadTraderRules(database)
  const rows = await database
    .select({
      address: records.address,
      readAt: records.readAt,
      accountValue: records.accountValue,
      monthVolume: records.monthVolume,
      allPnl: records.allPnl,
      firstDay: records.firstDay,
      recordStart: records.recordStart,
      figures: sql<CountedFigures | null>`${records.figures} -> ${DEFAULT_TRADER_PERIOD}`,
      allTrades: sql<number>`coalesce((${records.figures} -> 'all' ->> 'trades')::int, 0)`,
      listing: listings,
    })
    .from(records)
    .leftJoin(listings, eq(listings.address, records.address))
    .where(and(isNull(records.masterAddress), gt(records.readUpTo, 0)))
  const top = rows
    .map((row) => rankFactsOf(row, row.listing, row.figures, row.allTrades, DEFAULT_TRADER_PERIOD))
    .filter((facts) => whyNotRanked(facts, rules, DEFAULT_TRADER_PERIOD, now) === null)
    .map((facts) => ({ ...facts, rating: ratingOf({ ...facts, ageDays: accountAgeDays(facts.firstDay, now) }, rules) }))
    .sort(compareByRating)
    .slice(0, rules.tableShows)
    .map((facts) => facts.address)
  await database.transaction(async (tx) => {
    await tx.update(records).set({ ranked: false }).where(eq(records.ranked, true))
    for (let at = 0; at < top.length; at += 500) {
      await tx
        .update(records)
        .set({ ranked: true })
        .where(inArray(records.address, top.slice(at, at + 500)))
    }
  })
}

/**
 * Wallets that pass the first cut, how many of them were ever read, how many
 * have to be read once more for the sizes of their trades, and how many
 * figures are being worked out again with a new smallest trade.
 */
export async function countReading(
  rules: TraderRules,
  database: CustomShellDb = db,
  now: number = Date.now()
): Promise<{ toRead: number; read: number; toSize: number; counting: number }> {
  const passedBy = (which: SQL | undefined) =>
    sql<number>`count(*) filter (where ${exists(
      database
        .select({ one: sql`1` })
        .from(records)
        .where(and(eq(records.address, listings.address), which))
    )})`.mapWith(Number)
  const [row] = await database
    .select({
      toRead: count(),
      read: passedBy(isNotNull(records.readAt)),
      toSize: passedBy(and(toSize(rules, now), isNull(records.masterAddress))),
      counting: passedBy(
        sql`${records.figuresSmallestUsd} <> ${rules.smallestTradeUsd}::double precision and ${records.readUpTo} > 0`
      ),
    })
    .from(listings)
    .where(firstCut(rules))
  return row
}
