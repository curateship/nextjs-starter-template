# Trade docs

- `polish-scroll-controls-and-states.md` — scroll surfaces, loading and error states, busy controls, disabled reasons, popovers and keyboard behavior.
- `orders/watched-orders.md` — watched order handoff and Hyperliquid reply recovery.

This folder belongs to the Trade app. Nothing in it comes from Custom Shell, so
nothing in it ever conflicts when the shell is merged in. Everything true of
every app built on the shell is in the repo's `docs/shell/` instead.

Every doc sits in a folder, one folder per part of the app, and only this
README sits at the top. One file outranks the rest, and outranks the code:
`rules/trading-rules.md`, the rules of this app in plain words. When the code
and that file disagree, the code is the thing that is wrong. The screen docs in
`screens/`, `charts/` and `orders/` carry the same weight for what is drawn on
screen: anything not written there has not been agreed yet.

## rules/ — the rules that outrank the code

- `trading-rules.md` — the rules of this app in plain words.
- `instant-first.md` — the rule that everything answers on screen instantly
  from what the app already knows, with the server catching up behind it. It
  binds all current and future work in this app.

## app/ — the app as a whole

- `architecture-overview.md` — how Trade is put together on top of the shell.
- `shell-integration.md` — what the shell gives Trade, what the last merge
  carried, the migrations it owes, and the files that stay Trade's own.
- `running-tests-fast.md` — the focused-test rule, what the two full-suite
  commands include, and why only Tyler decides when either one runs.
- `first-seen-dates.md` — the day Trade first saw each market, how it is written
  down, and why it is kept though no screen shows it yet.
- `database-link-encryption.md` — the TLS on the database connection: what the
  server presents, the exact connection-string suffix, why a bare
  `sslmode=require` refuses, and how to check every connection is encrypted.

## screens/ — what each screen shows

- `page-loading-bar.md` — the thin line at the top of the window while the
  next page loads, the 200ms wait before it shows, and what never shows it.
- `dropdown-views.md` — the dropdowns that replaced windows: how back, Escape
  and a click outside work, when typed work holds one open, cards that fold,
  and what still opens a window.
- `hiding-profit-and-loss.md` — the one switch in the header's settings cog
  that blurs every figure saying what you made or lost, what it deliberately
  leaves readable, and how it is remembered.
- `pinned-markets.md` — stable figures during pin removal, fixed member links, saved header pins, price refreshes,
  the five-market limit, narrow screens and the pending member-access decision.
- `daily-goal.md` — positive-profit button colour and the daily goal: how the target is set as a percent of the
  wallets or a fixed amount, what the header button says, what counts as money
  made today, and how often the exchanges are asked.

- `market-scanner.md` — the Scanner block on the dashboard's left page, its count of new matches, account settings, rolling price-rise rules, retained detections, manual deletion, volume and volatility calculations, and testing steps.
- Discovery, the dashboard at `/admin/markets` that listed every exchange's
  markets in one table, was removed on 30 Dec 2026 along with its doc and its
  sounds. Migration 0262 took its link out of saved menus. Migration 0263
  deletes what each account saved in it (`trade_prefs.market_explorer`), one
  release later, because the release before still named that column in every
  save. The Moving now widget stays, in `trading-overview.md`, and so do the
  dates in `app/first-seen-dates.md`.
- `market-search.md` — the header's search field: every exchange's market list
  searched at once, what a row says, how the rows are ordered, mainnet only, and
  what happens when an exchange will not answer.

- `dialog-button-wording.md` — Save changes for wallet edits, Create folder in
  both folder forms, and primary Done in folder management.
- `who-can-open-a-protocol-screen.md` — the Trade dashboard at `/trade` sits
  outside `/admin` so a member opens it, Overview included, why one address
  serves every protocol, and what stays admin-only.
- `bots-dashboard.md` — the Bots dashboard at `/bots` (9 Nov 2026): Recipes,
  Backtests and Bots in one 3 panel dashboard with an Overview, the left page
  that never changes, a line opened in the middle (a chart, or the recipe's
  step list and canvas), Result and Trades cards on the right with a coin's
  trades in a pinnable popover, admins only, and where the old links went.
- `no-success-toasts.md` — nothing pops up when something works (Tyler, 10
  Nov 2026); errors and part-done results still do, and which ones those are.
