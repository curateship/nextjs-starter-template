import * as React from "react"

import {
  retryVwapCandles,
  useVwapCandles,
  type VwapLoad,
} from "@/components/trade/use-vwap-candles"
import type { ShownVwapLevel } from "@/components/trade/vwap-level-layer"
import { useErrorToast } from "@/lib/toast/error-toast"
import type { CandleBar } from "@/lib/protocols/contracts"
import type { ChartInterval } from "@/lib/trade/chart-interval"
import type { Drawing } from "@/lib/trade/drawings"
import type {
  IndicatorSettings,
  IndicatorState,
} from "@/lib/trade/indicators/registry"
import {
  VWAP,
  readVwapSettings,
  vwapChartReach,
  vwapChartLines,
  vwapLineFits,
  vwapLoadFrom,
  vwapTradeLines,
} from "@/lib/trade/indicators/vwap"
import {
  groupVwapLevels,
  vwapLevels,
  vwapReading,
  vwapTracks,
  type VwapLineId,
  type VwapReading,
} from "@/lib/trade/vwap"
import { vwapGroupTag, vwapLevelName } from "@/lib/trade/vwap-level-names"
import { vwapRuleFrom, type VwapFacts } from "@/lib/trade/vwap-rule"

const NO_LEVELS: ShownVwapLevel[] = []

/** The candles never arrived, and something on screen is waiting for them. */
function useVwapFailure(
  marketKey: string | null,
  interval: ChartInterval,
  load: VwapLoad,
  wanted: boolean
) {
  useErrorToast(
    marketKey && wanted && load.status === "failed"
      ? "VWAP could not load the candles it needs. The chart is still working."
      : null,
    () => {
      if (marketKey) retryVwapCandles(marketKey, interval)
    }
  )
}

/**
 * VWAP for the chart on screen: the lines for the indicator, the past levels
 * for their own layer, and the values a trading rule reads. One set of
 * candles feeds all three.
 */
export function useChartVwap({
  marketKey,
  interval,
  state,
  ruleLines,
  candles,
  drawings,
}: {
  marketKey: string | null
  interval: ChartInterval
  /** The indicator's switch and settings on this chart. */
  state: IndicatorState | undefined
  /** The lines the switched-on trading rules read, whatever the chart shows. */
  ruleLines: readonly VwapLineId[]
  candles: readonly CandleBar[]
  drawings: readonly Drawing[]
}) {
  const settings = React.useMemo(
    () => readVwapSettings(state?.params ?? {}),
    [state?.params]
  )
  const on = state?.on === true
  const chartLines = React.useMemo(
    () => (on ? vwapChartLines(settings, interval) : []),
    [on, settings, interval]
  )
  const reachAt = React.useMemo(() => {
    if (chartLines.length === 0 && ruleLines.length === 0) return null
    return (now: number) => {
      const chart =
        chartLines.length > 0
          ? vwapChartReach(settings, interval, now)
          : { first: now, all: now }
      const rules =
        ruleLines.length > 0 ? vwapRuleFrom(settings, ruleLines, now) : now
      return {
        first: Math.min(chart.first, rules),
        all: Math.min(chart.all, rules),
      }
    }
  }, [chartLines, ruleLines, settings, interval])

  const load = useVwapCandles(marketKey, interval, reachAt)
  useVwapFailure(marketKey, interval, load, reachAt !== null)
  const loaded = load.status === "ready" ? load.candles : null

  const tracks = React.useMemo(
    () =>
      loaded
        ? vwapTracks(loaded, settings.maths, [
            ...new Set([...chartLines, ...ruleLines]),
          ])
        : null,
    [loaded, settings, chartLines, ruleLines]
  )

  const reading = React.useMemo(
    () =>
      loaded && tracks && chartLines.length > 0
        ? vwapReading(
            candles.map((candle) => candle.openTime),
            interval,
            loaded,
            tracks
          )
        : null,
    [loaded, tracks, chartLines, candles, interval]
  )

  const levels = React.useMemo((): ShownVwapLevel[] => {
    if (!on || !loaded || !tracks) return NO_LEVELS
    const { levels: wanted, lines, maths } = settings
    const fits = (line: VwapLineId) => vwapLineFits(settings, line, interval)
    // One he kept is his own line now, until he deletes it.
    const kept = new Set(
      drawings.flatMap(({ shape }) =>
        shape.kind === "level" ? (shape.vwap ?? []) : []
      )
    )
    const found = vwapLevels(loaded, tracks, {
      day: wanted.day && fits("day"),
      week: wanted.week && fits("week"),
      month: wanted.month && fits("month"),
      older: fits("day") ? wanted.older : 0,
    }).filter((level) => !kept.has(level.id))
    const zone =
      loaded.stock && maths.stockHours ? "America/New_York" : maths.zone
    return groupVwapLevels(found, wanted.lineUp).map((group) => ({
      id: group.levels.map((level) => level.id).join(" "),
      label: vwapGroupTag(group, zone, loaded.through),
      names: group.levels.map((level) => vwapLevelName(level, zone)),
      ids: group.levels.map((level) => level.id),
      price: group.price,
      from: group.from,
      color: lines[group.levels[0].line].color,
    }))
  }, [on, loaded, tracks, settings, interval, drawings])

  const facts = React.useMemo(
    (): VwapFacts =>
      load.status === "ready" && tracks
        ? { status: "ready", settings, candles: load.candles, tracks }
        : { status: load.status === "failed" ? "failed" : "loading" },
    [load, tracks, settings]
  )

  return { reading, levels, facts, tags: settings.tags }
}

/** The lines a live run's arrows come from, for that run's own chart. */
export function useRunVwap({
  marketKey,
  interval,
  indicators,
  bars,
}: {
  marketKey: string | null
  interval: ChartInterval
  /** The settings the run was switched on with. Null when it has none. */
  indicators: IndicatorSettings | null
  bars: readonly CandleBar[]
}): VwapReading | null {
  const state = indicators?.[VWAP]
  const settings = React.useMemo(
    () => (state?.on ? readVwapSettings(state.params) : null),
    [state]
  )
  const first = bars[0]?.openTime
  const reachAt = React.useMemo(() => {
    if (!settings || first === undefined) return null
    const lines = vwapTradeLines(settings)
    const all = vwapLoadFrom(settings, lines, first)
    return (now: number) => ({
      first: Math.max(all, vwapLoadFrom(settings, lines, now)),
      all,
    })
  }, [settings, first])
  const load = useVwapCandles(marketKey, interval, reachAt)
  useVwapFailure(marketKey, interval, load, reachAt !== null)

  return React.useMemo(() => {
    if (!settings || load.status !== "ready") return null
    return vwapReading(
      bars.map((bar) => bar.openTime),
      interval,
      load.candles,
      vwapTracks(load.candles, settings.maths, vwapTradeLines(settings))
    )
  }, [settings, load, bars, interval])
}
