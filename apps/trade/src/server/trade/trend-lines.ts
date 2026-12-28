import { and, desc, eq, gt, inArray, isNull, lt, max, or, sql } from "drizzle-orm"

import {
  marketChartHref,
  parseMarketKey,
  type MarketKey,
} from "@/lib/protocols/contracts"
import { intervalMs } from "@/lib/trade/chart-history"
import type { ChartInterval } from "@/lib/trade/chart-interval"
import {
  bufferedAlert,
  ruledAlert,
  type Drawing,
  type DrawingShape,
} from "@/lib/trade/drawings"
import {
  readTrendLineSettings,
  TREND_LINES,
  trendLinesAlertOn,
  type TrendLineSettings,
} from "@/lib/trade/indicators/trend-lines"
import {
  chartTrendLines,
  ownSameLine,
  TREND_LINE_GONE,
  type ChartTrendLines,
  type TrendLineAlertCoins,
  type TrendLineRef,
} from "@/lib/trade/trend-line-chart"
import {
  EMPTY_TREND_LINES,
  stepTrendLines,
  swapTrendLine,
  TREND_LINE_PAIRS,
  trendLineCandlesNeeded,
  type TrendLineEvent,
  type TrendLineState,
} from "@/lib/trade/trend-line-walk"
import {
  isSameTrendLine,
  trendLineKey,
  trendLinePrice,
  usualCandle,
  type TrendLineCandle,
} from "@/lib/trade/trend-lines"
import { trendLineNoticeWords } from "@/lib/trade/trade-notice-words"
import { uuid } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { getProtocol } from "@/server/protocols/registry"
import { candleCloseTime } from "@/server/trade/alert-candles"
import { knownSplits } from "@/server/trade/candle-store"
import { loadChartDrawings, saveChartDrawing } from "@/server/trade/drawings"
import { lockGridLineStops } from "@/server/trade/grid-line-stops"
import { writeTradeNotice } from "@/server/trade/notices"
import {
  loadIndicators,
  loadLineAlertsPaused,
  loadTrendLineFolders,
} from "@/server/trade/prefs"
import {
  tradeChartDrawings,
  tradeMarketFolderItems,
  tradeMarketFolders,
  tradeTrendLines,
} from "@/server/trade/schema"
import {
  loadTrendLineCandles,
  trendLineSource,
  type TrendLineSource,
} from "@/server/trade/trend-line-candles"

/**
 * The saved lines of the Trend lines indicator, and the one walk that moves
 * them on.
 *
 * An open chart and the background job both call `walkTrendLines`. It locks
 * the row, works in every candle that closed since, and sends the alerts in
 * the same transaction. So whichever of the two gets there first sends them,
 * and the other finds nothing left to do.
 */

/** How many closed candles a first look walks through. */
export const FIRST_WALK_CANDLES = 1_000
/** Candles worked through before other work on the server gets a turn. */
const CANDLES_A_TURN = 200
/** An alert this many candles late is not sent. */
const LATE_CANDLES = 2
const MOST_WATCHED_COINS = 100
const DAY_MS = 86_400_000
/** With Favorites only off, coins opened this lately send alerts too. */
const OPENED_LATELY_MS = 7 * DAY_MS
/** Lines nobody opened or watched for this long are deleted. */
const FORGET_MS = 30 * DAY_MS

async function loadTrendLineSettings(
  userId: string,
  database: CustomShellDb = db
): Promise<TrendLineSettings | null> {
  const { on, params } = (await loadIndicators(userId, database))[TREND_LINES]
  return on ? readTrendLineSettings(params) : null
}

/**
 * The coins that send alerts, at most a hundred: Fav first, then the folders
 * picked in the settings, then coins opened in the last week when Favorites
 * only is off. `wanted` is how many there would be without the limit.
 */