- [The active trades button](screens/active-trades-button.md) — click to open, the panel sized to its table, tabs that follow the Dashboard tabs setting, the ⋮ that hides columns, why it never shows two dashes, and the one read it shares with a phone's Positions panel.
- `trade-details-panel.md` — the Trade dashboard's right panel (10 Nov 2026):
  what the chart, Positions and Journal tabs open in it, every grid sale read
  from the server, who placed a trade, the footer buttons, right-click and
  Mass select, and the Journal's Placed by filter and Hide practice switch.
- `trade-window.md` — the big window a click on a trade opens: the list on the
  left and that trade's chart on the right, from a trader, Latest trades, a copy
  and the Journal (1 Jan 2027).
- `dashboard-blocks.md` — the one Trade dashboard at `/trade` (8 Nov 2026):
  the left page with the fixed Protocols block (Overview and each exchange,
  with open positions counts, hidden from the ⋮), the trading blocks, Overview
  of widgets in the shell's rows, the chart tab's "i" and the ⋮'s Folders and
  Pin to top, no right panel on Overview, and the one Trade link in the left menu.
- `dashboard-on-a-phone.md` — the Trade dashboard under 1280px: the bottom
  bar's Left panel, Positions, Browse and Right panel sliding up over the
  chart, the top row and the tables.
- `workspace.md` — the trading workspace: its panels, the Positions tab (every
  position, Grid and DCA badges), Close all, Long/Short badge columns, and
  where the navigation lives.
- `trading-overview.md` — Overview's six widgets on the Trade dashboard: PnL
  graph's dates and figures, Active trades, Running bots, Profit calendar and
  All trades, their fifteen-second read, the shell's rows they sit in, and the
  header's Active trades menu.
- `where-trades-settings-live.md` — Trade's settings in the left ⋮ of each dashboard,
  not on the Settings page, and one cover photo for all three.
- `engine-settings.md` — Trading engine in Trade's left ⋮, its two Overview widgets
  Engine downtime and Engine errors, and the health notices it raises.
- `market-list.md` — per-protocol market memory, remembered picker filters, the market list, compact three-column pinned picker,
  checkbox filters, labelled search input, narrow-screen Testnet warning and the Manual orders panel.
- `panels-and-loading.md` — shared Reading labels and spinners; the trade-count row with Value and PnL sums under the Grid, DCA and Manual tables, how panels behave, narrow screens, stand-in
  figures, empty states, loading, and live prices.
- `rules-everywhere.md` — the interaction rules that hold on every screen.
  The Testnet warning remains in the market header.
- `reading-the-figures.md` — the one green for money made, the one spelling for
  every number, the text scale, the small badge every table shares, and what an
  open position has cost in fees.
- `bottom-panel-tables.md` — the middle panel's tables: pinned totals including projected profit and fees for visible Positions and Open orders,
  and the one frame shared by Positions, Open orders and
  the Journal, the safety rules its empty and failed rows keep, and the separate warnings
  for missing position stops and watched stops.
- `market-folders.md` — the Folders block's visibility, full-width rows and scrolling; how Fav and named coin folders work on each exchange,
  how running flows follow them, and why backtests keep their starting list.
- `notices.md` — stable stop and target notices across split fills and recovery; one per order with total dollars and weighted
  average price, how pushed fills and recovery avoid repeats, what a flow says when it stops or goes quiet on its own, and
  where clicking one takes you.
- `sounds.md` — the separate optional sounds for fills and stops, and for price
  alerts, what collapses a burst, when a browser stays silent, and the one
  non-sound switch that shares their Settings tab.
- `price-alerts.md` — one-use chart price lines, click-to-clear fired alerts, the Alerts panel, engine
  firing, notices, sounds, deletion, and the account cap.
- `browser-tab-titles.md` — how each Trade screen names its browser tab, and
  how chart tabs include their market and exchange.

## copy-trade/ — the Copy trade dashboard

- `dashboard.md` — `/copy-trade`, for admins: Tyler's rules in his words,
  Overview, Traders and Copying, one trader's trades and account, and the ways in
  from the header search, the left menu and the Trade dashboard.
- `the-list-of-traders.md` — which Hyperliquid wallets are read and ranked, the
  Rating out of 100, the smallest trade that counts, what counts as a trade, TWAP orders, the warning signs, and what reading costs.
- `trade-rules.md` — what a new copy starts with: the sets of trade rules in the
  left ⋮, staying the same when a trader adds, part sales, and a size in dollars
  or as a percent of the wallet.
- `copying.md` — copying a Hyperliquid address: how a trade is heard, what a
  copy does about it, every skip and pause, stopping, the settings, what was
  measured, and what is left of public profiles and member copying, which were
  removed on 31 Dec 2026.

