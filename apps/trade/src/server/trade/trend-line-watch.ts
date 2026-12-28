import { and, eq, inArray, max, sql } from "drizzle-orm"

import type { MarketKey } from "@/lib/protocols/contracts"
import { isHistorySource } from "@/lib/protocols/history-source"
import { intervalMs } from "@/lib/trade/chart-history"
import {
  readTrendLineSettings,
  TREND_LINES,
  trendLinesAlertOn,
  type TrendLineAlertInterval,
  type TrendLineSettings,
} from "@/lib/trade/indicators/trend-lines"
import { readIndicatorSettings } from "@/lib/trade/indicators/registry"
import { db, type CustomShellDb } from "@/server/db"
import {
  FAILED_PAIR_REST_MS,
  giveUpAfter,
  OutOfTime,
  PASS_BUDGET_MS,
} from "@/server/trade/candle-refresh"
import {
  tradeCandleCoverage,
  tradePrefs,
  tradeTrendLines,
} from "@/server/trade/schema"
import {
  closedThrough,
  trendLineSource,
  type TrendLineSource,
} from "@/server/trade/trend-line-candles"
import {
  FIRST_WALK_CANDLES,
  forgetOldTrendLines,
  loadWatchedCoins,
  walkTrendLines,
} from "@/server/trade/trend-lines"

/**
 * The background half of the Trend lines indicator: the coins that send
 * alerts get their lines walked whether or not anybody has them open.
 *
 * New candles come from the shared top-up in `candle-refresh.ts`, so a coin
 * waits here until its candle is saved. The exceptions are a coin watched for
 * the first time and a market the top-up leaves alone, such as a Hyperliquid
 * stock, which are filled here.
 */

type Job = {
  userId: string
  marketKey: MarketKey
  interval: TrendLineAlertInterval
  source: TrendLineSource
  settings: TrendLineSettings
  /** The end of the newest candle there could be. */
  to: number
}

/**
 * Charts one pass may fill from the exchange itself, which is every
 * Hyperliquid stock. Hyperliquid allows 1,200 of request weight a minute for
 * the whole app, orders included. A chart's first fill spends about 70 of it
 * and each later candle about 20. A pass runs every 15 seconds, so two leave
 * most of it alone even while many stocks are filled for the first time. The
 * rest wait for the next pass.
 */
const OWN_FILLS_PER_PASS = 2

/** The newest candle end each chart was walked to, so nothing is read twice. */
const walkedTo = new Map<string, number>()
/** Charts that failed, and when they may be tried again. */
const restingUntil = new Map<string, number>()
const HOUR_MS = 3_600_000
let forgottenAt = 0
let passInFlight = false

const keyOf = ({ userId, marketKey, interval }: Omit<Job, "source" | "settings" | "to">) =>
  `${userId} ${marketKey} ${interval}`

export async function watchTrendLines(
  database: CustomShellDb = db,
  now: number = Date.now(),
  /** Only tests pass this, to prove the budget without waiting for it. */
  budgetMs: number = PASS_BUDGET_MS
): Promise<void> {
  if (passInFlight) return
  passInFlight = true
  try {
    if (now - forgottenAt >= HOUR_MS) {
      forgottenAt = now
      await forgetOldTrendLines(now, database)
    }
    await walkWatchedCoins(database, now, budgetMs)
  } finally {
    passInFlight = false
  }
}

