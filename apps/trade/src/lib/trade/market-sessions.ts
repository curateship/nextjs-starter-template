import type { TradingZoneId } from "@/lib/trade/chart-timezone"

/**
 * When each market opens and shuts, in its own city's time.
 *
 * Opening range reads the hours on the chart's clock. VWAP reads them in the
 * city's own zone, because an automation has no chart to take a clock from.
 */
type MarketSession = { zone: TradingZoneId; start: string; end: string }

export const MARKET_SESSIONS = {
  newYork: { zone: "America/New_York", start: "09:30", end: "16:00" },
  london: { zone: "Europe/London", start: "08:00", end: "16:30" },
  tokyo: { zone: "Asia/Tokyo", start: "09:00", end: "15:00" },
  sydney: { zone: "Australia/Sydney", start: "10:00", end: "16:00" },
} as const satisfies Record<string, MarketSession>