export async function loadWatchedCoins(
  userId: string,
  favoritesOnly: boolean,
  { now = Date.now(), database = db }: { now?: number; database?: CustomShellDb } = {}
): Promise<{ coins: MarketKey[]; wanted: number }> {
  const picked = await loadTrendLineFolders(userId, database)
  const inFolders = await database
    .select({ marketKey: tradeMarketFolderItems.marketKey })
    .from(tradeMarketFolderItems)
    .innerJoin(
      tradeMarketFolders,
      eq(tradeMarketFolders.id, tradeMarketFolderItems.folderId)
    )
    .where(
      and(
        eq(tradeMarketFolders.userId, userId),
        or(
          eq(tradeMarketFolders.isFav, true),
          inArray(tradeMarketFolders.id, picked)
        )
      )
    )
    .orderBy(
      desc(tradeMarketFolders.isFav),
      tradeMarketFolders.position,
      tradeMarketFolders.id,
      tradeMarketFolderItems.createdAt
    )
  const opened = favoritesOnly
    ? []
    : await database
        .select({ marketKey: tradeTrendLines.marketKey })
        .from(tradeTrendLines)
        .where(
          and(
            eq(tradeTrendLines.userId, userId),
            gt(tradeTrendLines.openedAt, new Date(now - OPENED_LATELY_MS))
          )
        )
        .groupBy(tradeTrendLines.marketKey)
        .orderBy(desc(max(tradeTrendLines.openedAt)))
  const coins = [
    ...new Set([...inFolders, ...opened].map((row) => row.marketKey)),
  ].filter((key) => parseMarketKey(key) !== null)
  return { coins: coins.slice(0, MOST_WATCHED_COINS), wanted: coins.length }
}

type Row = { userId: string; marketKey: MarketKey; interval: ChartInterval }

const rowIs = ({ userId, marketKey, interval }: Row) =>
  and(
    eq(tradeTrendLines.userId, userId),
    eq(tradeTrendLines.marketKey, marketKey),
    eq(tradeTrendLines.interval, interval)
  )

/** Goes up when the walk itself changes, so lines saved before it start again. */
const WALK_VERSION = 7

/** The settings that move lines or breaks, and the candles they come from. */
async function basisOf(
  settings: TrendLineSettings,
  source: MarketKey,
  database: CustomShellDb
): Promise<string> {
  const splits = await knownSplits(source, database)
  return JSON.stringify([
    WALK_VERSION,
    settings.walk,
    source,
    splits.at(-1) ?? null,
  ])
}

/** Remembers that a chart was opened, whatever timeframe it was on. */
async function rememberOpened(
  row: Row,
  now: number,
  database: CustomShellDb = db
): Promise<void> {
  const openedAt = new Date(now)
  await database
    .insert(tradeTrendLines)
    .values({ ...row, openedAt })
    .onConflictDoUpdate({
      target: [
        tradeTrendLines.userId,
        tradeTrendLines.marketKey,
        tradeTrendLines.interval,
      ],
      set: { openedAt },
    })
}

type WalkedTrendLines = {
  state: TrendLineState
  candles: TrendLineCandle[]
}

/**
 * Works every newly closed candle into one chart's saved lines.
 *
 * A first walk, and one after the settings or the stock's units changed,
 * starts from nothing and sends nothing. It answers with the track record
 * already there.
 */
export async function walkTrendLines(
  row: Row,
  {
    source,
    settings,
    watched,
    now = Date.now(),
    database = db,
  }: {
    source: TrendLineSource
    settings: TrendLineSettings
    /** Whether this coin sends alerts. */
    watched: boolean
    now?: number
    database?: CustomShellDb
  }
): Promise<WalkedTrendLines> {
  const readRow = (from: CustomShellDb) =>
    from
      .select({ basis: tradeTrendLines.basis, state: tradeTrendLines.state })
      .from(tradeTrendLines)
      .where(rowIs(row))
  const [before] = await readRow(database)
  const carriesOn = before?.basis === (await basisOf(settings, source.key, database))

  // Candles are fetched before the row is locked. A slow exchange can take a
  // minute, and nothing else may wait on it that long.
  const candles = await loadTrendLineCandles({
    source,
    interval: row.interval,
    count: FIRST_WALK_CANDLES + trendLineCandlesNeeded(settings.walk),
    fillFrom: (carriesOn && before?.state?.through) || null,
    now,
    database,
  })
  // Read again, because filling the store is what finds a stock split.
  const basis = await basisOf(settings, source.key, database)

  return database.transaction(async (tx) => {
    await tx.insert(tradeTrendLines).values(row).onConflictDoNothing()
    const [saved] = await readRow(tx).for("update")
    const newest = candles.at(-1)?.openTime ?? null
    let state = saved?.basis === basis ? saved.state : null
    let next = state?.through
      ? candles.findIndex((candle) => candle.openTime > state!.through!)
      : 0
    if (state && next === -1) return { state, candles }
    if (!state || candles.length - next > FIRST_WALK_CANDLES) {
      state = EMPTY_TREND_LINES
      next = Math.max(0, candles.length - FIRST_WALK_CANDLES)
    }
    if (newest === null) return { state, candles }

    const drawings = await loadChartDrawings(row.userId, row.marketKey, tx)
    const alerts = state.through !== null && watched
    const events: TrendLineEvent[] = []
    for (let index = next; index < candles.length; index += 1) {
      const step = stepTrendLines(state, candles, index, settings.walk, {
        drawings,
        squeezeCandles: settings.squeezeCandles,
      })
      state = step.state
      if (alerts) events.push(...step.events)
      if ((index - next) % CANDLES_A_TURN === CANDLES_A_TURN - 1) {
        await new Promise((resolve) => setImmediate(resolve))
      }
    }
    await tx
      .update(tradeTrendLines)
      .set({ basis, state, updatedAt: new Date(now) })
      .where(rowIs(row))
    if (events.length > 0) {
      await sendAlerts(row, events, {
        settings,
        drawings,
        candles,
        now,
        database: tx,
      })
    }
    return { state, candles }
  })
}