/** Every chart that may have a candle nobody has worked in yet. */
async function chartsToWalk(
  database: CustomShellDb,
  now: number
): Promise<Job[]> {
  const accounts = await database
    .select({ userId: tradePrefs.userId, indicators: tradePrefs.indicators })
    .from(tradePrefs)
    .where(
      sql`${tradePrefs.indicators} -> ${TREND_LINES} ->> 'on' = 'true'`
    )
  const jobs: Job[] = []
  for (const { userId, indicators } of accounts) {
    const settings = readTrendLineSettings(
      readIndicatorSettings(indicators)[TREND_LINES].params
    )
    if (!settings.breakAlert && !settings.squeeze && !settings.newLines) {
      continue
    }
    const intervals = settings.intervals.filter(trendLinesAlertOn)
    if (intervals.length === 0) continue
    const { coins } = await loadWatchedCoins(userId, settings.favoritesOnly, {
      now,
      database,
    })
    for (const marketKey of coins) {
      for (const interval of intervals) {
        const source = await trendLineSource(marketKey, interval).catch(
          () => null
        )
        if (!source) continue
        const job = { userId, marketKey, interval }
        const key = keyOf(job)
        const to = closedThrough(source.key, interval, now)
        if (walkedTo.get(key) === to) continue
        if ((restingUntil.get(key) ?? 0) > now) continue
        jobs.push({ ...job, source, settings, to })
      }
    }
  }
  return jobs
}

async function walkWatchedCoins(
  database: CustomShellDb,
  now: number,
  budgetMs: number
): Promise<void> {
  const startedAt = Date.now()
  const left = () => budgetMs - (Date.now() - startedAt)
  const jobs = await chartsToWalk(database, now)
  if (jobs.length === 0) return

  const pairOf = (key: string, interval: string) => `${key} ${interval}`
  const saved = new Map(
    (
      await database
        .select({
          marketKey: tradeCandleCoverage.marketKey,
          interval: tradeCandleCoverage.interval,
          end: max(tradeCandleCoverage.toTime),
        })
        .from(tradeCandleCoverage)
        .where(
          inArray(tradeCandleCoverage.marketKey, [
            ...new Set(jobs.map((job) => job.source.key)),
          ])
        )
        .groupBy(tradeCandleCoverage.marketKey, tradeCandleCoverage.interval)
    ).map((row) => [pairOf(row.marketKey, row.interval), row.end ?? 0])
  )
  const rows = new Map(
    (
      await database
        .select({
          userId: tradeTrendLines.userId,
          marketKey: tradeTrendLines.marketKey,
          interval: tradeTrendLines.interval,
          through: sql<number | null>`(${tradeTrendLines.state} ->> 'through')::float8`,
        })
        .from(tradeTrendLines)
        .where(
          and(
            inArray(tradeTrendLines.userId, [
              ...new Set(jobs.map((job) => job.userId)),
            ]),
            eq(sql`jsonb_typeof(${tradeTrendLines.state})`, "object")
          )
        )
    ).map((row) => [`${row.userId} ${row.marketKey} ${row.interval}`, row.through])
  )

  let ownFills = 0
  for (const job of jobs) {
    if (left() <= 0) return
    const key = keyOf(job)
    const step = intervalMs(job.interval)
    const through = rows.get(key) ?? null
    const carriesOn =
      through !== null && through > job.to - FIRST_WALK_CANDLES * step
    const topsUp = job.source.fills && isHistorySource(job.source.key)
    const savedTo = saved.get(pairOf(job.source.key, job.interval)) ?? 0
    // The shared top-up has not saved this candle yet. The next pass looks.
    if (carriesOn && topsUp && savedTo < job.to) continue
    if (job.source.fills && !topsUp && savedTo < job.to) {
      if (ownFills === OWN_FILLS_PER_PASS) continue
      ownFills += 1
    }
    try {
      await giveUpAfter(
        Math.max(1, left()),
        walkTrendLines(job, { ...job, watched: true, now, database })
      )
      walkedTo.set(key, job.to)
    } catch (error) {
      restingUntil.set(key, now + FAILED_PAIR_REST_MS)
      if (error instanceof OutOfTime) return
      console.warn(
        `[trend-lines] ${job.marketKey} ${job.interval} failed, left alone for ${FAILED_PAIR_REST_MS / 60_000} minutes: ${
          error instanceof Error ? error.message : String(error)
        }`
      )
    }
  }
}
