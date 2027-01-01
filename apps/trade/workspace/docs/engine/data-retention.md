# Trade data retention

Trade keeps account settings, current trading state and trading records for as
long as the account exists. The automatic sweep never deletes them.

The trading tables follow these rules:

| Tables | Rule |
| --- | --- |
| `trade_market_favorites`, `trade_market_folders`, `trade_market_folder_items`, `trade_prefs`, `trade_chart_drawings`, `trade_liquidation_warnings` | Account settings. Keep while the account exists. |
| `trade_wallets`, `trade_paper_positions`, `trade_paper_orders`, `trade_paper_state`, `trade_worker_controls`, `trade_worker_heartbeats` | Current state. Keep while the account or worker exists. |
| `trade_live_journal`, `trade_live_fills`, `trade_live_triggers`, `trade_paper_journal`, `trade_smart_ladders`, `trade_backtest_groups`, `trade_backtests`, `trade_engine_outages`, `trade_flow_runs`, `trade_flow_run_orders`, `trade_wallet_nonces`, `trade_notice_links` | Trading and operating records. Keep while the account exists. |
| `trade_candles`, `trade_candle_coverage`, `trade_candle_gaps`, `trade_funding_rates`, `trade_funding_coverage`, `trade_funding_gaps` | Exchange caches. Keep ten years, then remove in capped batches. |
| `trade_trader_days` | Copy trade's record of what a trader banked each day. **Keep for good.** Hyperliquid forgets a busy wallet's old trades, so a deleted day can never be read again. |
| `trade_trader_moves` | What followed traders opened and closed. Keep 31 days, removed once an hour by the engine. |
| `trade_trader_listings`, `trade_trader_records`, `trade_trader_trades`, `trade_trader_heard` | Copy trade's copy of what Hyperliquid says about traders. Keep. A row is replaced when its wallet is read again. |
| `trade_trader_marks`, `trade_trader_folders`, `trade_trader_scans`, `trade_trader_hidden`, `trade_copy_trade_pages`, `trade_copy_trade_settings` | Copy trade's settings, notes and folders. Keep. |
| `trade_copies`, `trade_copy_fills`, `trade_copy_orders`, `trade_copy_notes` | What was copied and what it made. Keep while the account exists. |
| `trade_public_profiles`, `trade_public_handle_holds`, `trade_public_reports`, `trade_record_wallets`, `trade_record_fills`, `trade_follows`, `trade_copy_payouts`, `trade_copy_fee_approvals` | Left from public profiles, removed 31 Dec 2026. Nothing reads them. **Ask Tyler before dropping them**: see `../copy-trade/copying.md`. |
| `trade_candle_splits` | The stock splits the candle store folded into its rows. Keep; a split older than the rows is still the reason they read as they do. |

Candles, candle coverage, candle gaps, funding rates, funding coverage and
funding gaps are exchange caches. Since 2 Sep 2026 the candle store serves
every chart's older bars as well as backtests, keyed by history source
(`charts/candle-store.md`); rows an older build stored under a venue's own key
are left alone and go out with the sweep. Trade keeps ten years, matching the
longest backtest window the app accepts. Once a day, the first dashboard request asks
the database to remove up to 10,000 old rows from each cache table. A large
backlog therefore shrinks over repeated days without one page request trying to
delete everything.

Coverage and gap rows are removed with the price or funding rows, and rows go
oldest first, so a capped batch leaves one clean edge rather than survivors
scattered through a chart. A coverage piece that starts before the cutoff and
runs past it is trimmed to the cutoff rather than removed: removing it forgot
the years still stored, and the next chart open fetched them all again, every
day. Charts never ask a source for anything older than the cutoff for the same
reason. If somebody runs an older dated backtest later, Trade asks the source
for that stretch again instead of believing deleted rows are still present. A delisted market is
the exception. An exchange may no longer return its old history, so cached data
older than ten years can be lost. Trading and backtest result records remain.

The exchange-cache sweep does nothing while any backtest is waiting or running. The pause
keeps a backtest from losing rows between its coverage check and its data read.

The same daily sweep removes engine outages that ended more than 90 days ago,
up to 10,000 rows per pass. Open outages remain until recovery closes them.
Outage cleanup runs even while a backtest is active because backtests do not read outage history.

The database first addressed through the shell host name `base` could not be
counted on 28 August 2026 because that name did not resolve. Migrations `0150`
and `0151` were later applied to the Trade database configured in `.env.local`
to restore the running app. No pre-migration table counts were captured, so no
before number exists and a local test-database estimate must not replace one.