/** Writes the notices for what the newest candles did. */
async function sendAlerts(
  { userId, marketKey, interval }: Row,
  events: readonly TrendLineEvent[],
  {
    settings,
    drawings,
    candles,
    now,
    database,
  }: {
    settings: TrendLineSettings
    drawings: readonly Drawing[]
    candles: readonly TrendLineCandle[]
    now: number
    database: CustomShellDb
  }
): Promise<void> {
  if (!trendLinesAlertOn(interval)) return
  const latest = now - LATE_CANDLES * intervalMs(interval)
  const wanted = events.filter((event) => {
    if (candleCloseTime(event.time, interval) < latest) return false
    if (event.kind === "squeeze") return settings.squeeze
    if (event.kind === "new") return settings.newLines
    if (!settings.breakAlert) return false
    if ((event.kind === "retest") !== settings.retest) return false
    if (!settings.skipMine) return true
    // Their own line's alert says it already. One that fired on this very
    // candle counts, because the engine may have got there first.
    const size = usualCandle(
      candles,
      candles.findIndex((candle) => candle.openTime === event.time)
    )
    const own = ownSameLine(event.line, drawings, { through: event.time, size })
    const firedAt = own?.alert?.firedAt
    return !own?.alert || (firedAt != null && firedAt < event.time)
  })
  if (wanted.length === 0) return
  if (await loadLineAlertsPaused(userId, database)) return

  // Both pairs breaking the same way on one candle is one notice.
  const notices = new Map(
    wanted.map((event) => {
      const which =
        event.kind === "squeeze" ? event.pair : "side" in event ? event.side : ""
      return [`${event.time}:${event.kind}:${which}`, event]
    })
  )
  for (const [key, event] of notices) {
    const line = "line" in event ? event.line : null
    await writeTradeNotice({
      userId,
      ...trendLineNoticeWords({
        marketKey,
        interval,
        event,
        price: line && trendLinePrice(line, event.time),
        buffer: settings.walk.breakBuffer,
      }),
      href: marketChartHref(marketKey),
      soundKind: event.kind === "new" ? null : "alert",
      noticeKey: `trend-lines:${marketKey}:${interval}:${key}`,
      createdAt: new Date(now),
      database,
    })
  }
}

function onChart(
  { state, candles }: WalkedTrendLines,
  settings: TrendLineSettings
): ChartTrendLines | null {
  const at = candles.findIndex((one) => one.openTime === state.through)
  return chartTrendLines(
    state,
    settings.walk,
    usualCandle(candles, at),
    (pair, side) =>
      swapTrendLine(state, candles, settings.walk, pair, side) !== null
  )
}

/**
 * One chart's lines, walked up to the newest closed candle. Null when there
 * are none to show: switched off, off on this timeframe, or a coin nobody
 * keeps candles for. The settings window says which.
 */
export async function openTrendLines(
  row: Row,
  { now = Date.now(), database = db }: { now?: number; database?: CustomShellDb } = {}
): Promise<ChartTrendLines | null> {
  const settings = await loadTrendLineSettings(row.userId, database)
  if (!settings) return null
  await rememberOpened(row, now, database)
  if (!settings.intervals.includes(row.interval)) return null
  const source = await trendLineSource(row.marketKey, row.interval)
  if (!source) return null
  const { coins } = await loadWatchedCoins(row.userId, settings.favoritesOnly, {
    now,
    database,
  })
  const walked = await walkTrendLines(row, {
    source,
    settings,
    watched: coins.includes(row.marketKey),
    now,
    database,
  })
  return onChart(walked, settings)
}

