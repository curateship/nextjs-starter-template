import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { parseMarketKey, type MarketKey } from "@/lib/protocols/contracts"
import { CHART_INTERVALS, type ChartInterval } from "@/lib/trade/chart-interval"
import { invalidateDashboardBootstrap } from "@/lib/trade/dashboard-bootstrap-cache"
import { DRAWINGS_FULL, MAX_DRAWINGS_PER_MARKET } from "@/lib/trade/drawings"
import { TREND_LINE_GONE, type TrendLineRef } from "@/lib/trade/trend-line-chart"
import { TREND_LINE_PAIRS } from "@/lib/trade/trend-line-walk"
import { TREND_LINE_SIDES } from "@/lib/trade/trend-lines"
import { userGet, userPost } from "@/server/guards"
import { saveTrendLineFolders } from "@/server/trade/prefs"
import {
  keepTrendLine,
  loadTrendLineAlertCoins,
  openTrendLines,
  swapSavedTrendLine,
} from "@/server/trade/trend-lines"

import { createErrorMessage } from "../error-message"

/**
 * The lines the Trend lines indicator draws, and what a click on one does.
 *
 * Code draws them on the server and keeps them there. The chart asks for them
 * when it opens and when a candle closes.
 */

const chartSchema = z.object({
  marketKey: z
    .string()
    .max(120)
    .refine((key): key is MarketKey => parseMarketKey(key) !== null, {
      message: "Not a market key.",
    }),
  interval: z.enum(CHART_INTERVALS),
})

const lineSchema = chartSchema.extend({
  line: z.object({
    pair: z.enum(TREND_LINE_PAIRS),
    side: z.enum(TREND_LINE_SIDES),
    key: z.string().max(80),
  }),
})

// A POST, because asking also works in the candles that closed since.
const openTrendLinesFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(chartSchema)
  .handler(async ({ data, context }) => ({
    lines: await openTrendLines({ userId: context.user.id, ...data }),
  }))

const swapTrendLineFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(lineSchema)
  .handler(async ({ data: { line, ...chart }, context }) => ({
    lines: await swapSavedTrendLine({ userId: context.user.id, ...chart }, line),
  }))

const keepTrendLineFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(lineSchema)
  .handler(({ data: { line, ...chart }, context }) =>
    keepTrendLine({ userId: context.user.id, ...chart }, line)
  )

const loadTrendLineAlertCoinsFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .inputValidator(chartSchema)
  .handler(({ data, context }) =>
    loadTrendLineAlertCoins({ userId: context.user.id, ...data })
  )

const saveTrendLineFoldersFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ folders: z.array(z.string().max(36)).max(1_000) }))
  .handler(async ({ data, context }): Promise<{ saved: true }> => {
    await saveTrendLineFolders(context.user.id, data.folders)
    return { saved: true }
  })

export type TrendLineChart = { marketKey: MarketKey; interval: ChartInterval }

export async function loadTrendLines(chart: TrendLineChart) {
  return (await openTrendLinesFn({ data: chart })).lines
}

export async function swapTrendLine(chart: TrendLineChart, line: TrendLineRef) {
  return (await swapTrendLineFn({ data: { ...chart, line } })).lines
}

export async function keepLine(chart: TrendLineChart, line: TrendLineRef) {
  const kept = await keepTrendLineFn({ data: { ...chart, line } })
  invalidateDashboardBootstrap()
  return kept
}

export function loadTrendLineCoins(chart: TrendLineChart) {
  return loadTrendLineAlertCoinsFn({ data: chart })
}

export function saveTrendLineAlertFolders(folders: string[]) {
  return saveTrendLineFoldersFn({ data: { folders } })
}

export const getTrendLinesErrorMessage = createErrorMessage(
  {},
  "The trend lines did not load. The chart tries again when the next candle closes."
)

export const getTrendLineChangeErrorMessage = createErrorMessage(
  {
    [TREND_LINE_GONE]:
      "That line is gone. The chart is showing the newest ones now.",
    [DRAWINGS_FULL]: `This market already has ${MAX_DRAWINGS_PER_MARKET} drawings. Delete one to make room.`,
  },
  "The trend line was not saved. Try again."
)

export const getTrendLineFoldersLoadErrorMessage = createErrorMessage(
  {},
  "Your folders did not load."
)

export const getTrendLineFoldersErrorMessage = createErrorMessage(
  {},
  "The folders for trend line alerts were not saved. Try again."
)
