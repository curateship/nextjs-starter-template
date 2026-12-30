import * as React from "react"

import { readVwapCandles } from "@/lib/api/trade/vwap"
import { intervalMs } from "@/lib/trade/chart-history"
import type { ChartInterval } from "@/lib/trade/chart-interval"
import type { VwapReach } from "@/lib/trade/indicators/vwap"
import type { VwapBar, VwapCandles } from "@/lib/trade/vwap"

/**
 * The candles VWAP is built from, for the coin on screen.
 *
 * One read per coin, shared by the chart, the rules box and the check before
 * an entry. The next one waits for the next candle close and asks only for
 * what is new.
 */

export type VwapLoad =
  | { status: "loading" }
  | { status: "failed" }
  /** `from` is how far back was asked for, which can be more than there was. */
  | { status: "ready"; candles: VwapCandles; from: number }

type Entry = {
  candles: VwapCandles | null
  /** How far back was asked for, which can be more than there was. */
  from: number
  failed: boolean
  readAgainAt: number
}

const RETRY_MS = 60_000
/** A second past the wait the server itself puts in. */
const SETTLE_MS = 6_000
const MAX_ENTRIES = 20

const entries = new Map<string, Entry>()
const reading = new Set<string>()
const listeners = new Set<() => void>()
const LOADING: VwapLoad = { status: "loading" }
const FAILED: VwapLoad = { status: "failed" }

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Only 1m and 5m charts read candles of their own. The rest share one entry. */
const keyOf = (marketKey: string, interval: ChartInterval) =>
  `${marketKey}|${interval === "1m" || interval === "5m" ? interval : "15m"}`

function remember(key: string, entry: Entry) {
  entries.delete(key)
  entries.set(key, entry)
  if (entries.size > MAX_ENTRIES) entries.delete(entries.keys().next().value!)
  for (const listener of listeners) listener()
}

type Slice = { bars: VwapBar[]; loadedFrom: number; through: number }

/** New candles behind the ones already here, or null when a hole is between. */
function joined<T extends Slice>(had: T, next: T): T | null {
  if (next.loadedFrom > had.through) return null
  return {
    ...next,
    bars: [
      ...had.bars.filter((bar) => bar.openTime < next.loadedFrom),
      ...next.bars,
    ],
    loadedFrom: Math.min(had.loadedFrom, next.loadedFrom),
  }
}

/** Null when what is new doesn't fit on, and it all has to be read again. */
export function joinVwapCandles(
  had: VwapCandles,
  next: VwapCandles
): VwapCandles | null {
  if (had.source !== next.source || had.barMs !== next.barMs) return null
  const base = joined(had, next)
  if (!base) return null
  // A failed read of the small candles keeps the ones already here.
  const fine =
    had.fine && next.fine ? joined(had.fine, next.fine) : (next.fine ?? had.fine)
  return { ...base, fine: fine ?? next.fine }
}

async function read(marketKey: string, interval: ChartInterval, from: number) {
  const key = keyOf(marketKey, interval)
  if (reading.has(key)) return
  reading.add(key)
  const had = entries.get(key)
  const kept = had?.candles && had.from <= from ? had.candles : null
  try {
    // One candle over again, so an exchange's first candle isn't taken for
    // the place its history starts.
    let candles = await readVwapCandles({
      marketKey,
      interval,
      from: kept ? kept.through - kept.barMs : from,
      fineFrom: kept?.fine ? kept.fine.through - 15 * 60_000 : 0,
    })
    if (kept) {
      candles =
        joinVwapCandles(kept, candles) ??
        (await readVwapCandles({ marketKey, interval, from, fineFrom: 0 }))
    }
    const now = Date.now()
    const inside = intervalMs(interval) < candles.barMs
    const step = inside ? intervalMs(interval) : candles.barMs
    const next = (Math.floor((now - SETTLE_MS) / step) + 1) * step + SETTLE_MS
    // The small candles failed, or the newest one wasn't published yet.
    const newest = inside ? candles.fine : candles
    const late = !newest || newest.through < next - SETTLE_MS - step
    remember(key, {
      candles,
      from: kept ? Math.min(had!.from, from) : from,
      failed: false,
      readAgainAt: late ? now + RETRY_MS : next,
    })
  } catch {
    // Older candles still draw a right line up to where they end.
    remember(key, {
      candles: had?.candles ?? null,
      from: had?.from ?? from,
      failed: true,
      readAgainAt: Date.now() + RETRY_MS,
    })
  } finally {
    reading.delete(key)
  }
}

/** Reads again now. "Loading" until it answers, so a second failure says so. */
export function retryVwapCandles(marketKey: string, interval: ChartInterval) {
  const key = keyOf(marketKey, interval)
  const entry = entries.get(key)
  if (entry) remember(key, { ...entry, failed: false, readAgainAt: 0 })
}

/**
 * `reachAt` says how far back to read at a given moment. Null reads nothing,
 * and hands over what is already here. A coin that isn't here yet gets the
 * short read first, and the long one replaces it when it arrives.
 */
export function useVwapCandles(
  marketKey: string | null,
  interval: ChartInterval,
  reachAt: ((now: number) => VwapReach) | null
): VwapLoad {
  const key = marketKey === null ? null : keyOf(marketKey, interval)
  const readEntry = () => (key === null ? undefined : entries.get(key))
  const entry = React.useSyncExternalStore(subscribe, readEntry, readEntry)
  const [tick, setTick] = React.useState(0)

  React.useEffect(() => {
    if (!marketKey || !reachAt) return
    const now = Date.now()
    const { first, all } = reachAt(now)
    const from = entry?.candles ? all : first
    const deeper = entry !== undefined && from < entry.from && !entry.failed
    if (!entry || deeper || now >= entry.readAgainAt) {
      void read(marketKey, interval, from)
      return
    }
    const timer = window.setTimeout(
      () => setTick((count) => count + 1),
      Math.max(1_000, entry.readAgainAt - now)
    )
    return () => window.clearTimeout(timer)
  }, [marketKey, interval, reachAt, entry, tick])

  const candles = entry?.candles ?? null
  const from = entry?.from ?? 0
  const failed = entry?.failed === true
  return React.useMemo(() => {
    if (candles) return { status: "ready", candles, from }
    return failed ? FAILED : LOADING
  }, [candles, from, failed])
}
