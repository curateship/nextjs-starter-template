import { pageVisibility } from "@/lib/pages/page-visibility"
import { pageForPath } from "@/lib/pages/page-registry"
import type { AppServerOptions } from "@/server/app-options"
import { readWorkspacePageOverrides } from "@/server/content/pages"
import { listConverterPagePaths } from "@/server/free-tools/price-converter"
import { fillWhatIfHistory } from "@/server/free-tools/what-if"
import { backtestTick } from "@/server/trade/backtest/worker"
import { TRADER_VIEWS_KIND } from "@/lib/copy-trade/scans"
import { keepTradersFresh } from "@/server/trade/copy-trade/reader"
import { traderViewsScreen } from "@/server/trade/copy-trade/view-screen"
import { refreshCandleStore } from "@/server/trade/candle-refresh"
import { watchTrendLines } from "@/server/trade/trend-line-watch"
import { monitorHearing } from "@/server/trade/copy-trade/hearing-health"
import { monitorTradingEngine } from "@/server/trade/engine-health"
import {
  ensureLadderLoop,
  LADDER_WORKER_NAME,
} from "@/server/trade/ladder-worker"

/**
 * What this app changes about the shell, on the server side.
 *
 * The companion to `options.ts`. That file is seen by the browser, so it holds
 * the drawing and the wording; this one never is, so it holds the work — the
 * parts that reach the database or call something outside.
 *
 * Open `src/server/app-options.ts` for the full list of what can go in here and
 * what each one does. Anything not offered there is a compile error, on
 * purpose: the shell always knows every way an app can deviate from it.
 *
 * This file belongs to the app, not the shell. **In custom-shell itself it
 * stays empty forever.** The moment the shell puts a value here, every app ever
 * copied from it conflicts on this file on every future merge — which is the
 * exact problem the file exists to avoid.
 *
 * New server functions still go in `src/lib/api/`, never here: the guard test
 * only walks that folder, so an endpoint declared here would be an unguarded
 * door nobody is told about.
 */
export const appServerOptions: AppServerOptions = {
  savedViews: {
    // Copy trade's Traders table. A trader scan is one of its views.
    screens: { [TRADER_VIEWS_KIND]: traderViewsScreen },
  },
  sitemap: {
    /**
     * The price converter's page for each busy coin. It follows the switch of
     * the Price converter page, the same way it is served, so switching that
     * page off takes its rows out of the sitemap too.
     */
    extraEntries: async (workspaceId) => {
      const overrides = await readWorkspacePageOverrides(workspaceId)
      const page = pageForPath("/tools/convert")
      const open = page && pageVisibility(overrides, page) === "everyone"
      return open ? await listConverterPagePaths() : []
    },
  },
  background: {
    workers: [
      {
        name: "trade-backtests",
        /**
         * One pass claims one run and does a bounded piece of it — a few coins'
         * candles, or the whole walk once they are all in. Riding the shell's
         * one ticker rather than a timer of its own means there is one place to
         * look when something is ticking.
         */
        tick: () => backtestTick(),
      },
      {
        name: "trade-candle-refresh",
        /**
         * Tops up the candle store's newest bars for the markets somebody
         * has opened, a bounded twenty requests a pass, so a chart or a
         * backtest reads yesterday from the store rather than the source.
         */
        tick: async () => {
          await refreshCandleStore()
        },
      },
      {
        name: "trade-trend-lines",
        /**
         * Works newly closed candles into the Trend lines indicator's saved
         * lines for the coins that send alerts. Kept out of the trading
         * engine's own loop, where it could hold up an order.
         */
        tick: () => watchTrendLines(),
      },
      {
        name: "what-if-daily-history",
        /**
         * Once a UTC day, fills daily closes for any market "What if I had
         * bought" could offer that has none yet. One market at a time, never
         * waited on, so a slow download cannot hold up this loop.
         */
        tick: () => fillWhatIfHistory(),
      },
      {
        name: "copy-trade-traders",
        /**
         * Reads the file behind Hyperliquid's leaderboard once an hour and
         * the wallets on Copy trade's list every night. It runs beside this
         * loop rather than in it, and takes at most a quarter of what
         * Hyperliquid lets this server ask.
         */
        tick: () => keepTradersFresh(),
      },
      {
        name: "trading-engine-health",
        /**
         * The engine cannot report its own death. The shell's separate worker
         * watches its database heartbeat and uses the existing notification
         * tray for one outage message and one all clear.
         */
        tick: () => monitorTradingEngine(),
      },
      {
        name: "copy-trade-hearing",
        /** Says it once when Copy trade's line to Hyperliquid is down for five minutes, and once when it is back. */
        tick: () => monitorHearing(),
      },
      {
        name: LADDER_WORKER_NAME,
        /**
         * Starts the trading engine's own loop, and nothing else.
         *
         * Trading does NOT ride this ticker. It runs on its own timer at four
         * seconds, because fifteen is a price paid in a fall — a rung's level
         * can come and go inside one of them. All this does is start that
         * timer once; every tick after the first returns immediately.
         */
        tick: async () => ensureLadderLoop(),
      },
    ],
  },
}