## Social, removed

- Social, the screens for following X creators (`/social`, `/social/manage`
  and `/social/<handle>`), was removed on 9 Nov 2026 along with its four docs.
  Migration 0240 deleted its saved creators and posts, and the P&L page's
  saved AI scores, in the release after the code went.

## free-tools/ — the free public tools

- `tools-page.md` — the `/tools` page, the one list of tools in
  `src/lib/free-tools/registry.ts`, what the shipped flag hides, how a new tool
  gets onto the page, and where an admin adds the Free tools menu link.
- `compound-growth-calculator.md` — `/tools/compound-growth`: the forwards and
  backwards formulas, money added each month, how losing days are spread, and
  what the page refuses.
- `price-converter.md` — `/tools/convert` and one page per coin: where the
  Hyperliquid price comes from, how old it can be, and which coin pages are in
  the sitemap.
- `fee-comparison.md` — `/tools/fee-comparison`: where each exchange's fee
  rate comes from, the 90-day warning, the monthly sum, and how to refresh the
  rates.
- `what-if-i-had-bought.md` — `/tools/what-if`: which coins are offered, how
  far back, the nightly fill, how missing days and stock splits are named, and
  why the stocks are switched off.
- `wallet-checker.md` — `/tools/wallet-checker`: where any Hyperliquid
  wallet's history comes from, how far back Hyperliquid will go, the counting
  it shares with the month grid, and the limits that keep it off the trading's
  request budget.

## charts/ — the chart itself

- `drawing.md` — levels, trendlines and TradingView-style fib retracements, by mouse and by touch.
- `chart-on-a-narrow-screen.md` — under 1280px: the chart's own remembered
  zoom that fills a phone, prices without cents from $1,000 up, and grid levels
  that show their dollars and × only when tapped.
- `smart-tools.md` — break-then-retest stages, resets and testing steps; custom-day and line-end alert expiry, retry errors and testing steps, grid stop links and alerts carried by drawn lines: Alert on for new lines,
  the remembered on/off choice, the cog, the alert
  window, every way into it without a mouse, naming a line, the bell and the
  dot on the chart, what fires it, the percentage past the line it waits for,
  whether it waits for a touch or a candle's close, the above-average volume
  the breaking candle has to carry, and the master switch that pauses the lot.
- `indicators.md` — the indicator list and how each one draws.
- `orders-on-the-chart.md` — exchange-specific checking messages, grid line dragging and stop priority; the cursor + menu and its clearance around manual, grid and DCA ladder controls, disabled duplicate smart orders, dragging orders on the chart, the one stop and one
  exit the hand-placed orders share, buying more, selling part, leverage, the
  one rule for the money beside each grid line, and which chart line wins an
  overlap.
- `upside-down-chart.md` — the corner button that flips the price scale, what
  follows it and what does not, where the choice is kept, and why the
  remembered zoom needs to know.
- `timezone.md` — the one clock the chart is on, where it is set, and why it is
  stored as a place rather than as an offset.
- `loading.md` — which candles arrive with a dashboard, when a chart asks on
  its own, and why later market choices wait briefly.
- `week-and-month-timeframes.md` — the 1w and 1M chart timeframes, how they
  are added up from day candles, and what stays on day candles.
- `candle-store.md` — the one shelf of finished candles every chart and
  backtest reads: the two sources, the 30-day rule, the seam, first use, the
  refresh job and its 30-second limit, stock hours and the volume label.
- `opening-range-indicator.md` — what the opening range is, its volume filter
  and settings, and the rules for breaks, gaps and the session in progress.
- `ema-indicator.md` — the three EMA lines and the 50 / 200 crossover rule.
- `price-action-indicator.md` — the eighteen candle patterns, what each number
  setting means, and why touching counts as a gap.
- `trend-lines-indicator.md` — the top and bottom lines code draws: when a line
  is replaced, what makes one strong, Keep and Swap, which coins send alerts,
  and which candles a stock's lines are drawn from.
- `vwap-indicator.md` — the average price with busy candles counting for more:
  where its candles come from, when each line restarts, past levels, the arrows
  and their checks, and what a live run or backtest does with it.

## orders/ — placing and protecting orders

- `leverage-control.md` — the one Leverage slider every order window uses, its range, and when it locks.
- `flip-trade.md` — reversing a position, the icon and confirmation, full-close checks, protection removal and partial-failure messages.

