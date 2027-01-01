import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import {
  CANDLE_INTERVALS,
  parseMarketKey,
  type CandleBar,
  type CandleInterval,
} from "@/lib/protocols/contracts"
import { userGet } from "@/server/guards"
import {
  loadOlderCandles,
  loadProtocolCandles,
  type OlderCandles,
} from "@/server/trade/candles"
import { loadJournalTradeCandles } from "@/server/trade/trade-candles"

import { createErrorMessage } from "../error-message"

/**
 * Price history for the chart, in two reads: the venue's own recent slice,
 * then the store's older rows behind it. The market arrives as a full market
 * key, so this file resolves which protocol to ask through the registry and
 * never needs to know an exchange by name.
 */

// Refused, never guessed at: a key that does not parse is an error, not an
// invitation to fall back to some market that does exist.
const marketKeySchema = z
  .string()
  .max(120)
  .refine((key) => parseMarketKey(key) !== null, {
    message: "Not a market key.",
  })

const candlesInputSchema = z.object({
  marketKey: marketKeySchema,
  interval: z.enum(CANDLE_INTERVALS),
})

/** The venue's own last 30 days, drawn the moment they arrive. */
const loadCandlesFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .inputValidator(candlesInputSchema)
  .handler(async ({ data }): Promise<{ candles: CandleBar[] }> => {
    return {
      candles: await loadProtocolCandles(data.marketKey, data.interval),
    }
  })

export function loadCandles(marketKey: string, interval: CandleInterval) {
  return loadCandlesFn({ data: { marketKey, interval } })
}

/**
 * Everything older, from the store. Filled from the market's history source
 * the first time a market and timeframe are opened, read straight back after
 * that, and stitched behind the venue's bars in the browser.
 */
const loadOlderCandlesFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .inputValidator(candlesInputSchema)
  .handler(async ({ data }): Promise<OlderCandles> => {
    return loadOlderCandles(data.marketKey, data.interval)
  })

export function loadOlderCandlesFor(marketKey: string, interval: CandleInterval) {
  return loadOlderCandlesFn({ data: { marketKey, interval } })
}

/** The candles around one trade of the Journal's, for its chart in the big window. */
const loadTradeCandlesFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .inputValidator(
    z.object({ marketKey: marketKeySchema, openedAt: z.number().int().min(0), closedAt: z.number().int().min(0) })
  )
  .handler(({ data }) => loadJournalTradeCandles(data.marketKey, data))

export function loadCandlesAroundTrade(marketKey: string, span: { openedAt: number; closedAt: number }) {
  return loadTradeCandlesFn({ data: { marketKey, openedAt: span.openedAt, closedAt: span.closedAt } })
}

export type { OlderCandles }

/**
 * `EXCHANGE_BUSY` means the venue would not answer right now, and NOT
 * necessarily that a limit was reached: Aster throws the same code when a
 * request simply times out. The old wording said the allowance was spent,
 * which was a guess dressed as a fact, and it cost a day of looking at the
 * wrong exchange. It names the venue and stops short of naming a cause.
 */
function busyMessage(said: string): string | null {
  if (!said.includes("EXCHANGE_BUSY")) return null
  const named = /EXCHANGE_BUSY:(.+)$/.exec(said)?.[1]?.trim()
  if (!named) {
    return "That exchange would not answer just now. The chart will draw itself as soon as it does."
  }
  // "Lighter — spent 34 of 34 this minute (22 read, 12 socket)"
  const [venue, detail] = named.split(" — ")
  return detail
    ? `${venue} would not answer just now: ${detail}. The chart will draw itself as soon as there is room.`
    : `${venue} would not answer just now. The chart will draw itself as soon as it does.`
}

const candlesMessage = createErrorMessage(
  {
    ASTER_IP_BANNED:
      "Aster has blocked this internet address. Trade has stopped asking Aster. Check Aster before restarting the app.",
    // The exchange rations requests, and the chart's own pull is what gets
    // refused when browsing spends the minute's allowance. Named, because
    // "could not load" sent people hunting for a broken chart.
    //
    // It says "the exchange" rather than naming one: this chart draws three
    // of them now, and being told Hyperliquid is busy while looking at a
    // KuCoin coin sends somebody hunting for the wrong problem.
    "429":
      "The exchange is asking us to slow down. Give it a few seconds and try again.",
    "rate limit":
      "The exchange is asking us to slow down. Give it a few seconds and try again.",
  },
  "The chart could not load. Nothing is wrong on your side. Try again in a moment."
)

export function getCandlesErrorMessage(error: unknown): string {
  const said =
    typeof error === "string"
      ? error
      : error instanceof Error
        ? error.message
        : ""
  return busyMessage(said) ?? candlesMessage(error)
}
