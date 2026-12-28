import * as React from "react"

import {
  getTrendLineChangeErrorMessage,
  getTrendLinesErrorMessage,
  keepLine,
  loadTrendLines,
  swapTrendLine,
  type TrendLineChart,
} from "@/lib/api/trade/trend-lines"
import type { MarketKey } from "@/lib/protocols/contracts"
import { showErrorToast } from "@/lib/toast/error-toast"
import type { ChartInterval } from "@/lib/trade/chart-interval"
import type { Drawing } from "@/lib/trade/drawings"
import type { IndicatorState } from "@/lib/trade/indicators/registry"
import type {
  ChartTrendLines,
  TrendLineRef,
} from "@/lib/trade/trend-line-chart"

/** Flicking through coins asks only about the one that is stopped on. */
const SETTLE_MS = 250

/**
 * One chart's trend lines, which the server draws and keeps.
 *
 * Asked for when the chart opens, when a candle closes and when the settings
 * have been saved. The old lines stay up while it asks, and after a request
 * that failed.
 */
export function useTrendLines({
  marketKey,
  interval,
  saved,
  closes,
  onKept,
}: {
  marketKey: MarketKey | null
  interval: ChartInterval
  /** The indicator as the server has it, not as it is being changed. */
  saved: IndicatorState | undefined
  /** Goes up when a candle closes. */
  closes: number
  onKept: (marketKey: string, drawing: Drawing) => void
}) {
  const key = `${marketKey}@${interval}`
  const [answer, setAnswer] = React.useState<{
    key: string
    lines: ChartTrendLines | null
  } | null>(null)
  const [again, setAgain] = React.useState(0)
  // One toast for a run of failures, not one for every candle.
  const failing = React.useRef(false)

  React.useEffect(() => {
    if (!marketKey || !saved?.on) return
    let stale = false
    const timer = setTimeout(() => {
      loadTrendLines({ marketKey, interval })
        .then((lines) => {
          if (stale) return
          failing.current = false
          setAnswer({ key: `${marketKey}@${interval}`, lines })
        })
        .catch((error: unknown) => {
          if (stale || failing.current) return
          failing.current = true
          showErrorToast(getTrendLinesErrorMessage(error))
        })
    }, SETTLE_MS)
    return () => {
      stale = true
      clearTimeout(timer)
    }
  }, [marketKey, interval, saved, closes, again])

  // Both ask again afterwards. An answer already on its way was read before
  // the change and is dropped, and it may have held a new candle.
  const change = React.useCallback(
    async (
      ask: (
        chart: TrendLineChart
      ) => Promise<{ lines: ChartTrendLines | null; drawing?: Drawing }>
    ) => {
      if (!marketKey) return
      try {
        const { lines, drawing } = await ask({ marketKey, interval })
        setAnswer((current) => (current?.key === key ? { key, lines } : current))
        if (drawing) onKept(marketKey, drawing)
      } catch (error) {
        showErrorToast(getTrendLineChangeErrorMessage(error))
      }
      setAgain((count) => count + 1)
    },
    [marketKey, interval, key, onKept]
  )

  const keep = React.useCallback(
    (line: TrendLineRef) => change((chart) => keepLine(chart, line)),
    [change]
  )
  const swap = React.useCallback(
    (line: TrendLineRef) =>
      change(async (chart) => ({ lines: await swapTrendLine(chart, line) })),
    [change]
  )

  return { lines: answer?.key === key ? answer.lines : null, keep, swap }
}