- `smart-orders.md` — why a smart order sends nothing until the price is
  reached, what watching costs when a market moves fast, how often the engine
  looks, how repeated failures are counted, how a DCA ladder sells back up its
  mirrored exits, how one extra gap moves those exits together, and what a
  backtest does differently.
- `smart-order-windows.md` — one word, Exit, in every order window and its Percent or Price choice; 32px secondary buttons, floating form width and long wallet labels; percentage stops below the last DCA rung, combined stop-loss dollars and chart dragging, the separate Rung 1 exit % for market buys and
  the windows a smart order is placed from: the
  floating frame, synchronized DCA entry and exit dragging, the draggable
  ladder summary, red DCA exit lines and labels, the DCA exit choices and draggable exit gap, the base stop,
  and the grid window.
  Manual market orders require confirmation before submission.
- `rules-before-an-entry.md` — the rules Tyler builds for himself, each a
  stack of conditions (EMA on any timeframe, grid and position counts, lines,
  time) that warns or blocks a real-money Long, Short, DCA or Grid, and
  bullet-point notes ticked on the chart before the entry goes out; the
  window that asks him to confirm, or only to go back; the Rules box in the
  left panel and its warning about trades already held; and the "Overrode" note
  the Journal keeps.
- `grid-orders.md` — chart stop removal, pending and refused saves, testing steps; Lighter resting stops, size reconciliation and the live testing roadmap; the wait message when replacing a grid during cancellation; drawing-alert stop losses with red chart lines and labels, linked-line protection and engine rollout requirements; how a grid recycles, whether it buys the dips or sells the
  rallies, where its range sits, how the money is split between levels, what a
  sell is worth, what following price up and down does, and pairing an old buy
  out with every sale so a grid that fell through its range is not bag held;
  how every level keeps one name for life so a sale is priced on the coins it
  really sold, why a rung is a seat rather than a name, what a level carried out
  of the top is called, and why a level's sale and its Pair Out rescue are one
  arrow and one notice.
- `grid-rung-gap.md` — typing the percent gap between rungs instead of a
  count, how the range decides how many fit, what dragging the grid or one
  edge does to the gap, and what is saved.
- `grid-above-ladder.md` — the one allowed pairing of two smart orders on a
  coin: a grid working a range above a DCA ladder, the grid's own fixed-size
  stop, and every reason the pairing is refused.
- `watched-orders.md` — how a plain order works now, why dragging cannot revive
  a confirmed order's temporary stand-in line, why
  adding to a position uses a market order with visible submission progress,
  and how watched limits allow immediate fills without exceeding the chosen
  price, including moving paused watches that have not submitted an order.
- `orders-you-cannot-afford.md` — why an order placed by hand is refused when
  the wallet does not hold the margin, which orders that applies to, and how a
  fill smaller than the ask says so.
- `position-protection.md` — the stop and target riding on an open position:
  how a position ends up carrying spares, why replacing one takes every leg
  off, how a stop you move by hand is written onto the smart order working that
  coin, how replacement prices stay on the market's legal steps, and how a fast
  entry avoids a stale missing-position answer.
- `take-profit-levels.md` — up to three Exit targets per position, including
  exits at a loss, their messages, and safe replacement, readback and fills.
- `part-close.md` — closing all or part of a position at market or with a
  limit that follows the price, the default for each, safe retries after a refused
  waiting price, progress notices, and what happens to the stop on the rest.
- `stopping-flow-ladders.md` — how Stop finds every ladder a flow owns, cancels
  real exchange orders, blocks a coin hunt already in flight, and reports a
  coin the exchange would not cancel. It also covers permanent single-coin stopping.
- `rate-limits.md` — the separate signed-in caps for orders and cancellations,
  the measured twenty-position bulk actions, and why worker orders do not use
  them.

- `key-permissions.md` explains withdrawal warnings, exchange permission readers, saved checks, refreshes, privacy, and testing.

## wallets/ — money and margin

- `wallet-reads.md` — which wallets get asked for figures, how often, and what
  a failed answer does to the details window, plus the saved position mode in wallet details.
  Cached controls stay disabled with keyboard-accessible explanations and failed-read retry.
- `flatten-wallet.md` — Empty wallet: why the waiting orders come off before
  anything is sold, what a refused cancel stops, and how it differs from Close
  all. The details footer includes Done and a separate Empty wallet action.
- `dust-sweeper.md` - Sweep leftovers on a real Solana or BNB Chain wallet:
  what counts as a leftover, the fee-over-half rule, why BNB Chain sweeps into
  USDT, the one-coin-at-a-time run, and the real-money switches.