/** The saved lines, locked, with the clicked one checked to still be there. */
async function withLine<Result>(
  row: Row,
  ref: TrendLineRef,
  { now, database }: { now: number; database: CustomShellDb },
  change: (held: {
    tx: CustomShellDb
    settings: TrendLineSettings
    walked: WalkedTrendLines
    line: NonNullable<NonNullable<TrendLineState["pairs"]["recent"]>["top"]>
  }) => Promise<{ state: TrendLineState; result: Result }>
): Promise<{ lines: ChartTrendLines | null; result: Result }> {
  const settings = await loadTrendLineSettings(row.userId, database)
  const source =
    settings && (await trendLineSource(row.marketKey, row.interval))
  if (!settings || !source) throw new Error(TREND_LINE_GONE)
  const candles = await loadTrendLineCandles({
    source,
    interval: row.interval,
    count: FIRST_WALK_CANDLES + trendLineCandlesNeeded(settings.walk),
    fillFrom: false,
    now,
    database,
  })
  return database.transaction(async (tx) => {
    const [saved] = await tx
      .select({ state: tradeTrendLines.state })
      .from(tradeTrendLines)
      .where(rowIs(row))
      .for("update")
    const state = saved?.state
    const line = state?.pairs[ref.pair]?.[ref.side]
    if (!state || !line || trendLineKey(ref.side, line) !== ref.key) {
      throw new Error(TREND_LINE_GONE)
    }
    const walked = { state, candles }
    const changed = await change({ tx, settings, walked, line })
    await tx
      .update(tradeTrendLines)
      .set({ state: changed.state, updatedAt: new Date(now) })
      .where(rowIs(row))
    return {
      lines: onChart({ state: changed.state, candles }, settings),
      result: changed.result,
    }
  })
}

/** Swaps one line for the next best on its side. No notice is sent. */
export async function swapSavedTrendLine(
  row: Row,
  ref: TrendLineRef,
  { now = Date.now(), database = db }: { now?: number; database?: CustomShellDb } = {}
): Promise<ChartTrendLines | null> {
  const { lines } = await withLine(
    row,
    ref,
    { now, database },
    async ({ settings, walked }) => ({
      // With no other line left, the one that is there stays.
      state:
        swapTrendLine(
          walked.state,
          walked.candles,
          settings.walk,
          ref.pair,
          ref.side
        ) ?? walked.state,
      result: null,
    })
  )
  return lines
}

/**
 * Keeps a line: it becomes the person's own trendline, and code leaves that
 * side alone until its line breaks or gets too old.
 *
 * On a watched coin the new trendline starts with its alert on, set the way
 * the indicator's is. Keeping a line would silence it otherwise.
 */
export async function keepTrendLine(
  row: Row,
  ref: TrendLineRef,
  { now = Date.now(), database = db }: { now?: number; database?: CustomShellDb } = {}
): Promise<{ lines: ChartTrendLines | null; drawing: Drawing }> {
  const kept = await withLine(
    row,
    ref,
    { now, database },
    async ({ tx, settings, walked, line }) => {
      const id = uuid()
      const shape: DrawingShape = {
        kind: "trendline",
        from: line.from,
        to: line.to,
        extendRight: true,
      }
      await lockGridLineStops(row.userId, tx)
      await saveChartDrawing(
        row.userId,
        row.marketKey,
        { id, shape },
        null,
        now,
        tx
      )
      const { coins } = await loadWatchedCoins(
        row.userId,
        settings.favoritesOnly,
        { now, database: tx }
      )
      const brokenAt = walked.state.pairs[ref.pair]?.broken[ref.side]
      const alert =
        settings.breakAlert &&
        trendLinesAlertOn(row.interval) &&
        coins.includes(row.marketKey)
          ? ruledAlert(
              bufferedAlert(
                {
                  // From the side, not the price, which can already be past
                  // the line in the middle of a candle. A line that broke
                  // waits for price to come back across it.
                  direction:
                    (ref.side === "top") === (brokenAt === undefined)
                      ? "above"
                      : "below",
                  armedAt: now,
                  firedAt: null,
                },
                settings.walk.breakBuffer || null
              ),
              {
                // A drawn line waits for a close or for a retest, not both.
                closeInterval: settings.retest ? null : row.interval,
                volumeMultiple: null,
                retest: settings.retest,
              }
            )
          : null
      if (alert) {
        await tx
          .update(tradeChartDrawings)
          .set({ alert })
          .where(
            and(
              eq(tradeChartDrawings.userId, row.userId),
              eq(tradeChartDrawings.id, id)
            )
          )
      }
      const { state, candles } = walked
      const through = state.through!
      const size = usualCandle(
        candles,
        candles.findIndex((candle) => candle.openTime === through)
      )
      // Both pairs often draw the same line. Keeping it keeps it in both, or
      // the other pair's copy would come back once this one is dragged away.
      const pairs = { ...state.pairs }
      for (const other of TREND_LINE_PAIRS) {
        const pair = pairs[other]
        const same = pair?.[ref.side]
        if (pair && same && isSameTrendLine(same, shape, through, size)) {
          pairs[other] = { ...pair, kept: { ...pair.kept, [ref.side]: id } }
        }
      }
      return { state: { ...state, pairs }, result: { id, shape, alert } }
    }
  )
  return { lines: kept.lines, drawing: kept.result }
}

