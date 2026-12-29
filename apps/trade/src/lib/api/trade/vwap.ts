import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { parseMarketKey, type MarketKey } from "@/lib/protocols/contracts"
import { CHART_INTERVALS, type ChartInterval } from "@/lib/trade/chart-interval"
import { userGet } from "@/server/guards"
import { loadVwapCandles } from "@/server/trade/vwap-candles"

/** The candles the VWAP indicator and a VWAP rule are built from. */
const loadVwapCandlesFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .inputValidator(
    z.object({
      marketKey: z
        .string()
        .max(120)
        .refine((key): key is MarketKey => parseMarketKey(key) !== null, {
          message: "Not a market key.",
        }),
      interval: z.enum(CHART_INTERVALS),
      from: z.number().int().nonnegative(),
      fineFrom: z.number().int().nonnegative(),
    })
  )
  .handler(({ data }) => loadVwapCandles(data))

export function readVwapCandles(data: {
  marketKey: string
  interval: ChartInterval
  /** Where the 15m candles start, and the 1m or 5m ones after them. */
  from: number
  fineFrom: number
}) {
  return loadVwapCandlesFn({ data: { ...data, marketKey: data.marketKey as MarketKey } })
}