- `position-margin.md` — changing leverage and the cash behind an open position, how a leverage change carries over to the coin's grid,
  Lighter signed changes and testing steps, ApeX Omni's per-market
  leverage and its one margin pool, exchange limits,
  withdrawal refusals and the estimated liquidation figure.
- `stuck-wallet-warning.md` — when a wallet turn is called stuck, what the
  Workers screen says, and why the engine does not cancel the turn.
- `liquidation-warning.md` — each wallet's distances, the account fallback,
  the saved wallet display, how distance is measured, and why one crossing
  sends one notice.

## protocols/ — the venues

Protocol, not exchange: Hyperliquid, Phemex, KuCoin, Aster, Lighter, ApeX
Omni and Binance are exchanges, Solana, BNB Chain and Robinhood Chain are chains, and protocol is the word that is
true of all of them. It is what the ids, the tables and the addresses have
always used.

- `bnb-chain.md` explains BNB Chain wallets, pool-based markets, search, risk
  labels, ten-second screen prices, pool and borrowed charts, request limits
  provider-refusal handling, wallet holdings, fee reserves and balance checks.
  KyberSwap quotes, approvals, receipt recovery and transaction-storage migration
  requirements are covered with the testing roadmap.
  BNB refusal wording covers provider codes, fee certainty, pending and replaced
  transactions, secret-text removal and controlled failure checks.
  Recovery includes saved approval fees and keeps wallet validation errors separate.
  Signing rechecks route expiry and real-money permission after transaction preparation.
- `binance.md` explains Binance USDⓈ-M futures: who may trade them from
  Canada, the market rules, the live price socket, signing in with an API
  key, orders capped 3% through the price, stops on Binance's separate
  stop-order service, pushed fills, request limits, and what is still
  unproven until a real key is added.
- `robinhood-chain.md` explains Robinhood Chain: the market list and how a
  real stock token is told from a copy, prices refreshed on a clock and the
  DexScreener allowance it shares with BNB Chain, charts that borrow
  Dukascopy for stock tokens, wallet holdings read from the chain, buying and
  selling through KyberSwap or Velora, the wallet, who may hold Stock
  Tokens, USDG and ETH, the node setting, mainnet only, and the `evm-chain/`
  code it shares with BNB Chain.

- `protocol-layer.md` — where the exchange lives in the code, one door per
  venue, and which venues push fills.
- `connector-helpers.md` — the shared order, cache, public socket and private
  order-line rules, including the five-second idle wait and 30-second trust
  window.
- `hyperliquid-rate-limits.md` — the cap Hyperliquid puts on requests and how
  this app stays under it.
- `hyperliquid-refusals.md` — the Hyperliquid refusal phrases seen in the
  Journal and the next step Trade gives each one.
- `aster.md` — Aster's public markets, charts, funding, networks, measured
  catalogue size, the figures its public API does not state, and how each
  coin's leverage ceiling is read with a connected wallet's keys.
- `dukascopy.md` — the stock, index, metal and currency-pair history feed:
  instrument naming, start dates, bid prices, hours, volume, request pacing,
  the firewall check that needs dukascopy-node 1.51.1 or later, and the
  measured numbers from the build.
- `lighter.md` — Lighter's markets, charts and hourly funding: why 18 listed
  markets are left out, how far its three prices ran from the other four
  venues, what a minute of reading costs against its sixty-a-minute cap, why
  the account is pushed down a socket rather than polled, how leverage is
  stated, signed leverage and margin request shapes, resting grid stops and
  their measured request costs, and why it is mainnet only.
- `apex-omni.md` — ApeX Omni's 127 perpetual and stock contracts and why the
  prediction markets are left out, the two spellings of each market, figures
  from one socket topic instead of a read per market, hourly funding, the
  no-`limit` candle rule and the 15 June 2024 start, the published request
  windows and how they are split, the clock, signing in with four values and
  the omni-key proof, the vendored zkLink signer, the account read, why stock
  contracts are listed but not traded, orders capped 3% through the price,
  stops placed before the old ones come off, leverage per market, no margin
  moves, and fills pushed over the private socket.
- `apex-omni-refusals.md` — every ApeX Omni refusal as one sentence, why
  ApeX's own message is never shown, and what is refused before sending.
- `edgex.md` — edgeX's 180 coin, stock, metal and currency contracts, the two
  APIs and why only v2 is used, names as market ids, figures from one socket
  channel, four-hourly funding, young candles and borrowed history, the
  unpublished request limit held at sixty a minute, the clock, signing in with
  the SDK Signer values, the two signatures proved against edgeX's own SDK, the
  account read, orders capped 3% through the price, stops placed before the old
  ones come off, leverage per contract, no margin moves, and fills pushed over
  the private socket.