/** Why a chart has fewer lines or later alerts than the settings ask for. */
async function chartNotes(
  { marketKey, interval }: Pick<Row, "marketKey" | "interval">,
  settings: TrendLineSettings,
  now: number
): Promise<string[]> {
  if (!settings.intervals.includes(interval)) return []
  const source = await trendLineSource(marketKey, interval)
  if (!source) {
    return [
      "There are no saved candles for this coin, so code can't draw lines on it.",
    ]
  }
  const notes: string[] = []
  const { recent, bigger } = settings.walk.pairs
  const most = Math.max(recent?.lookback ?? 0, bigger?.lookback ?? 0)
  const { length } = await loadTrendLineCandles({
    source,
    interval,
    count: most,
    fillFrom: false,
    now,
  })
  if (recent && length < recent.lookback) {
    notes.push(
      `Too few closed candles on ${interval}. The recent lines need ${recent.lookback} and there are ${length}.`
    )
  } else if (bigger && length < bigger.lookback) {
    notes.push(
      `No bigger-picture lines on ${interval} yet. They need ${bigger.lookback} closed candles and there are ${length}.`
    )
  }
  // The day is published after it ends, so only a day's last candles are on
  // time, and a day candle is one of them.
  const { markets } = getProtocol(parseMarketKey(source.key)!.protocol)
  if (markets.historyPublishedThrough && intervalMs(interval) < DAY_MS) {
    notes.push(
      `Stock candles arrive a day late. On ${interval} the lines are a day behind and most breaks send no alert.`
    )
  }
  return notes
}

/** What the settings window shows beside the settings themselves. */
export async function loadTrendLineAlertCoins(
  row: Row,
  now = Date.now()
): Promise<TrendLineAlertCoins> {
  const { params } = (await loadIndicators(row.userId))[TREND_LINES]
  const settings = readTrendLineSettings(params)
  const [folders, picked, watched, notes] = await Promise.all([
    db
      .select({
        id: tradeMarketFolders.id,
        name: tradeMarketFolders.name,
        protocol: tradeMarketFolders.protocol,
        network: tradeMarketFolders.network,
        coins: sql<number>`count(${tradeMarketFolderItems.marketKey})::int`,
      })
      .from(tradeMarketFolders)
      .leftJoin(
        tradeMarketFolderItems,
        eq(tradeMarketFolderItems.folderId, tradeMarketFolders.id)
      )
      .where(
        and(
          eq(tradeMarketFolders.userId, row.userId),
          // Fav always sends alerts, so it is not one to pick.
          eq(tradeMarketFolders.isFav, false)
        )
      )
      .groupBy(tradeMarketFolders.id)
      .orderBy(
        tradeMarketFolders.protocol,
        tradeMarketFolders.network,
        tradeMarketFolders.position
      ),
    loadTrendLineFolders(row.userId),
    loadWatchedCoins(row.userId, settings.favoritesOnly, { now }),
    chartNotes(row, settings, now),
  ])
  return {
    folders,
    // A folder that was deleted is left out.
    picked: picked.filter((id) => folders.some((folder) => folder.id === id)),
    watching: watched.coins.length,
    wanted: watched.wanted,
    notes,
  }
}

/** Deletes lines that nobody has opened or watched for thirty days. */
export async function forgetOldTrendLines(
  now: number,
  database: CustomShellDb = db
): Promise<void> {
  const old = new Date(now - FORGET_MS)
  await database
    .delete(tradeTrendLines)
    .where(
      and(
        lt(tradeTrendLines.updatedAt, old),
        or(isNull(tradeTrendLines.openedAt), lt(tradeTrendLines.openedAt, old))
      )
    )
}