- `edgex-refusals.md` — every edgeX refusal as one sentence, why edgeX's own
  message is never read, and what is refused before sending.
- `phemex-refusals.md` — Phemex refusal codes in plain words, with the action
  each one asks for.
- `kucoin.md` — which KuCoin stop rows count as open, the refusal codes seen
  locally, the published order families Trade translates, and counting each
  closed position's money once across split fills.
- `solana.md` — Solana as a network the app holds a wallet on: why it is spot
  only, what the node and Jupiter each do, the three `.env` settings, why
  there is no practice network, the wallet rule, what a wallet holds, buying
  and selling as swaps through Jupiter with the slippage cap and the
  refusals, how fills are read off the chain, the market list and its
  measured counts, the lookup for a coin outside the list, and the
  sixty-a-minute budget.

## backtests/

- `backtest-screens.md` — live run progress and per-coin notes, background refreshes without table dimming; the results, candle history and funding screens,
  plus multi-size backtest starts, elapsed time in the sortable Took column, skipped and failed coin reasons,
  and the run header links to those reasons.
- `backtest-speed.md`: the one-pass base and cascade scans, one-statement saved-run
  actions, bounded coin preparation, cached per-candle work and the time and
  memory saved with a run.
- `market-selection.md` — how the Markets step picks the coins from one list,
  and where each coin's prices come from.
- `minute-zoom.md` — how a backtest reads a candle, and why saved results from
  before 18 Aug 2026 are too kind, plus opening-gap fills and uncertain
  stop-versus-target order inside each minute.
- `dca-rules-vs-old-app.md` — the DCA rules here beside the ones in the old
  trading app, line by line.

## automations/

- `grid-step.md` explains how the Grid recipe step reads the 4-hour EMA, places
  and flips an ordinary grid, shares candle reads with Signals, and stops
  safely.

## recipes/

- `dashboard.md` explains run-page Pause, Resume and Run again, the recipe Status column, trading status before the canvas tabs, recipe name cards and independent duplicate buttons, plus DCA rung text retention and validation; the admin Recipes table and canvas, its Canvas and Results tabs, what Backtest and
  Switch on run, the live-run deletion rule, and how saved Trade drawings move
  out of Automations.

## engine/ — the server side

- `in-memory-retention.md` — expiry of account and portfolio reads, the shared
  5,000-entry timestamp cap, replacement safety and the heap-check road map.

- `one-writer-at-a-time.md` — the shared wallet lock for plan edits, bounded
  waits, nested actions, exchange refusals, and PostgreSQL concurrency tests.

- `dashboard-speed.md` — what one database trip costs, what the opening answer
  carries, how market lists are shared for a minute, and what the four-second
  poll still asks for.
- `one-wait-per-click.md` — the rules the action paths follow so a click pays
  one wait, not a parade of database trips: reads that go out together, the
  journal behind the answer, the two-second real-money memory, and what
  stayed slow on purpose.
- `deploying-all-three.md` — `npm run deploy`, which rebuilds engine, worker
  and web in that order; the old server at 5.78.189.158 that kept taking the
  trading lock during engine restarts in September 2026; and why the engine
  leaves a grid with no direction or with unknown fields alone.
- `worker-restart.md` — the Restart button on the Workers screen: how the
  engine sees the request, why a pass in flight finishes first, and who does
  the starting.
  Also the rule that in production only the engine trades, and why a
  saved plan a build does not understand is left alone.
- `no-stylesheets-in-the-worker.md` — why a `.css` import stopped the engine
  booting for ten hours on 26 Sep 2026, the path from the engine to an image
  cropper, and the build plugin that empties every stylesheet.
- `worker-image.md` — page-registry build checks, why local worker builds keep source maps, why those maps
  contain no server source, and which files enter the running image.
- `data-retention.md` — which trading rows are permanent records and which
  exchange caches the capped ten-year sweep may rebuild.

## Adding a doc

- `polish-readable-failures-and-forms.md` explains persistent panel failures,
  shared folder creation forms, and the trade wording changes.

One file per subject, named after the subject, in the folder for the part of
the app it describes, plus its line above in the same turn as the code. Write
it the way `.agents/skills/unslop/SKILL.md` says. A rule Tyler stated out loud
goes into `rules/trading-rules.md`, in his words.
