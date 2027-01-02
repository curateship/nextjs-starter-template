import {
  bigint,
  boolean,
  check,
  doublePrecision,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core"
import { sql } from "drizzle-orm"

import type {
  CandleInterval,
  NetworkId,
  ProtocolId,
  TakeProfitTarget,
} from "@/lib/protocols/contracts"
import type { AccountPoint } from "@/lib/copy-trade/account-history"
import type { DayTotal } from "@/lib/copy-trade/day-totals"
import type { ReadProgress } from "@/lib/copy-trade/download-status"
import type { TraderFiguresByPeriod } from "@/lib/copy-trade/trader"
import type { TradeOrder, TradesCarry } from "@/lib/copy-trade/round-trips"
import type { CardFolds } from "@/lib/trade/card-folds"
import type { AutomationGraph } from "@/lib/automations/graph"
import type { RecipeCompiledConfig } from "@/lib/recipes/compile"
import type { AsterMarginMode } from "@/lib/trade/aster-margin-mode"
import type { ChartInterval } from "@/lib/trade/chart-interval"
import type { ChartOptions } from "@/lib/trade/chart-options"
import type { TradingRules } from "@/lib/trade/trading-rules"
import type { TrendLineState } from "@/lib/trade/trend-line-walk"
import type { Goal } from "@/lib/trade/goal"
import type { ChartView } from "@/lib/trade/chart-view"
import type { DcaParams, LadderStatus } from "@/lib/trade/dca"
import type { WidgetLayout } from "@/lib/admin-dashboard/overview-widgets"
import type { DrawingAlert, DrawingShape } from "@/lib/trade/drawings"
import type { EngineErrorKind } from "@/lib/trade/engine-errors"
import type { TradeFlowRunSpec, TradeFlowRunStatus } from "@/lib/trade/flow-run"
import type { FlowHold, FlowWaitReason } from "@/lib/trade/flow-waiting"
import type { GridParams } from "@/lib/trade/grid"
import type { MarketPanelRows } from "@/lib/trade/market-folders"
import type { OrderStyle } from "@/lib/trade/order-style"
import type { TradePanelLayouts } from "@/lib/trade/panel-layout"
import type { PriceAlertDirection } from "@/lib/trade/price-alerts"
import type { QuickOrderPrefs } from "@/lib/trade/quick-order"
import type { SmartOrderKind, SmartPlan } from "@/lib/trade/smart-plan"
import type { IndicatorSettings } from "@/lib/trade/indicators/registry"
import type { LiveJournalAction } from "@/lib/trade/live"
import type { LiveTriggerRecord } from "@/lib/trade/live-trades"
import type { PaperFillReason, TradeSide } from "@/lib/trade/paper"
import type {
  BacktestCoinSummary,
  BacktestFill,
  BacktestResult,
  BacktestSpecSnapshot,
  BacktestStatus,
  BacktestSummary,
  BacktestTrade,
} from "@/lib/trade/backtest/result"
import type { WalletKind, WalletStatus } from "@/lib/trade/wallets"
import {
  customShellNotifications,
  customShellSavedViews,
  customShellUsers,
  customShellWorkspaces,
} from "@/server/schema"

/**
 * This app's own tables. The shell's `schema.ts` is a shell file and can
 * never be edited here, so anything Trade itself stores is declared in this
 * file and created by a migration the app added — `drizzle/0100_...` up.
 *
 * App migrations are numbered from 0100 on purpose: the shell keeps adding
 * its own under 00xx, the runner applies the folder in filename order, and
 * the gap means a future shell merge can never collide with or run after an
 * app migration it should have preceded.
 */

/**
 * Which markets each person has starred, as market keys —
 * `"hyperliquid:mainnet:BTC"` — never bare symbols, so favourites stay tied
 * to the right exchange when a second one exists.
 *
 * Server-side rather than in the browser's storage: favourites follow the
 * account, not the machine it happened to be starred on.
 */
export const tradeMarketFavorites = pgTable("trade_market_favorites", {
  userId: varchar("user_id", { length: 36 })
    .primaryKey()
    .references(() => customShellUsers.id, { onDelete: "cascade" }),
  marketKeys: jsonb("market_keys").$type<string[]>().notNull().default([]),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
})

/** One account-owned list of markets on one exchange and network. */
export const tradeMarketFolders = pgTable(
  "trade_market_folders",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    protocol: varchar("protocol", { length: 20 }).$type<ProtocolId>().notNull(),
    network: varchar("network", { length: 10 }).$type<NetworkId>().notNull(),
    name: varchar("name", { length: 80 }).notNull(),
    isFav: boolean("is_fav").notNull().default(false),
    position: integer("position").notNull().default(0),
    // Switched off with the eye in the cog window. The folder keeps its coins
    // and still runs in a flow; it just stops taking a row in the panel.
    hidden: boolean("hidden").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("ux_trade_market_folders_scope_name").on(
      table.userId,
      table.protocol,
      table.network,
      sql`lower(${table.name})`
    ),
    uniqueIndex("ux_trade_market_folders_scope_fav")
      .on(table.userId, table.protocol, table.network)
      .where(sql`${table.isFav} = true`),
    index("ix_trade_market_folders_scope_position").on(
      table.userId,
      table.protocol,
      table.network,
      table.position
    ),
  ]
)

/** One market in one folder. Folder deletion removes its items. */
export const tradeMarketFolderItems = pgTable(
  "trade_market_folder_items",
  {
    folderId: varchar("folder_id", { length: 36 })
      .notNull()
      .references(() => tradeMarketFolders.id, { onDelete: "cascade" }),
    marketKey: varchar("market_key", { length: 180 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.folderId, table.marketKey] }),
    index("ix_trade_market_folder_items_market").on(table.marketKey),
  ]
)

/**
 * Each person's small trading preferences — one row per person, one column
 * per remembered thing, starting with the market they were last looking at.
 * Server-side so the memory follows the account, not the machine.
 */
export const tradePrefs = pgTable("trade_prefs", {
  marketScanner: jsonb("market_scanner").$type<import("@/lib/trade/market-scanner").ScannerSettings>(),
  userId: varchar("user_id", { length: 36 })
    .primaryKey()
    .references(() => customShellUsers.id, { onDelete: "cascade" }),
  /**
   * The market last looked at on each exchange, keyed by protocol id —
   * `{"hyperliquid":"hyperliquid:mainnet:BTC"}`.
   *
   * One per exchange, not one for the app. Every exchange has its own
   * dashboard, and a single memory meant only the most recently used one
   * reopened on a chart while the others opened blank and read as broken.
   */
  lastMarketKeys: jsonb("last_market_keys")
    .$type<Record<string, string>>()
    .notNull()
    .default({}),
  // How far the chart is zoomed and scrolled, in candles counted from the
  // newest one — the one form of it that means the same thing on every
  // market. `chartViewSchema` is the only way in or out.
  chartView: jsonb("chart_view").$type<ChartView>(),
  // The chart's price shape and which supporting parts are visible. Kept
  // apart from zoom and position because switching one does not move the chart.
  chartOptions: jsonb("chart_options").$type<ChartOptions>(),
  // The rules a person sets for themselves before a real-money entry. Read
  // through `readTradingRules`, so an unreadable value is every rule off.
  tradingRules: jsonb("trading_rules").$type<TradingRules>(),
  // How much this account is trying to make in a day. Read through `readGoal`,
  // so an unreadable value is the goal switched off.
  goal: jsonb("goal").$type<Goal>(),
  /**
   * The wallet the account panel had active on each exchange, keyed by
   * protocol id — `{"phemex":"9f201f21-…"}`.
   *
   * Ids and nothing more: remembered choices, resolved against the wallets
   * that exist at read time, so a deleted wallet leaves a memory that simply
   * matches nothing.
   *
   * One per exchange for the same reason the market above is. A dashboard
   * only lists its own exchange's wallets, so a single memory holding another
   * exchange's wallet matched nothing here — and every dashboard asked which
   * wallet to trade with on every single load, each choice wiping the last.
   */
  lastWalletIds: jsonb("last_wallet_ids")
    .$type<Record<string, string>>()
    .notNull()
    .default({}),
  /**
   * The Trade dashboard's Overview widgets, in the shell's rows, one layout
   * per person. Kept here and never in the shell's Admin layout, so moving
   * one cannot move the Admin Overview. Read through
   * `readTradingWidgetLayout`; null is the starting layout. The older
   * `dashboard_widgets` column (top, left and right lists) is no longer read.
   */
  overviewWidgets: jsonb("overview_widgets").$type<WidgetLayout>(),
  /**
   * The Bots dashboard's Overview widgets, one layout per person, apart from
   * the Trade Overview's. Read through `readBotsWidgetLayout`; null is the
   * starting layout.
   */
  botsWidgets: jsonb("bots_widgets").$type<WidgetLayout>(),
  /**
   * The Bots dashboard's Dashboards block, from its ⋮: the sections it leaves
   * out, and their order. Read through `readBotsSections`.
   */
  hiddenBotsSections: jsonb("hidden_bots_sections")
    .$type<string[]>()
    .notNull()
    .default([]),
  botsSectionOrder: jsonb("bots_section_order")
    .$type<string[]>()
    .notNull()
    .default([]),
  /**
   * The Protocols block's row picked last ("overview" or an exchange's id),
   * so a bare `/trade` opens on it, and the exchange picked last, whose
   * blocks the left page keeps showing while Overview is open.
   */
  dashboardView: varchar("dashboard_view", { length: 20 }),
  dashboardProtocol: varchar("dashboard_protocol", { length: 20 }),
  /** The exchanges hidden from the Protocols block, from the left page's ⋮. */
  hiddenProtocols: jsonb("hidden_protocols")
    .$type<string[]>()
    .notNull()
    .default([]),
  /**
   * The order of the exchanges in the Protocols block, dragged in its ⋮.
   * Empty keeps the block's own order. Read through `readProtocolOrder`.
   */
  protocolOrder: jsonb("protocol_order")
    .$type<string[]>()
    .notNull()
    .default([]),
  /**
   * "Hide empty blocks" in the left page's ⋮: the three trade blocks leave
   * the page while they have nothing to show.
   */
  hideEmptyBlocks: boolean("hide_empty_blocks").notNull().default(false),
  /**
   * The columns each trade block hides, from its ⋮ (`block-columns.ts`),
   * such as `{ "grid-trades": ["avatar", "type"] }`.
   */
  hiddenBlockColumns: jsonb("hidden_block_columns")
    .$type<import("@/lib/trade/block-columns").HiddenBlockColumns>()
    .notNull()
    .default({}),
  pinnedMarkets: jsonb("pinned_markets").$type<string[]>().notNull().default([]),
  // The DCA window's last-used settings. `dcaParamsSchema` is the only way in
  // or out, so a value written by an older build falls back to the defaults.
  smartDca: jsonb("smart_dca").$type<DcaParams>(),
  // The grid window's last-used settings. A sibling of `smart_dca` and
  // deliberately not folded into it: the two windows ask for different things,
  // and each column is validated by its own schema on the way in and out.
  smartGrid: jsonb("smart_grid").$type<GridParams>(),
  // Which indicators are switched on, what each is set to, and how each one's
  // part of the menu was left folded — against the account rather than the
  // market, the same choice as the zoom above and for the same reason: however
  // you set the chart up is how every chart opens. `readIndicatorSettings` is
  // the only way in or out, so an indicator this build no longer has is
  // dropped rather than half-drawn.
  indicators: jsonb("indicators").$type<IndicatorSettings>(),
  // Which settings cards on the trading windows were left folded away. Layout
  // and nothing else — deliberately not inside `smart_dca` above, which is the
  // shape the placement endpoint validates, and has no business carrying an
  // answer about what somebody could be bothered to look at.
  cardFolds: jsonb("card_folds").$type<CardFolds>(),
  // The right-click order window's last-used settings: how much, in what, at
  // what leverage, and where it gets out. `quickOrderPrefsSchema` is the only
  // way in or out. Deliberately not carrying "only reduce what I hold", which
  // is about the position in front of you and must not follow you around.
  quickOrder: jsonb("quick_order").$type<QuickOrderPrefs>(),
  /**
   * The account's panel choices: the folder row open on each exchange, the
   * header's profit, and where the chart's drawing rail sits. The column's
   * database default still carries `legacyImported` and `current` from when
   * it also kept the backtest's and bot's chart-over-trades split (gone 10 Nov
   * 2026); `readTradePanelLayouts` ignores both, and the default is written
   * here as the database has it so the two do not disagree.
   */
  panelLayouts: jsonb("panel_layouts")
    .$type<TradePanelLayouts>()
    .notNull()
    .default({
      legacyImported: false,
      current: {},
      openMarketRows: {},
      headerProfitVisible: true,
      chartToolbarPosition: null,
      // Read through `readTradePanelLayouts`, which fills in what this
      // default lacks (hiddenTradeColumns) and drops what it no longer uses.
    } as unknown as TradePanelLayouts),
  /**
   * What a plain order does while it waits: rest on the exchange, or be
   * watched here and sent when the price is reached. See `order-style.ts`;
   * resting is what every order did before the choice existed.
   */
  orderStyle: varchar("order_style", { length: 8 })
    .$type<OrderStyle>()
    .notNull()
    .default("rest"),
  // The smallest daily dollar volume shown on any exchange dashboard. One
  // account-wide number so changing exchange cannot quietly change the list.
  minimumMarketVolumeUsd: doublePrecision("minimum_market_volume_usd")
    .notNull()
    .default(0),
  /**
   * Where Watched and All markets sit in the markets panel and whether each
   * shows, keyed by exchange and network — `{"hyperliquid:mainnet":{…}}`.
   *
   * Here rather than in `trade_market_folders` because neither row is a
   * folder: they have no coins, no name to change and nothing to delete.
   * Every real folder's place and eye live on its own row instead.
   */
  marketPanelRows: jsonb("market_panel_rows")
    .$type<Record<string, MarketPanelRows>>()
    .notNull()
    .default({}),
  liquidationWarnUsd: doublePrecision("liquidation_warn_usd"),
  liquidationWarnPct: doublePrecision("liquidation_warn_pct"),
  /** One account-wide choice for the fill and stop sounds. Off until chosen. */
  tradeSoundsEnabled: boolean("trade_sounds_enabled").notNull().default(false),
  /** Price alerts have their own account-wide sound choice. */
  tradeAlertSoundsEnabled: boolean("trade_alert_sounds_enabled")
    .notNull()
    .default(false),
  /**
   * The master switch for alerts on drawn lines, off by default. While true
   * no line on the account rings, and every line keeps its armed state, so a
   * week away does not mean re-arming twenty lines. A line the price crosses
   * meanwhile is turned to face the price again rather than skipped, which is
   * what keeps that cross silent once the switch goes back on.
   */
  lineAlertsPaused: boolean("line_alerts_paused").notNull().default(false),
  /** Folders whose coins also send trend line alerts, by id. */
  trendLineFolders: jsonb("trend_line_folders").$type<string[]>(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
})

/**
 * The wallets a person trades from — practice ones with pretend cash, and
 * live Hyperliquid accounts added by address.
 *
 * There is deliberately no balance column. A paper wallet's worth is derived
 * from what it started with plus what its orders did (the engine that folds
 * that returns in a later task); a live wallet's worth is whatever the
 * exchange says when asked. A stored balance would be a second copy of one of
 * those, and second copies drift.
 *
 * `agent_key_encrypted` is the one secret this app keeps: the trading key of
 * a live wallet, stored only as `encryptSecret` ciphertext (`iv.tag.data`),
 * decrypted only at the moment an order needs signing — which no code in this
 * task does yet. It never leaves the server; list reads say `hasKey: true`.
 *
 * The key is the person and the wallet together, same as the drawings table:
 * every write is scoped by it, so a request carrying somebody else's wallet
 * id can only ever touch a row of its own.
 */
export const tradeWallets = pgTable(
  "trade_wallets",
  {
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    id: varchar("id", { length: 36 }).notNull(),
    label: varchar("label", { length: 40 }).notNull(),
    kind: varchar("kind", { length: 8 }).$type<WalletKind>().notNull(),
    status: varchar("status", { length: 8 })
      .$type<WalletStatus>()
      .notNull()
      .default("active"),
    protocol: varchar("protocol", { length: 20 }).$type<ProtocolId>().notNull(),
    network: varchar("network", { length: 10 }).$type<NetworkId>().notNull(),
    // Paper: the pretend cash it began with. Live: the account value saved as
    // its fixed sizing baseline for orders that do not compound.
    startingBalance: doublePrecision("starting_balance").notNull(),
    // Live wallets only: the public identifier. An Ethereum address is 0x
    // plus 40 hex (42 characters); a Solana address is base58 and up to 44.
    // 64 is the cap the wallet API enforces on the way in.
    address: varchar("address", { length: 64 }),
    agentKeyEncrypted: text("agent_key_encrypted"),
    keyPermission: varchar("key_permission", { length: 16 }).$type<
      "trade-only" | "can-withdraw" | "unknown"
    >(),
    keyPermissionCheckedAt: timestamp("key_permission_checked_at", {
      withTimezone: true,
    }),
    liquidationWarnUsd: doublePrecision("liquidation_warn_usd"),
    liquidationWarnPct: doublePrecision("liquidation_warn_pct"),
    // When the exchange says the trading key's approval runs out, recorded at
    // save time so the wallet card can warn BEFORE orders start being refused.
    // Null: paper wallets, and approvals the exchange gave no expiry for.
    agentValidUntil: timestamp("agent_valid_until", { withTimezone: true }),
    // Saved when an exchange exposes one account-wide position setting.
    // Null on paper wallets and venues without that setting.
    positionMode: varchar("position_mode", { length: 12 }).$type<
      "one-way" | "two-sided"
    >(),
    // The Aster account setting every fresh Aster position follows. Other
    // protocols ignore this column.
    asterMarginMode: varchar("aster_margin_mode", { length: 8 })
      .$type<AsterMarginMode>()
      .notNull()
      .default("isolated"),
    /** Bumped atomically whenever this wallet's visible Journal changes. */
    historyVersion: bigint("history_version", { mode: "number" })
      .notNull()
      .default(0),
    /** Practice profit less fees, maintained with each Journal insert. */
    paperRealized: doublePrecision("paper_realized").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.id] }),
    check(
      "ck_trade_wallets_aster_margin_mode",
      sql`${table.asterMarginMode} in ('isolated', 'cross')`
    ),
  ]
)

/** One row remembers whether an open position is already inside its warning line. */
export const tradeLiquidationWarnings = pgTable(
  "trade_liquidation_warnings",
  {
    userId: varchar("user_id", { length: 36 }).notNull(),
    walletId: varchar("wallet_id", { length: 36 }).notNull(),
    marketKey: varchar("market_key", { length: 180 }).notNull(),
    warnedAt: timestamp("warned_at", { withTimezone: true }).notNull(),
    clearedAt: timestamp("cleared_at", { withTimezone: true }),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.walletId, table.marketKey] }),
    foreignKey({
      columns: [table.userId, table.walletId],
      foreignColumns: [tradeWallets.userId, tradeWallets.id],
    }).onDelete("cascade"),
    index("ix_trade_liquidation_warnings_user_warned").on(
      table.userId,
      table.warnedAt
    ),
  ]
)

/**
 * Each market's highest leverage as one connected wallet's own keys read it,
 * on an exchange whose public market list leaves it unknown (Aster). One row
 * per wallet, replaced at most once a day. See `trade/leverage-ceilings.ts`.
 */
export const tradeLeverageCeilings = pgTable(
  "trade_leverage_ceilings",
  {
    userId: varchar("user_id", { length: 36 }).notNull(),
    walletId: varchar("wallet_id", { length: 36 }).notNull(),
    /** Market id to whole leverage, only for markets the exchange stated. */
    ceilings: jsonb("ceilings").$type<Record<string, number>>().notNull(),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.walletId] }),
    foreignKey({
      columns: [table.userId, table.walletId],
      foreignColumns: [tradeWallets.userId, tradeWallets.id],
    }).onDelete("cascade"),
  ]
)

/**
 * The order-number counter for real orders, one row per signing address and
 * network. The exchange requires every signed action's number to be higher
 * than the last; this row is bumped in ONE atomic statement
 * (`greatest(last + 1, now)`), so two tabs — or a future background worker —
 * can never hand the exchange the same number twice. Keyed by the signing
 * address rather than the wallet because that is what the exchange keys on:
 * the same key added as two wallets still shares one counter.
 */
export const tradeWalletNonces = pgTable(
  "trade_wallet_nonces",
  {
    address: varchar("address", { length: 42 }).notNull(),
    network: varchar("network", { length: 10 }).$type<NetworkId>().notNull(),
    lastNonce: bigint("last_nonce", { mode: "number" }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.address, table.network] })]
)

/**
 * Everything ever asked of the exchange with real money, and what it said
 * back — orders, cancels, closes, protection changes, and refusals alike.
 * Facts only, in plain figures, and NEVER a secret: every note written here
 * has already been through the scrubber. Nothing is ever removed.
 *
 * **The refusals are read; the rest is the record.** The Journal tab is built
 * from fills, not from here, and most of what this table holds is never drawn.
 * The exception is the last refusal on each market, which `loadLiveRefusals`
 * reads and Manual orders and Open orders show under the level that did not
 * fire — the background engine trades with nobody watching and no press to
 * throw an error back to, so without that a refused level and a patient one
 * look identical. For a long time nothing here was read at all, on the
 * reasoning that a person could go digging; digging needs a database client,
 * so in practice the answer was invisible.
 */
export const tradeLiveJournal = pgTable(
  "trade_live_journal",
  {
    ...paperOwner(),
    id: varchar("id", { length: 36 }).notNull(),
    marketKey: varchar("market_key", { length: 120 }).notNull(),
    // Trading actions and key-permission reads share this account record.
    action: varchar("action", { length: 16 })
      .$type<LiveJournalAction>()
      .notNull(),
    // Null on the refusals that never got as far as having a side.
    side: varchar("side", { length: 4 }).$type<TradeSide>(),
    px: doublePrecision("px").notNull().default(0),
    sz: doublePrecision("sz").notNull().default(0),
    // The plain-word sentence — what the exchange answered, or why it refused.
    note: text("note"),
    // The smart order the engine was acting for, so its refusals are shown
    // under it and under nothing else on the same coin. Null for a press.
    smartOrderId: varchar("smart_order_id", { length: 36 }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.id] }),
    index("trade_live_journal_wallet_idx").on(
      table.userId,
      table.walletId,
      table.createdAt
    ),
    foreignKey({
      columns: [table.userId, table.walletId],
      foreignColumns: [tradeWallets.userId, tradeWallets.id],
    }).onDelete("cascade"),
  ]
)

/**
 * Every real fill the exchange has told us about, kept.
 *
 * This is not a second copy of `trade_live_journal`. That table records what
 * this app **asked for**; this one records what the **exchange did**, in the
 * exchange's own figures — including trades placed from somewhere else
 * entirely, and stops that fired at three in the morning with nobody watching.
 * The Journal tab is built from these rows and from nothing else.
 *
 * `closed_pnl` and `fee` are the venue's own accounting, copied rather than
 * computed. Working the money out from prices would disagree with the account
 * the moment funding or a partial close is involved, and the row whose number
 * disagrees with the exchange is the wrong one.
 *
 * Keyed by the person, the wallet and the exchange's own fill id, so a sweep
 * that overlaps the one before it writes nothing twice.
 */
export const tradeLiveFills = pgTable(
  "trade_live_fills",
  {
    ...paperOwner(),
    /** The exchange's trade id — unique per wallet, and never ours to make up. */
    fillId: varchar("fill_id", { length: 128 }).notNull(),
    /** The order it came from, which is how a stop is told from a close. */
    orderId: varchar("order_id", { length: 128 }).notNull(),
    marketKey: varchar("market_key", { length: 120 }).notNull(),
    side: varchar("side", { length: 4 }).$type<TradeSide>().notNull(),
    px: doublePrecision("px").notNull(),
    sz: doublePrecision("sz").notNull(),
    /** When it happened, in milliseconds — the exchange's clock, not ours. */
    at: bigint("at", { mode: "number" }).notNull(),
    closedPnl: doublePrecision("closed_pnl").notNull().default(0),
    fee: doublePrecision("fee").notNull().default(0),
    /** The venue's own words: "Close Long", "Open Short", and the rest. */
    dir: varchar("dir", { length: 24 }).notNull().default(""),
    liquidation: boolean("liquidation").notNull().default(false),
    /**
     * Binned from the Journal. Kept rather than deleted because a deleted row
     * would come straight back: the sweep asks the exchange for everything
     * since the newest fill it holds.
     */
    hidden: boolean("hidden").notNull().default(false),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.walletId, table.fillId] }),
    index("trade_live_fills_market_idx").on(
      table.userId,
      table.walletId,
      table.marketKey,
      table.at
    ),
    // The Journal and the wallet card both read a wallet's newest fills by
    // time, with no market in the question. Without this the index above
    // cannot serve that read and every poll sorted the whole history.
    index("trade_live_fills_time_idx").on(
      table.userId,
      table.walletId,
      table.at
    ),
    foreignKey({
      columns: [table.userId, table.walletId],
      foreignColumns: [tradeWallets.userId, tradeWallets.id],
    }).onDelete("cascade"),
  ]
)

/**
 * The grid rung behind a market order, kept after the mutable grid plan moves.
 *
 * The exchange returns its order id with the fill but knows nothing about
 * rungs. Recording the rung when the engine sends the order is the only exact
 * way to name an old arrow after the grid range has shifted.
 */
export const tradeGridOrderRungs = pgTable(
  "trade_grid_order_rungs",
  {
    ...paperOwner(),
    orderId: varchar("order_id", { length: 128 }).notNull(),
    ladderId: varchar("ladder_id", { length: 36 }).notNull(),
    marketKey: varchar("market_key", { length: 120 }).notNull(),
    direction: varchar("direction", { length: 5 })
      .$type<"long" | "short">()
      .notNull(),
    /** Counted from one, exactly as the grid card and arrow show it. */
    rung: integer("rung").notNull(),
    /**
     * The grid level this order opened or closed, by its own permanent name.
     *
     * **The rung above cannot do this job.** A range that follows price down
     * renames every level, so the rung a buy was stamped with is handed to a
     * different level within hours. Matching a sale to its own coins by rung
     * priced MARSCOIN's sales against coins they never touched on 3 October
     * 2026, with the sign flipped on both halves of a Pair Out. Null on every
     * order placed before levels had names.
     */
    levelId: varchar("level_id", { length: 36 }),
    /**
     * The one thing that happened, shared by a level's sale and the Pair Out
     * rescue sold alongside it. Two orders, one arrow and one notice.
     */
    eventId: varchar("event_id", { length: 36 }),
    /**
     * What the level this order opened or closed is called: "Rung 6 - level 4".
     * The rung alone is a seat that changes every time the range moves, so it
     * is no use as a name. Null on orders placed before levels had names.
     */
    levelName: varchar("level_name", { length: 40 }),
    /**
     * This order is the Pair Out rescue, not the level's own sale.
     *
     * Said rather than worked out. Within one event the two orders look alike
     * — same coin, same price, a second apart — and which of them paid for the
     * other is the whole sentence the bell says.
     */
    pairOut: boolean("pair_out").notNull().default(false),
    seenAt: timestamp("seen_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.walletId, table.orderId] }),
    index("trade_grid_order_rungs_ladder_idx").on(
      table.userId,
      table.ladderId
    ),
    check(
      "trade_grid_order_rungs_direction_check",
      sql`${table.direction} IN ('long', 'short')`
    ),
    check("trade_grid_order_rungs_rung_check", sql`${table.rung} >= 1`),
    foreignKey({
      columns: [table.userId, table.walletId],
      foreignColumns: [tradeWallets.userId, tradeWallets.id],
    }).onDelete("cascade"),
  ]
)

/**
 * The price each real order was first placed at, by its exchange order id,
 * for slippage (Tyler, 10 Nov 2026: "aimed vs filled"; migration 0247). A
 * fill reports its order id, and this is what it is compared with. A chase's
 * every re-place, and an order moved to a new id, carry the first price, not
 * their own. Written after the exchange has answered and never in the way of
 * the order (`recordOrderAim` in `order-aims.ts`).
 */
export const tradeOrderAims = pgTable(
  "trade_order_aims",
  {
    userId: varchar("user_id", { length: 36 }).notNull(),
    walletId: varchar("wallet_id", { length: 36 }).notNull(),
    orderId: varchar("order_id", { length: 128 }).notNull(),
    marketKey: varchar("market_key", { length: 120 }).notNull(),
    side: varchar("side", { length: 4 }).$type<TradeSide>().notNull(),
    aimedPx: doublePrecision("aimed_px").notNull(),
    placedAt: timestamp("placed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.walletId, table.orderId] }),
    check("trade_order_aims_side_check", sql`${table.side} IN ('buy', 'sell')`),
    check("trade_order_aims_px_check", sql`${table.aimedPx} > 0`),
    foreignKey({
      columns: [table.userId, table.walletId],
      foreignColumns: [tradeWallets.userId, tradeWallets.id],
    }).onDelete("cascade"),
  ]
)

/**
 * The stop and take-profit orders that have been seen sitting on a position,
 * written down once each so that later — when the position is long gone — a
 * fill can be matched to the order that caused it.
 *
 * This is the only honest way to say "stopped out". The exchange reports a
 * stop firing as an ordinary sell; what makes it a stop is which order it came
 * from, and that order has been cancelled and forgotten by the time anybody
 * opens the Journal. So it is recorded while it is still visible, on the poll
 * the app already makes.
 *
 * Written with "do nothing if it is already there", so the poll writes each
 * trigger exactly once no matter how often it runs. Brackets set from the
 * exchange's own site are picked up the same way as this app's.
 */
export const tradeLiveTriggers = pgTable(
  "trade_live_triggers",
  {
    ...paperOwner(),
    /** The exchange's order id for the waiting stop or target. */
    orderId: varchar("order_id", { length: 128 }).notNull(),
    marketKey: varchar("market_key", { length: 120 }).notNull(),
    /**
     * stop | target | none — the last of those meaning "asked, and it was an
     * ordinary order". Stored so the exchange is never asked twice.
     */
    kind: varchar("kind", { length: 8 }).$type<LiveTriggerRecord>().notNull(),
    /**
     * The price it was set to fire at, for the line drawn on the chart. Zero
     * where it is no longer knowable: the exchange clears a trigger price once
     * it has fired, so an order recovered after the fact can say it WAS a stop
     * without inventing where.
     */
    px: doublePrecision("px").notNull(),
    seenAt: timestamp("seen_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.walletId, table.orderId] }),
    foreignKey({
      columns: [table.userId, table.walletId],
      foreignColumns: [tradeWallets.userId, tradeWallets.id],
    }).onDelete("cascade"),
  ]
)

/**
 * The lines people draw on the chart, one row each, tied to the market they
 * were drawn on — `"hyperliquid:mainnet:BTC"` — so a base marked on BTC never
 * turns up on ETH.
 *
 * The shape itself is one jsonb column rather than a column per kind: a level
 * and a trendline hold different things, and a third kind later should be a
 * new shape to validate, not a migration. `drawingShapeSchema` is the only way
 * in or out, so a row that cannot be read is dropped rather than drawn wrong.
 *
 * The key is the person and the drawing together. That is not decoration: a
 * save is an upsert keyed on it, so a request carrying somebody else's
 * drawing id can only ever write a row of its own.
 */
export const tradeChartDrawings = pgTable(
  "trade_chart_drawings",
  {
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    id: varchar("id", { length: 36 }).notNull(),
    marketKey: varchar("market_key", { length: 120 }).notNull(),
    shape: jsonb("shape").$type<DrawingShape>().notNull(),
    /** The alert the line carries, or null. See `DrawingAlert`. */
    alert: jsonb("alert").$type<DrawingAlert>(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.id] }),
    index("trade_chart_drawings_market_idx").on(table.userId, table.marketKey),
    index("trade_chart_drawings_alert_idx")
      .on(table.marketKey)
      .where(sql`${table.alert} IS NOT NULL`),
  ]
)

/**
 * The lines the Trend lines indicator drew, one row for each person, market
 * and timeframe. Code draws them, so they are kept apart from the drawings
 * above. See `trade/trend-lines.ts`.
 */
export const tradeTrendLines = pgTable(
  "trade_trend_lines",
  {
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    marketKey: varchar("market_key", { length: 180 }).notNull(),
    interval: varchar("interval", { length: 4 })
      .$type<ChartInterval>()
      .notNull(),
    /** What the lines were worked out with. A new basis starts them again. */
    basis: text("basis"),
    /** Null on a timeframe that was only opened, with no lines on it. */
    state: jsonb("state").$type<TrendLineState>(),
    openedAt: timestamp("opened_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.marketKey, table.interval] }),
    index("trade_trend_lines_opened_idx").on(table.userId, table.openedAt),
  ]
)

/** One account-owned price line, kept after firing as the once-only record. */
export const tradePriceAlerts = pgTable(
  "trade_price_alerts",
  {
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    id: varchar("id", { length: 36 }).notNull(),
    protocol: varchar("protocol", { length: 20 }).$type<ProtocolId>().notNull(),
    network: varchar("network", { length: 10 }).$type<NetworkId>().notNull(),
    marketKey: varchar("market_key", { length: 180 }).notNull(),
    price: doublePrecision("price").notNull(),
    direction: varchar("direction", { length: 5 })
      .$type<PriceAlertDirection>()
      .notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    firedAt: timestamp("fired_at", { withTimezone: true }),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.id] }),
    check(
      "trade_price_alerts_direction_check",
      sql`${table.direction} in ('above', 'below')`
    ),
    check("trade_price_alerts_price_check", sql`${table.price} > 0`),
    index("trade_price_alerts_armed_user_idx")
      .on(table.userId, table.createdAt)
      .where(sql`${table.firedAt} is null`),
    index("trade_price_alerts_armed_market_idx")
      .on(table.marketKey)
      .where(sql`${table.firedAt} is null`),
  ]
)

/**
 * The practice trading engine's four tables.
 *
 * They share one shape: keyed by the person, hung off `trade_wallets` by the
 * pair (user_id, wallet_id) so a deleted wallet takes its whole history with
 * it, and holding only facts. Cash, margin, liquidation prices and open profit
 * are all arithmetic on these rows plus today's price — worked out on read by
 * `@/lib/trade/paper`, never stored, because a stored copy of a derived figure
 * is a second answer that drifts from the first.
 */

/** Everything each engine table needs to name its owner and its wallet. */
function paperOwner() {
  return {
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    walletId: varchar("wallet_id", { length: 36 }).notNull(),
  }
}

/**
 * What a paper wallet is holding, one row per market. `szi` is signed —
 * positive is long, negative is short — because every sum built from it wants
 * the direction anyway.
 */
export const tradePaperPositions = pgTable(
  "trade_paper_positions",
  {
    ...paperOwner(),
    id: varchar("id", { length: 36 }).notNull(),
    marketKey: varchar("market_key", { length: 120 }).notNull(),
    szi: doublePrecision("szi").notNull(),
    entryPx: doublePrecision("entry_px").notNull(),
    // Fixed when the position opened; anything added to it inherits this.
    leverage: doublePrecision("leverage").notNull(),
    // The market's own limit, copied at that moment — the liquidation estimate
    // is built from it and the exchange's answer can change underneath.
    maxLeverage: doublePrecision("max_leverage").notNull(),
    targets: jsonb("targets").$type<TakeProfitTarget[]>().notNull().default([]),
    tpPx: doublePrecision("tp_px"),
    // How many coins the target sells when it fires; empty sells them all.
    tpSz: doublePrecision("tp_sz"),
    slPx: doublePrecision("sl_px"),
    feesPaid: doublePrecision("fees_paid").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.id] }),
    uniqueIndex("trade_paper_positions_market_idx").on(
      table.userId,
      table.walletId,
      table.marketKey
    ),
    foreignKey({
      columns: [table.userId, table.walletId],
      foreignColumns: [tradeWallets.userId, tradeWallets.id],
    }).onDelete("cascade"),
  ]
)

/**
 * Orders still waiting to fill, and only those: filling or cancelling one
 * deletes the row. The journal is where history lives, and a second history
 * would drift from it.
 */
export const tradePaperOrders = pgTable(
  "trade_paper_orders",
  {
    ...paperOwner(),
    id: varchar("id", { length: 36 }).notNull(),
    marketKey: varchar("market_key", { length: 120 }).notNull(),
    side: varchar("side", { length: 4 }).$type<TradeSide>().notNull(),
    px: doublePrecision("px").notNull(),
    sz: doublePrecision("sz").notNull(),
    leverage: doublePrecision("leverage").notNull(),
    maxLeverage: doublePrecision("max_leverage").notNull(),
    reduceOnly: boolean("reduce_only").notNull().default(false),
    /**
     * Sized by risking a share of the wallet, which is the one kind of order
     * that resizes when its stop is dragged.
     */
    riskSized: boolean("risk_sized").notNull().default(false),
    // The brackets to hand the position this order opens, once it fills.
    tpPx: doublePrecision("tp_px"),
    slPx: doublePrecision("sl_px"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.id] }),
    index("trade_paper_orders_wallet_idx").on(table.userId, table.walletId),
    foreignKey({
      columns: [table.userId, table.walletId],
      foreignColumns: [tradeWallets.userId, tradeWallets.id],
    }).onDelete("cascade"),
  ]
)

/**
 * Every fill that ever happened, and why it happened. Both the trade history
 * the Journal tab shows and the ledger the wallet's cash is added up from,
 * which is why nothing is ever removed from it.
 *
 * The bin on a row sets `hidden` instead. The wallet's cash is the sum of
 * these rows, so a real delete would move the balance — bin a losing fill and
 * the wallet invents the money back — and nobody tidying a list means that.
 */
export const tradePaperJournal = pgTable(
  "trade_paper_journal",
  {
    ...paperOwner(),
    id: varchar("id", { length: 36 }).notNull(),
    marketKey: varchar("market_key", { length: 120 }).notNull(),
    side: varchar("side", { length: 4 }).$type<TradeSide>().notNull(),
    px: doublePrecision("px").notNull(),
    sz: doublePrecision("sz").notNull(),
    fee: doublePrecision("fee").notNull(),
    closedPnl: doublePrecision("closed_pnl").notNull().default(0),
    /**
     * The order this fill came from, when one placed it.
     *
     * Null for a stop, a liquidation or a position closed by hand — nothing
     * placed those. It is what ties a practice trade back to the flow that
     * made it, through `tradeFlowRunOrders`, exactly as a real fill's exchange
     * order id does.
     */
    orderId: varchar("order_id", { length: 128 }),
    /**
     * The price this fill was aimed at, for slippage (10 Nov 2026, migration
     * 0247): the order's first price, or the stop's level for a stop. Null on
     * practice fills from before then.
     */
    aimedPx: doublePrecision("aimed_px"),
    /** Binned from the list. The row still counts towards the wallet's cash. */
    hidden: boolean("hidden").notNull().default(false),
    reason: varchar("reason", { length: 16 })
      .$type<PaperFillReason>()
      .notNull(),
    fillTime: timestamp("fill_time", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.id] }),
    index("trade_paper_journal_wallet_idx").on(
      table.userId,
      table.walletId,
      table.fillTime
    ),
    foreignKey({
      columns: [table.userId, table.walletId],
      foreignColumns: [tradeWallets.userId, tradeWallets.id],
    }).onDelete("cascade"),
  ]
)

/**
 * The smart orders the engine keeps working on — one row per placed order,
 * whether it is a DCA ladder or a grid. The percentages from the window die at
 * placement; what lives here is concrete prices and sizes in one jsonb plan,
 * read only through `readSmartPlan(kind, …)` so a row an older build wrote is
 * ignored, never half-obeyed. Finished orders flip to `done` and stay for the
 * record.
 *
 * Both kinds share this table because there is exactly ONE position per coin
 * per wallet and both of them write its stop — so two on the same coin would
 * fight over it, and sharing the table is what makes the "one live smart order
 * per coin per wallet" check block that on its own.
 */
export const tradeSmartLadders = pgTable(
  "trade_smart_ladders",
  {
    ...paperOwner(),
    id: varchar("id", { length: 36 }).notNull(),
    marketKey: varchar("market_key", { length: 120 }).notNull(),
    /** Which kind of smart order this row is. Rows written before grids say "dca". */
    kind: varchar("kind", { length: 8 })
      .$type<SmartOrderKind>()
      .notNull()
      .default("dca"),
    status: varchar("status", { length: 8 }).$type<LadderStatus>().notNull(),
    plan: jsonb("plan").$type<SmartPlan>().notNull(),
    /**
     * The switched-on flow that placed this, when a flow did.
     *
     * Null for anything placed by hand, which is most of them. It is the stamp
     * a run's dashboard reads: without it a flow's figures would silently
     * include a trade somebody put on the same wallet themselves, and there
     * would be no telling afterwards which was which.
     *
     * Deliberately not a foreign key. These rows outlive the run — a ladder
     * flips to `done` and stays for the record — and the record must not be
     * quietly rewritten by anything that happens to the run row.
     */
    flowRunId: varchar("flow_run_id", { length: 36 }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.id] }),
    index("trade_smart_ladders_wallet_idx").on(
      table.userId,
      table.walletId,
      table.status
    ),
    index("trade_smart_ladders_flow_idx").on(table.userId, table.flowRunId),
    // The worker asks for active rows every second. Keep the condition here as
    // well as in 0119, or a generated migration would offer to drop it.
    index("trade_smart_ladders_active_idx")
      .on(table.status)
      .where(sql`${table.status} = 'active'`),
    foreignKey({
      columns: [table.userId, table.walletId],
      foreignColumns: [tradeWallets.userId, tradeWallets.id],
    }).onDelete("cascade"),
  ]
)

/**
 * How far the engine has replayed each wallet. Nothing runs in the background:
 * reading an account replays the candles since this moment first, so a wallet
 * left alone for a day catches up the moment somebody looks at it.
 */
export const tradePaperState = pgTable(
  "trade_paper_state",
  {
    ...paperOwner(),
    settledTo: timestamp("settled_to", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.walletId] }),
    foreignKey({
      columns: [table.userId, table.walletId],
      foreignColumns: [tradeWallets.userId, tradeWallets.id],
    }).onDelete("cascade"),
  ]
)

/**
 * Stored price history — the same bars the exchange serves, kept so a backtest
 * can walk months of them without asking twenty times for the same week.
 *
 * Shared, with no owner. A candle is a public fact about a market: two people
 * testing the same coin over the same days are asking the same question, and a
 * copy each would be the same rows twice and twice the fetching.
 *
 * The market key carries the network — `"hyperliquid:testnet:BTC"` is not
 * `"hyperliquid:mainnet:BTC"` and their prices have nothing to do with each
 * other, so the key keeps them apart without a column saying so.
 *
 * Open time is the bar's own identity, so writing the same bar again changes
 * nothing. That is what makes asking twice cost nothing the second time.
 */
export const tradeCandles = pgTable(
  "trade_candles",
  {
    marketKey: varchar("market_key", { length: 120 }).notNull(),
    interval: varchar("interval", { length: 8 })
      .$type<CandleInterval>()
      .notNull(),
    openTime: bigint("open_time", { mode: "number" }).notNull(),
    open: doublePrecision("open").notNull(),
    high: doublePrecision("high").notNull(),
    low: doublePrecision("low").notNull(),
    close: doublePrecision("close").notNull(),
    volume: doublePrecision("volume").notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.marketKey, table.interval, table.openTime],
    }),
    index("trade_candles_open_time_idx").on(table.openTime),
  ]
)

/**
 * How much history is already stored for one market and timeframe — the span
 * that has been **asked for**, not the span that came back.
 *
 * Those are different on purpose. Asking again for a stretch the exchange has
 * no bars for would fetch nothing, slowly, forever; recording the ask means the
 * second run reads straight from the table. What was missing is not forgotten,
 * it is written down in `trade_candle_gaps` instead.
 */
export const tradeCandleCoverage = pgTable(
  "trade_candle_coverage",
  {
    marketKey: varchar("market_key", { length: 120 }).notNull(),
    interval: varchar("interval", { length: 8 })
      .$type<CandleInterval>()
      .notNull(),
    /** Epoch ms of the oldest bar this store has looked for. */
    fromTime: bigint("from_time", { mode: "number" }).notNull(),
    /** Epoch ms just past the newest bar this store has looked for. */
    toTime: bigint("to_time", { mode: "number" }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({
      columns: [table.marketKey, table.interval, table.fromTime],
    }),
    index("trade_candle_coverage_from_time_idx").on(table.fromTime),
  ]
)

/**
 * A stretch of time the exchange had no bars for, written down rather than
 * papered over.
 *
 * A coin listed three weeks ago has no price from ninety days ago, and the
 * honest answer to "how did this ladder do over ninety days" is that it could
 * not be asked. A backtest reads these to skip a coin with a plain reason, and
 * to warn on the results page when a hole sits in the middle of a window.
 *
 * Keyed by where it starts, so re-running the same ask records the same gap
 * rather than a second copy of it.
 */
export const tradeCandleGaps = pgTable(
  "trade_candle_gaps",
  {
    marketKey: varchar("market_key", { length: 120 }).notNull(),
    interval: varchar("interval", { length: 8 })
      .$type<CandleInterval>()
      .notNull(),
    /** Epoch ms of the first bar that should have been there and was not. */
    fromTime: bigint("from_time", { mode: "number" }).notNull(),
    /** Epoch ms just past the last missing bar. */
    toTime: bigint("to_time", { mode: "number" }).notNull(),
    /** Plain words for the results page: "the exchange has nothing before…". */
    reason: text("reason").notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.marketKey, table.interval, table.fromTime],
    }),
    index("trade_candle_gaps_from_time_idx").on(table.fromTime),
  ]
)

/**
 * A stock split the candle store found in a source's raw prices, and folded
 * back so the whole history reads in today's units.
 *
 * Dukascopy publishes what traded, so Tesla is $2,211 on 28 Aug 2020 and
 * $443 the next session. `at` is the first bar in the new units and `ratio`
 * is old units per new unit: 5 for a five-for-one split, 0.1 for a one-for-
 * ten reverse. Every stored bar before `at` has been divided by the ratio,
 * and any raw bar fetched later for that stretch is divided on its way in.
 */
export const tradeCandleSplits = pgTable(
  "trade_candle_splits",
  {
    marketKey: varchar("market_key", { length: 120 }).notNull(),
    at: bigint("at", { mode: "number" }).notNull(),
    ratio: doublePrecision("ratio").notNull(),
    detectedAt: timestamp("detected_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.marketKey, table.at] })]
)

/** Historical funding settlements, shared like the candle store. */
export const tradeFundingRates = pgTable(
  "trade_funding_rates",
  {
    marketKey: varchar("market_key", { length: 120 }).notNull(),
    time: bigint("time", { mode: "number" }).notNull(),
    rate: doublePrecision("rate").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.marketKey, table.time] }),
    index("trade_funding_rates_time_idx").on(table.time),
  ]
)

/** The funding stretch already requested from the exchange. */
export const tradeFundingCoverage = pgTable(
  "trade_funding_coverage",
  {
    marketKey: varchar("market_key", { length: 120 }).primaryKey(),
    fromTime: bigint("from_time", { mode: "number" }).notNull(),
    toTime: bigint("to_time", { mode: "number" }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("trade_funding_coverage_from_time_idx").on(table.fromTime)]
)

/** Missing settlements that a saved result must disclose. */
export const tradeFundingGaps = pgTable(
  "trade_funding_gaps",
  {
    marketKey: varchar("market_key", { length: 120 }).notNull(),
    fromTime: bigint("from_time", { mode: "number" }).notNull(),
    toTime: bigint("to_time", { mode: "number" }).notNull(),
    reason: text("reason").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.marketKey, table.fromTime] }),
    index("trade_funding_gaps_from_time_idx").on(table.fromTime),
  ]
)

/**
 * One backtest — the group. A run tests many coins at once against one shared
 * pot, so the things that belong to the whole run live here and the per-coin
 * rows below point at it.
 *
 * Name, pinned and archived are the whole run's, not one coin's: nobody pins a
 * coin. The frozen spec is here too, for the same reason — the flow that ran is
 * one flow however many coins it touched.
 */
/**
 * One saved trading recipe. Recipes belong to a workspace; the user id only
 * records who last created the row and clears if that account is removed.
 *
 * A recipe has no live switch or schedule. Pressing Backtest or Switch on is
 * an explicit action handled by the trade run path.
 */
export const tradeRecipes = pgTable(
  "trade_recipes",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    userId: varchar("user_id", { length: 36 }).references(
      () => customShellUsers.id,
      { onDelete: "set null" }
    ),
    name: varchar("name", { length: 80 }).notNull(),
    graph: jsonb("graph").$type<AutomationGraph>().notNull(),
    compiledConfig: jsonb("compiled_config").$type<RecipeCompiledConfig>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("ux_trade_recipes_workspace_name").on(
      table.workspaceId,
      table.name
    ),
    index("ix_trade_recipes_workspace_updated").on(
      table.workspaceId,
      table.updatedAt
    ),
  ]
)

export const tradeBacktestGroups = pgTable(
  "trade_backtest_groups",
  {
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    id: varchar("id", { length: 36 }).notNull(),
    /** The recipe this came from. The stored column keeps its old name. */
    automationId: varchar("automation_id", { length: 36 }).notNull(),
    automationName: text("automation_name").notNull(),
    /**
     * The UUID made for one press of the recipe's Backtest button.
     *
     * A retried request finds this row and starts nothing, rather than leaving
     * two identical backtests behind.
     */
    automationRunId: varchar("automation_run_id", { length: 36 }),
    /** Null until somebody names it, which is also what protects it. */
    name: text("name"),
    pinned: boolean("pinned").notNull().default(false),
    archived: boolean("archived").notNull().default(false),
    /**
     * The flow and its settings **exactly as they ran**, frozen. Editing the
     * strategy tomorrow must not rewrite what yesterday's result says it
     * tested; a run that could change its own past is worse than no record.
     */
    spec: jsonb("spec").$type<BacktestSpecSnapshot>().notNull(),
    /** The few numbers a list row prints, written once when the run finishes. */
    summary: jsonb("summary").$type<BacktestSummary | null>(),
    /** The heavy half — the pot over time and the per-coin table. */
    result: jsonb("result").$type<BacktestResult | null>(),
    /** Somebody pressed Stop. Checked between chunks; safe to press twice. */
    stopRequested: boolean("stop_requested").notNull().default(false),
    /**
     * Held by whichever pass is working on it, so two overlapping ticks never
     * both run the same group. Cleared when it finishes; a claim older than the
     * orphan window is taken back after a restart.
     */
    claimedAt: timestamp("claimed_at", { withTimezone: true }),
    /** How many times this has been picked up. Three failures and it gives up. */
    attempts: doublePrecision("attempts").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.id] }),
    index("trade_backtest_groups_flow_idx").on(
      table.userId,
      table.automationId
    ),
    // One backtest per button press, which makes a retried request safe.
    uniqueIndex("trade_backtest_groups_run_unique").on(table.automationRunId),
  ]
)

/**
 * One coin inside a backtest.
 *
 * A row per coin rather than one blob, so the run page can show a coin that was
 * skipped as a **skipped row** with its reason rather than as an absence — a
 * coin that quietly vanished from a result is the difference between "twenty
 * coins made this" and "the twelve that had history made this".
 *
 * The small summary is its own column so a list page never loads the trades.
 */
export const tradeBacktests = pgTable(
  "trade_backtests",
  {
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    id: varchar("id", { length: 36 }).notNull(),
    groupId: varchar("group_id", { length: 36 }).notNull(),
    marketKey: varchar("market_key", { length: 120 }).notNull(),
    symbol: varchar("symbol", { length: 60 }).notNull(),
    status: varchar("status", { length: 10 })
      .$type<BacktestStatus>()
      .notNull()
      .default("waiting"),
    /** How far through, 0 to 1. */
    progress: doublePrecision("progress").notNull().default(0),
    /** What it is doing, in plain words: "loading candles". */
    progressNote: text("progress_note").notNull().default("Waiting to start"),
    /** Why this coin could not be tested. Only ever set on a skipped row. */
    skipReason: text("skip_reason"),
    error: text("error"),
    /** The candles are in the store and this coin is ready to be walked. */
    candlesReady: boolean("candles_ready").notNull().default(false),
    summary: jsonb("summary").$type<BacktestCoinSummary | null>(),
    /** Every round trip this coin made. The heavy column; loaded on demand. */
    trades: jsonb("trades").$type<BacktestTrade[] | null>(),
    /**
     * Every fill, for the arrows on the chart.
     *
     * Kept beside the round trips rather than derived from them: a ladder that
     * bought five times and sold once is five arrows at five prices, and one
     * blended entry per round trip would hide the shape of the ladder.
     */
    fills: jsonb("fills").$type<BacktestFill[] | null>(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.id] }),
    index("trade_backtests_group_idx").on(table.userId, table.groupId),
    foreignKey({
      columns: [table.userId, table.groupId],
      foreignColumns: [tradeBacktestGroups.userId, tradeBacktestGroups.id],
    }).onDelete("cascade"),
  ]
)

/**
 * The trading engine's on/off and pause switches — one row, because there is
 * one engine.
 *
 * Not per user. This is the machinery, not a setting: pausing it stops the
 * server working anybody's ladders, which is what you want when something
 * looks wrong and you would rather nothing traded until you have looked.
 */
export const tradeWorkerControls = pgTable("trade_worker_controls", {
  kind: varchar("kind", { length: 30 }).primaryKey(),
  /** Off means do not run at all. Survives a restart, unlike a pause. */
  enabled: boolean("enabled").notNull().default(true),
  /** The last switch-on, so an old heartbeat gets a fresh start-up window. */
  enabledAt: timestamp("enabled_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  /** Paused means running but not trading — meant to be switched back on. */
  paused: boolean("paused").notNull().default(false),
  /**
   * Somebody pressed Restart. The engine reads this every pass, clears it,
   * finishes nothing more, and exits — the container supervisor starts the
   * replacement. Null means nothing asked.
   */
  restartRequestedAt: timestamp("restart_requested_at", { withTimezone: true }),
  /** A folder changed and a running flow needs its next coin hunt now. */
  flowScanRequestedAt: timestamp("flow_scan_requested_at", {
    withTimezone: true,
  }),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
})

/**
 * One row per running copy, rewritten every few seconds.
 *
 * Whether the engine is alive cannot be asked of the engine — a dead one
 * answers nothing. So it says so itself while it can, and anything older than
 * the window in `workers/status.ts` is treated as gone. Rows are kept for a
 * few days so "when did it last run" has an answer after an outage.
 */
export const tradeWorkerHeartbeats = pgTable(
  "trade_worker_heartbeats",
  {
    /** The process's own id, made when it starts. */
    id: varchar("id", { length: 36 }).primaryKey(),
    kind: varchar("kind", { length: 30 }).notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull(),
    /** Leader is the copy that holds the lock and trades; standby waits. */
    role: varchar("role", { length: 10 }).notNull(),
    /** What it was doing at the last beat, and anything it wants to report. */
    meta: jsonb("meta").$type<Record<string, unknown> | null>(),
  },
  (table) => [index("trade_worker_heartbeats_seen_idx").on(table.lastSeenAt)]
)

/**
 * The outage the engine monitor has already announced.
 *
 * One row is the whole memory. Its presence keeps every later monitoring pass
 * quiet, and recovery deletes it after sending the all clear so a later outage
 * can be announced in its own right.
 */
export const tradeEngineOutages = pgTable("trade_engine_outages", {
  kind: varchar("kind", { length: 30 }).primaryKey(),
  outageStartedAt: timestamp("outage_started_at", {
    withTimezone: true,
  }).notNull(),
  announcedAt: timestamp("announced_at", { withTimezone: true }).notNull(),
})

export const tradeEngineOutageHistory = pgTable(
  "trade_engine_outage_history",
  {
    kind: varchar("kind", { length: 30 }).notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
  },
  (table) => [
    primaryKey({ columns: [table.kind, table.startedAt] }),
    uniqueIndex("trade_engine_outage_history_open_idx")
      .on(table.kind)
      .where(sql`${table.endedAt} is null`),
    index("trade_engine_outage_history_ended_idx").on(table.endedAt),
    check(
      "trade_engine_outage_history_times_check",
      sql`${table.endedAt} >= ${table.startedAt}`
    ),
  ]
)

/**
 * Every error and warning the trading engine printed, with the time it
 * happened.
 *
 * The container log has always held these lines and the heartbeat has always
 * carried the newest one, which is one line and no dates. That was enough to
 * know something was wrong and never enough to see a pattern — the hourly
 * crash chased through August would have been obvious with times beside it.
 *
 * Repeats of one line from one place fold into a single row with a count
 * (`ENGINE_ERROR_FOLD_MS`), and the table is trimmed to `ENGINE_ERROR_KEEP`
 * rows on insert, so a site that fires once a second cannot bury the night.
 */
export const tradeEngineErrors = pgTable(
  "trade_engine_errors",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    kind: varchar("kind", { length: 10 }).notNull().$type<EngineErrorKind>(),
    /** The part of the engine that reported it, named after its file. */
    source: varchar("source", { length: 60 }).notNull(),
    /** Already through the scrubber and already capped. Never a raw payload. */
    message: text("message").notNull(),
    times: integer("times").notNull().default(1),
    firstSeenAt: timestamp("first_seen_at", { withTimezone: true }).notNull(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("trade_engine_errors_seen_idx").on(table.lastSeenAt),
    // What the fold looks a row up by, so the check before every insert is an
    // index hit rather than a walk through five hundred rows.
    index("trade_engine_errors_fold_idx").on(
      table.source,
      table.kind,
      table.firstSeenAt
    ),
  ]
)

/**
 * A flow that has been switched on to trade a wallet.
 *
 * **It holds no trading state.** The ladders a running flow places are ordinary
 * `tradeSmartLadders` rows, worked by the engine that already exists; this row
 * only says "keep looking for coins on this list to place one on, with these
 * settings, out of this much money".
 *
 * The settings are frozen when it starts, apart from a chosen folder's coin
 * list. Editing the drawing afterwards must not change what is already in the
 * market. Adding or removing a coin from that folder does change the list.
 */
export const tradeFlowRuns = pgTable(
  "trade_flow_runs",
  {
    ...paperOwner(),
    id: varchar("id", { length: 36 }).notNull(),
    /** The recipe this came from. The stored column keeps its old name. */
    automationId: varchar("automation_id", { length: 36 })
      .notNull()
      .references(() => tradeRecipes.id, { onDelete: "cascade" }),
    status: varchar("status", { length: 8 })
      .$type<TradeFlowRunStatus>()
      .notNull(),
    spec: jsonb("spec").$type<TradeFlowRunSpec>().notNull(),
    /**
     * The coins this flow has actually placed a ladder on.
     *
     * Not the same as its coin list. Stopping cancels what this flow put in
     * the market and nothing else — a ladder placed by hand on one of these
     * coins belongs to whoever placed it.
     */
    placed: jsonb("placed").$type<string[]>().notNull().default([]),
    /**
     * Why each coin has not been given a ladder yet, keyed by market key.
     *
     * Replaced each time a coin is looked at, and removed when it finally gets
     * one. Without it a flow refusing every coin for want of money looks
     * exactly like a flow waiting for the right price — nothing happens in
     * both, and only one of them is working.
     *
     * Only the app's own codes are stored, never an exception's text: this is
     * written by a server and drawn on a screen, and a message that carried
     * something secret would be kept forever.
     */
    waiting: jsonb("waiting")
      .$type<Record<string, FlowWaitReason>>()
      .notNull()
      .default({}),
    /**
     * Removed folder coins whose remaining ladders still need calling off.
     *
     * The value is a fresh token for each removal. A retry only clears the
     * token it worked on, so a quick re-add and second removal cannot lose the
     * newer cleanup request.
     */
    marketCancels: jsonb("market_cancels")
      .$type<Record<string, string>>()
      .notNull()
      .default({}),
    /**
     * The newest arrow each coin has already been acted on for, keyed by
     * market key. Only a signals flow writes it.
     *
     * **Without it the same arrow buys the same coin over and over.** An arrow
     * stays the newest one for as long as its candle is the last to have
     * confirmed anything — hours, on a four-hour chart — so "act on the newest"
     * has to mean "act on it once".
     *
     * Kept on the run rather than on the smart order it started, because the
     * order is gone the moment the trade closes and the arrow that started it
     * is exactly what must not start a second one.
     */
    acted: jsonb("acted").$type<Record<string, number>>().notNull().default({}),
    /**
     * Set when the same refusal keeps coming back, so it stops asking.
     *
     * A refusal about the setup rather than about one coin — rungs too small,
     * no free cash, the key refused — answers every coin on the list the same
     * way. Trying the next one is asking a question the exchange has already
     * answered, and a flow with a hundred coins did that all day.
     */
    hold: jsonb("hold").$type<FlowHold | null>(),
    /**
     * Set while this flow has been told to stop looking for new coins.
     *
     * **Pause is not a small Stop.** Stopping calls off the waiting ladders
     * this flow placed; pausing calls off nothing — every ladder and position
     * stays exactly where it is. It keeps `status = 'running'` so it keeps
     * holding its wallet, because the indexes that stop two flows trading one
     * wallet are written on that status.
     */
    pausedAt: timestamp("paused_at", { withTimezone: true }),
    startedAt: timestamp("started_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    stoppedAt: timestamp("stopped_at", { withTimezone: true }),
    /** Why it stopped, in the words somebody will read on the canvas. */
    stoppedReason: text("stopped_reason"),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.id] }),
    // Both partial indexes are the database's last defence against two live
    // copies placing orders for the same flow or wallet.
    uniqueIndex("trade_flow_runs_one_per_flow")
      .on(table.userId, table.automationId)
      .where(sql`${table.status} = 'running'`),
    uniqueIndex("trade_flow_runs_one_per_wallet")
      .on(table.userId, table.walletId)
      .where(sql`${table.status} = 'running'`),
    index("trade_flow_runs_running_idx").on(table.status, table.updatedAt),
    foreignKey({
      columns: [table.userId, table.walletId],
      foreignColumns: [tradeWallets.userId, tradeWallets.id],
    }).onDelete("cascade"),
  ]
)

/**
 * Every order a switched-on flow has sent, kept by its id.
 *
 * **Because the plan forgets.** A rung's order id sits on the ladder's plan
 * only while the order is resting, and is cleared the moment it fills — and a
 * real fill comes back from the exchange carrying an order id and nothing
 * else. So the link between "this order" and "the run that sent it" has to be
 * written somewhere that is not the plan. Exactly the reason
 * `tradeLiveTriggers` exists, learned the same way.
 *
 * Practice orders are written here too. Their ids are ours rather than an
 * exchange's, but the question is the same one and two answers to it would
 * drift.
 *
 * Written with "do nothing if it is already there", so a pass that sees the
 * same order twice writes it once.
 */
export const tradeFlowRunOrders = pgTable(
  "trade_flow_run_orders",
  {
    ...paperOwner(),
    /** The exchange's id, or the practice engine's own. */
    orderId: varchar("order_id", { length: 128 }).notNull(),
    flowRunId: varchar("flow_run_id", { length: 36 }).notNull(),
    /** The ladder or signal trade it came from, for reading the record back. */
    ladderId: varchar("ladder_id", { length: 36 }).notNull(),
    marketKey: varchar("market_key", { length: 120 }).notNull(),
    seenAt: timestamp("seen_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.walletId, table.orderId] }),
    index("trade_flow_run_orders_run_idx").on(table.userId, table.flowRunId),
    foreignKey({
      columns: [table.userId, table.walletId],
      foreignColumns: [tradeWallets.userId, tradeWallets.id],
    }).onDelete("cascade"),
  ]
)

/**
 * Where one of this app's bell notices came from.
 *
 * A trade notice is written as an announcement, because that is the shell's
 * one way to put a sentence in somebody's inbox. The shell then has a title
 * and a body and nowhere to send a click, which is why clicking a fill used to
 * do nothing. This is the missing half: one row per notice saying which page
 * of this app it came off — the coin's chart for a fill, a stop or a
 * liquidation warning, and the run's own page for a flow that stopped.
 *
 * Keyed by the announcement rather than the notification, because the
 * announcement is the notice and the notification is one person's copy of it.
 * The address is the same wherever it is read from.
 *
 * Only ever a path inside this app. It is checked again in the browser before
 * anything is followed — this column is written by this app's own code today,
 * and a check on the reading side is the one that still holds if that ever
 * stops being true.
 */
/**
 * The page, the sound and the loudness behind one trade notice, keyed by the
 * notice itself.
 *
 * Trade notices used to be written as announcements, so this pointed at the
 * announcements table. It points at the notice now.
 */
export const tradeNoticeLinks = pgTable("trade_notice_links", {
  noticeId: varchar("notice_id", { length: 36 })
    .primaryKey()
    .references(() => customShellNotifications.id, { onDelete: "cascade" }),
  href: text("href"),
  /** Which bundled sound an open trading screen may play for this notice. */
  soundKind: varchar("sound_kind", { length: 8 }).$type<
    "fill" | "stop" | "alert"
  >(),
  /**
   * How loud the notice is meant to be: a liquidation is critical, a close that
   * lost money is a warning, everything else is info. The words each notice
   * carries already say which it is; this is the same judgement in a column, so
   * the notices can be told apart without reading them.
   */
  level: varchar("level", { length: 8 }).$type<"info" | "warning" | "critical">().notNull().default("info"),
  /**
   * The same event cut into the pieces the bell draws: a short heading, and
   * one fact per entry under it ("@ 0.04932", "Main wallet", "filled").
   *
   * Saved beside the sentences rather than instead of them. The notification
   * row still carries `message` and `detail`, which the admin table and the
   * home activity card read as prose; these are the same event arranged for a
   * list. Null on every notice written before 4 October 2026, and such a
   * notice falls back to its sentences.
   */
  headline: text("headline"),
  meta: jsonb("meta").$type<string[]>(),
  /**
   * What kind of thing happened, which decides the bell's tab and its tile.
   * Not the same question as `level`: the level says a trade lost money, the
   * kind says a trade happened at all.
   */
  kind: varchar("kind", { length: 12 }).$type<
    "entered" | "exited" | "liquidated" | "alert" | "system"
  >(),
})

/**
 * The last two figures the header button was able to say, per person.
 *
 * A read where one exchange stays quiet has no total in it, so after a reload
 * the button had nothing to show until a read landed with every venue
 * answering — two dashes for 26 seconds, measured on 4 October 2026. These are
 * what it draws in the meantime. Tyler: "Just show the old numbers until theres
 * a new one."
 *
 * Written only when a read produces a real total, so what is here was true at
 * `measuredAt` and is never a partial sum wearing a complete one's clothes.
 */
export const tradeHeaderFigures = pgTable("trade_header_figures", {
  userId: varchar("user_id", { length: 36 }).primaryKey(),
  value: text("value").notNull(),
  profit: text("profit").notNull(),
  profitValue: doublePrecision("profit_value").notNull(),
  measuredAt: timestamp("measured_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
})

export const tradeMarketFirstSeen = pgTable("trade_market_first_seen", {
  marketKey: text("market_key").primaryKey(),
  firstSeenAt: timestamp("first_seen_at", { withTimezone: true }).notNull().defaultNow(),
})

/** The alert link and its durable closing instruction outlive plan edits. */
export const tradeGridLineStops = pgTable("trade_grid_line_stops", {
  userId: varchar("user_id", { length: 36 }).notNull(),
  gridId: varchar("grid_id", { length: 36 }).notNull(),
  drawingId: varchar("drawing_id", { length: 36 }).notNull(),
  armedAt: doublePrecision("armed_at").notNull(),
  state: varchar("state", { length: 12 }).$type<"watching" | "pending" | "done" | "released">().notNull().default("watching"),
  firedAt: doublePrecision("fired_at"),
  linePrice: doublePrecision("line_price"),
  threshold: doublePrecision("threshold"),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  expectedCloseSz: doublePrecision("expected_close_sz"),
  closeConfirmed: boolean("close_confirmed").notNull().default(false),
  closeStartedAt: timestamp("close_started_at", { withTimezone: true }),
}, (table) => [
  primaryKey({ columns: [table.userId, table.gridId, table.drawingId, table.armedAt] }),
  foreignKey({ columns: [table.userId, table.gridId], foreignColumns: [tradeSmartLadders.userId, tradeSmartLadders.id] }).onDelete("cascade"),
  check("trade_grid_line_stops_state_check", sql`${table.state} IN ('watching', 'pending', 'done', 'released')`),
  index("trade_grid_line_stops_drawing_idx").on(table.userId, table.drawingId).where(sql`${table.state} IN ('watching', 'pending')`),
])

/** Hashes commit before broadcast, outside the caller's wallet transaction.
 * Reference the user only: a wallet FK would wait on that caller's FOR UPDATE lock.
 */
export const tradeBnbTransactions = pgTable(
  "trade_bnb_transactions",
  {
    hash: varchar("hash", { length: 66 }).primaryKey(),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    walletId: varchar("wallet_id", { length: 36 }).notNull(),
    address: varchar("address", { length: 42 }).notNull(),
    marketId: varchar("market_id", { length: 42 }).notNull(),
    kind: varchar("kind", { length: 8 }).$type<"approval" | "swap">().notNull(),
    state: varchar("state", { length: 10 })
      .$type<"pending" | "confirmed" | "failed">()
      .notNull(),
    note: text("note"),
    approvals: jsonb("approvals")
      .$type<{ hash: string; feeBnb: number }[]>()
      .notNull()
      .default([]),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "trade_bnb_transactions_kind_check",
      sql`${table.kind} IN ('approval', 'swap')`
    ),
    check(
      "trade_bnb_transactions_state_check",
      sql`${table.state} IN ('pending', 'confirmed', 'failed')`
    ),
    index("trade_bnb_transactions_wallet_idx").on(
      table.userId,
      table.walletId,
      table.state
    ),
    index("trade_bnb_transactions_address_idx").on(table.address, table.state),
  ]
)

/** Robinhood Chain's signed transactions, saved before broadcast like BNB Chain's. */
export const tradeRobinhoodTransactions = pgTable(
  "trade_robinhood_transactions",
  {
    hash: varchar("hash", { length: 66 }).primaryKey(),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    walletId: varchar("wallet_id", { length: 36 }).notNull(),
    address: varchar("address", { length: 42 }).notNull(),
    marketId: varchar("market_id", { length: 42 }).notNull(),
    kind: varchar("kind", { length: 8 }).$type<"approval" | "swap">().notNull(),
    state: varchar("state", { length: 10 })
      .$type<"pending" | "confirmed" | "failed">()
      .notNull(),
    note: text("note"),
    /** Confirmed approvals paid for this swap, their fees in ETH. */
    approvals: jsonb("approvals")
      .$type<{ hash: string; feeEth: number }[]>()
      .notNull()
      .default([]),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "trade_robinhood_transactions_kind_check",
      sql`${table.kind} IN ('approval', 'swap')`
    ),
    check(
      "trade_robinhood_transactions_state_check",
      sql`${table.state} IN ('pending', 'confirmed', 'failed')`
    ),
    index("trade_robinhood_transactions_wallet_idx").on(
      table.userId,
      table.walletId,
      table.state
    ),
    index("trade_robinhood_transactions_address_idx").on(
      table.address,
      table.state
    ),
  ]
)

/*
 * Eight tables of public profiles and member copying are still in the
 * database and no longer named here: trade_public_profiles,
 * trade_public_handle_holds, trade_public_reports, trade_record_wallets,
 * trade_record_fills, trade_follows, trade_copy_payouts and
 * trade_copy_fee_approvals. See `workspace/docs/copy-trade/copying.md`.
 */

/** Whether copies may use real money. One row, `id = 'default'`. */
export const tradeCopyConfig = pgTable("trade_copy_config", {
  id: varchar("id", { length: 16 }).primaryKey(),
  realMoney: boolean("real_money").notNull().default(false),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
})

/**
 * One copy of a Hyperliquid wallet, into one of the copier's own. A stopped
 * copy keeps its row, so what it made stays in Copying.
 */
export const tradeCopies = pgTable(
  "trade_copies",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    copierUserId: varchar("copier_user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    copierWalletId: varchar("copier_wallet_id", { length: 36 }).notNull(),
    /** A copy of a member, from before 31 Dec 2026. Null on every other. */
    traderUserId: varchar("trader_user_id", { length: 36 }).references(
      () => customShellUsers.id,
      { onDelete: "cascade" }
    ),
    traderWalletId: varchar("trader_wallet_id", { length: 36 }),
    /** The Hyperliquid wallet copied, in lower case. */
    traderAddress: varchar("trader_address", { length: 42 }),
    protocol: varchar("protocol", { length: 20 }).$type<ProtocolId>().notNull(),
    dollarsPerTrade: doublePrecision("dollars_per_trade").notNull(),
    /** What one buy is, as a percent of the wallet. Null is `dollarsPerTrade`. */
    percentPerTrade: doublePrecision("percent_per_trade"),
    /** When the trader adds. The default is what copies did before they could choose. */
    adds: varchar("adds", { length: 5 })
      .$type<import("@/lib/trade/copy/copy-rules").CopyAdds>()
      .notNull()
      .default("again"),
    /** When the trader sells part. */
    partSales: varchar("part_sales", { length: 5 })
      .$type<import("@/lib/trade/copy/copy-rules").CopyPartSales>()
      .notNull()
      .default("share"),
    /** Paused, it still sells when the trader sells. */
    sellsPaused: boolean("sells_paused").notNull().default(false),
    maxOpenUsd: doublePrecision("max_open_usd").notNull(),
    maxLeverage: doublePrecision("max_leverage").notNull(),
    /** Market ids to copy, or null for every coin. */
    coins: jsonb("coins").$type<string[] | null>(),
    /** Market ids to leave out. Only one of the two lists is filled in. */
    coinsOut: jsonb("coins_out").$type<string[] | null>(),
    side: varchar("side", { length: 5 })
      .$type<import("@/lib/trade/copy/copy-rules").CopySide>()
      .notNull()
      .default("both"),
    /** The least the trader must have put in, or null for any size. */
    minTraderUsd: doublePrecision("min_trader_usd"),
    priceAllowance: doublePrecision("price_allowance").notNull(),
    lossLimitUsd: doublePrecision("loss_limit_usd"),
    /** The most new trades in one Toronto day, or null for no limit. */
    tradesPerDay: integer("trades_per_day"),
    /** A practice copy rings for its trades too. A real wallet always does. */
    practiceBell: boolean("practice_bell").notNull().default(false),
    status: varchar("status", { length: 8 })
      .$type<import("@/lib/trade/copy/copy-rules").CopyStatus>()
      .notNull(),
    pausedReason: varchar("paused_reason", { length: 32 }).$type<
      import("@/lib/trade/copy/copy-rules").CopyPauseReason
    >(),
    pausedAt: timestamp("paused_at", { withTimezone: true }),
    stoppedAt: timestamp("stopped_at", { withTimezone: true }),
    /** On an address: trades from before this start or resume are not its own. */
    heardFrom: bigint("heard_from", { mode: "number" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("trade_copies_trader_wallet_idx").on(
      table.traderWalletId,
      table.status
    ),
    index("trade_copies_copier_idx").on(table.copierUserId),
    // One running or paused copy of a trader per member.
    uniqueIndex("trade_copies_one_live_idx")
      .on(table.copierUserId, table.traderUserId)
      .where(sql`${table.status} <> 'stopped'`),
    // One of an address in each wallet, so a practice copy and a real one of
    // the same trader can run side by side.
    uniqueIndex("trade_copies_one_address_idx")
      .on(table.copierUserId, table.copierWalletId, table.traderAddress)
      .where(
        sql`${table.status} <> 'stopped' AND ${table.traderAddress} IS NOT NULL`
      ),
    index("trade_copies_address_idx")
      .on(table.traderAddress, table.status)
      .where(sql`${table.traderAddress} IS NOT NULL`),
    check(
      "trade_copies_trader_check",
      sql`(${table.traderAddress} IS NULL AND ${table.traderUserId} IS NOT NULL AND ${table.traderWalletId} IS NOT NULL) OR (${table.traderAddress} IS NOT NULL AND ${table.traderUserId} IS NULL AND ${table.traderWalletId} IS NULL)`
    ),
    check(
      "trade_copies_side_check",
      sql`${table.side} IN ('both', 'long', 'short')`
    ),
    check("trade_copies_adds_check", sql`${table.adds} IN ('same', 'again')`),
    check(
      "trade_copies_part_sales_check",
      sql`${table.partSales} IN ('share', 'keep')`
    ),
    check(
      "trade_copies_status_check",
      sql`${table.status} IN ('active', 'paused', 'stopped')`
    ),
    foreignKey({
      columns: [table.copierUserId, table.copierWalletId],
      foreignColumns: [tradeWallets.userId, tradeWallets.id],
    }).onDelete("cascade"),
  ]
)

/**
 * What a new copy starts with, as sets with names, each account's own. A copy
 * takes the values and keeps no link to the set.
 */
export const tradeCopyRuleSets = pgTable(
  "trade_copy_rule_sets",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 40 }).notNull(),
    rules: jsonb("rules")
      .$type<import("@/lib/copy-trade/rule-sets").CopyRules>()
      .notNull(),
    isDefault: boolean("is_default").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("ux_trade_copy_rule_sets_name").on(
      table.userId,
      sql`lower(${table.name})`
    ),
    uniqueIndex("ux_trade_copy_rule_sets_default")
      .on(table.userId)
      .where(sql`${table.isDefault}`),
  ]
)

/**
 * How much of a coin the trader held the last time a copy acted on it, for a
 * position the trader opened while the copy was running. Signed coins.
 */
export const tradeCopyLegs = pgTable(
  "trade_copy_legs",
  {
    copyId: varchar("copy_id", { length: 36 })
      .notNull()
      .references(() => tradeCopies.id, { onDelete: "cascade" }),
    marketKey: varchar("market_key", { length: 120 }).notNull(),
    traderSz: doublePrecision("trader_sz").notNull(),
    /** The trader is in, and has not put in the copy's smallest amount yet. */
    waiting: boolean("waiting").notNull().default(false),
    /** The trader's orders already acted on in this position. */
    orderKeys: jsonb("order_keys").$type<string[]>().notNull().default([]),
    /**
     * What the trader held when the copy last sold with them, while part of a
     * sale is still owed. Null when the copy is in step.
     */
    owedFrom: doublePrecision("owed_from"),
    /** Owed because another order of the copy is working, not for its size. */
    owedWaits: boolean("owed_waits").notNull().default(false),
    /** When the trader made the last trade acted on. An older one is counted already. */
    lastMoveAt: bigint("last_move_at", { mode: "number" }),
    /**
     * When the copy bought into this position. The wallet held none of the coin
     * then, so its fills since say which coins are the copy's own.
     */
    openedAt: bigint("opened_at", { mode: "number" }),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.copyId, table.marketKey] })]
)

/**
 * What a copy still holds on a market and is up or down on it now, written by
 * the engine every few seconds (`copy-trade/open-trades.ts`). Apart from the
 * leg, because a trade closed today still counts for the rest of the day.
 */
export const tradeCopyOpen = pgTable(
  "trade_copy_open",
  {
    copyId: varchar("copy_id", { length: 36 })
      .notNull()
      .references(() => tradeCopies.id, { onDelete: "cascade" }),
    marketKey: varchar("market_key", { length: 120 }).notNull(),
    openedAt: bigint("opened_at", { mode: "number" }).notNull(),
    /** The copy's own coins, a short with a minus. */
    coins: doublePrecision("coins").notNull(),
    px: doublePrecision("px"),
    pxAt: bigint("px_at", { mode: "number" }),
    openUsd: doublePrecision("open_usd"),
    /** The day in Toronto that the next two are the start of. */
    day: varchar("day", { length: 10 }).notNull(),
    dayCoins: doublePrecision("day_coins").notNull(),
    dayUsd: doublePrecision("day_usd"),
  },
  (table) => [primaryKey({ columns: [table.copyId, table.marketKey] })]
)

/**
 * Which order a copy sent, written the moment the order has an id. A fill
 * arrives carrying its order id and nothing else, so this is how a copied fill
 * is told from the copier's own.
 */
export const tradeCopyOrders = pgTable(
  "trade_copy_orders",
  {
    ...paperOwner(),
    orderId: varchar("order_id", { length: 128 }).notNull(),
    copyId: varchar("copy_id", { length: 36 }).notNull(),
    marketKey: varchar("market_key", { length: 120 }).notNull(),
    /** The trader's trade this order answers. Null on one that answers none. */
    traderAt: bigint("trader_at", { mode: "number" }),
    traderPx: doublePrecision("trader_px"),
    /** What the order was for. Null on orders from before 1 Jan 2027, and on a close the exchange forced. */
    part: varchar("part", { length: 4 }).$type<
      import("@/lib/trade/copy/copy-rules").CopyOrderPart
    >(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.walletId, table.orderId] }),
    index("trade_copy_orders_opens_idx")
      .on(table.copyId)
      .where(sql`${table.part} = 'open'`),
    foreignKey({
      columns: [table.userId, table.walletId],
      foreignColumns: [tradeWallets.userId, tradeWallets.id],
    }).onDelete("cascade"),
  ]
)

/**
 * One row per copied fill: what a copy made is these rows added up. No foreign
 * key to the copy or the wallet, so the rows outlive both.
 */
export const tradeCopyFills = pgTable(
  "trade_copy_fills",
  {
    copierUserId: varchar("copier_user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    walletId: varchar("wallet_id", { length: 36 }).notNull(),
    fillId: varchar("fill_id", { length: 128 }).notNull(),
    copyId: varchar("copy_id", { length: 36 }).notNull(),
    /** The member copied, or null with a trader address. */
    traderUserId: varchar("trader_user_id", { length: 36 }),
    traderAddress: varchar("trader_address", { length: 42 }),
    protocol: varchar("protocol", { length: 20 }).$type<ProtocolId>().notNull(),
    /** A real-money wallet. */
    real: boolean("real").notNull(),
    marketKey: varchar("market_key", { length: 120 }).notNull(),
    side: varchar("side", { length: 4 }).$type<TradeSide>().notNull(),
    notionalUsd: doublePrecision("notional_usd").notNull(),
    /** Null on rows from before 31 Dec 2026, as are the trader's two. */
    px: doublePrecision("px"),
    sz: doublePrecision("sz"),
    /** When the trader made the trade this answers, and their price. */
    traderAt: bigint("trader_at", { mode: "number" }),
    traderPx: doublePrecision("trader_px"),
    /** What the fill banked, the exchange's figure. Zero on a fill that opened. */
    closedPnl: doublePrecision("closed_pnl").notNull().default(0),
    exchangeFee: doublePrecision("exchange_fee").notNull().default(0),
    /** Trade's own fee and the trader's half of it. Nothing charges one now. */
    feeUsd: doublePrecision("fee_usd").notNull().default(0),
    traderShareUsd: doublePrecision("trader_share_usd").notNull().default(0),
    at: bigint("at", { mode: "number" }).notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.copierUserId, table.walletId, table.fillId],
    }),
    index("trade_copy_fills_trader_idx").on(table.traderUserId, table.at),
    index("trade_copy_fills_copy_idx").on(table.copyId),
    index("trade_copy_fills_market_idx").on(table.marketKey, table.at),
  ]
)

/** A copy that did not happen, and why, for the copier's Journal. */
export const tradeCopyNotes = pgTable(
  "trade_copy_notes",
  {
    ...paperOwner(),
    id: varchar("id", { length: 36 }).notNull(),
    copyId: varchar("copy_id", { length: 36 }).notNull(),
    marketKey: varchar("market_key", { length: 120 }).notNull(),
    /** The shortened address of the wallet copied. */
    traderHandle: varchar("trader_handle", { length: 20 }).notNull(),
    note: text("note").notNull(),
    /** Taken off the Journal. Copy trade still counts it as skipped. */
    hiddenAt: timestamp("hidden_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.id] }),
    index("trade_copy_notes_wallet_idx").on(
      table.userId,
      table.walletId,
      table.createdAt
    ),
    index("trade_copy_notes_copy_idx").on(table.copyId, table.createdAt),
    foreignKey({
      columns: [table.userId, table.walletId],
      foreignColumns: [tradeWallets.userId, tradeWallets.id],
    }).onDelete("cascade"),
  ]
)

/** The member accepted the one-time "this is not advice" screen. */
export const tradeCopyConsents = pgTable("trade_copy_consents", {
  userId: varchar("user_id", { length: 36 })
    .primaryKey()
    .references(() => customShellUsers.id, { onDelete: "cascade" }),
  acceptedAt: timestamp("accepted_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
})

/**
 * The Trade dashboard's left page (8 Nov 2026), one per person: the
 * Protocols block, the trading blocks and anything written there. It is the
 * editor's document as JSON text. No row means the page was never written,
 * so the starting page shows. The older `trade_pages` table, a page per
 * exchange, is no longer read.
 */
export const tradeDashboardPages = pgTable("trade_dashboard_pages", {
  userId: varchar("user_id", { length: 36 })
    .primaryKey()
    .references(() => customShellUsers.id, { onDelete: "cascade" }),
  body: text("body").notNull().default(""),
  // Lock the notes: the page reads only, and the server refuses a save.
  locked: boolean("locked").notNull().default(false),
  // The cover behind the panel's header: null is none, "sky" the drawn sky,
  // otherwise a picture (`src/lib/notes/page-cover.ts`).
  coverUrl: text("cover_url"),
  // The page's own cover pictures, each a tile to pick again, up to 8.
  coverImages: jsonb("cover_images").$type<string[]>().notNull().default([]),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
})

/**
 * The Bots dashboard's left page (9 Nov 2026), one per person, the shell
 * editor's document as JSON text. No row means the page was never written,
 * so the starting page shows.
 */
export const tradeBotsPages = pgTable("trade_bots_pages", {
  userId: varchar("user_id", { length: 36 })
    .primaryKey()
    .references(() => customShellUsers.id, { onDelete: "cascade" }),
  body: text("body").notNull().default(""),
  locked: boolean("locked").notNull().default(false),
  coverUrl: text("cover_url"),
  coverImages: jsonb("cover_images").$type<string[]>().notNull().default([]),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
})

/**
 * Copy trade's list of Hyperliquid traders (31 Dec 2026).
 *
 * `trade_trader_listings` is the hourly file and nothing else, written over
 * every hour. `trade_trader_records` is what Trade worked out from reading a
 * wallet itself. They are apart because nearly every row of the first changes
 * every hour, and a row of the second is a few KB.
 */
export const tradeTraderListings = pgTable("trade_trader_listings", {
  address: varchar("address", { length: 42 }).primaryKey(),
  name: varchar("name", { length: 40 }),
  accountValue: doublePrecision("account_value").notNull(),
  dayPnl: doublePrecision("day_pnl").notNull(),
  dayPercent: doublePrecision("day_percent").notNull(),
  monthPnl: doublePrecision("month_pnl").notNull(),
  monthPercent: doublePrecision("month_percent").notNull(),
  monthVolume: doublePrecision("month_volume").notNull(),
  allPnl: doublePrecision("all_pnl").notNull(),
  allPercent: doublePrecision("all_percent").notNull(),
  allVolume: doublePrecision("all_volume").notNull(),
  /** False once the file no longer has it. The row keeps its last figures. */
  listed: boolean("listed").notNull().default(true),
  firstSeenAt: timestamp("first_seen_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
})

export const tradeTraderRecords = pgTable(
  "trade_trader_records",
  {
    address: varchar("address", { length: 42 }).primaryKey(),
    /** Asked once, and only for a wallet worth showing. */
    kind: varchar("kind", { length: 10 }).$type<
      "wallet" | "vault" | "linked" | "missing"
    >(),
    /** The wallet a linked one is counted in. Null on a wallet of its own. */
    masterAddress: varchar("master_address", { length: 42 }),
    accountValue: doublePrecision("account_value"),
    monthVolume: doublePrecision("month_volume"),
    allPnl: doublePrecision("all_pnl"),
    allVolume: doublePrecision("all_volume"),
    firstDay: bigint("first_day", { mode: "number" }),
    /** Where the record starts when Hyperliquid's limit cut it, else null. */
    recordStart: bigint("record_start", { mode: "number" }),
    lastTradeAt: bigint("last_trade_at", { mode: "number" }),
    /** The newest buy or sell read. The next read starts after it. */
    readUpTo: bigint("read_up_to", { mode: "number" }).notNull().default(0),
    openTrades: jsonb("open_trades").$type<TradesCarry>().notNull().default({}),
    days: jsonb("days").$type<DayTotal[]>().notNull().default([]),
    history: jsonb("history").$type<AccountPoint[]>().notNull().default([]),
    figures: jsonb("figures")
      .$type<Partial<TraderFiguresByPeriod>>()
      .notNull()
      .default({}),
    /** The Toronto day the figures were worked out on. */
    figuresDay: varchar("figures_day", { length: 10 }),
    /** The smallest trade that counted when they were, in dollars. Null before there was such a setting. */
    figuresSmallestUsd: doublePrecision("figures_smallest_usd"),
    /** `days` knows the sizes of its trades. False for a wallet last read before they were kept. */
    sizesCounted: boolean("sizes_counted").notNull().default(false),
    /** The linked wallets counted in the figures, at most ten. */
    linked: jsonb("linked").$type<string[]>().notNull().default([]),
    linkedTotal: integer("linked_total").notNull().default(0),
    /** Somebody touched it, so its trades are kept too. */
    keepsTrades: boolean("keeps_trades").notNull().default(false),
    /** In the 90-day table when the figures were last worked out. */
    ranked: boolean("ranked").notNull().default(false),
    /** The file's all-time volume at the last read. */
    listedVolume: doublePrecision("listed_volume"),
    readAt: timestamp("read_at", { withTimezone: true }),
    triedAt: timestamp("tried_at", { withTimezone: true }),
    readError: text("read_error"),
    /** How far the read going on now has come. Null when none is. */
    progress: jsonb("progress").$type<ReadProgress>(),
    failures: integer("failures").notNull().default(0),
  },
  (table) => [
    index("trade_trader_records_master_idx")
      .on(table.masterAddress)
      .where(sql`${table.masterAddress} IS NOT NULL`),
  ]
)

/** The finished trades of a wallet somebody touched. */
export const tradeTraderTrades = pgTable(
  "trade_trader_trades",
  {
    address: varchar("address", { length: 42 }).notNull(),
    id: varchar("id", { length: 120 }).notNull(),
    marketId: varchar("market_id", { length: 80 }).notNull(),
    direction: varchar("direction", { length: 5 })
      .$type<"long" | "short">()
      .notNull(),
    openedAt: bigint("opened_at", { mode: "number" }).notNull(),
    closedAt: bigint("closed_at", { mode: "number" }).notNull(),
    entryPx: doublePrecision("entry_px").notNull(),
    exitPx: doublePrecision("exit_px").notNull(),
    usd: doublePrecision("usd").notNull(),
    pnl: doublePrecision("pnl").notNull(),
    fees: doublePrecision("fees").notNull(),
    buys: integer("buys").notNull(),
    sells: integer("sells").notNull(),
    liquidated: boolean("liquidated").notNull().default(false),
    orders: jsonb("orders").$type<TradeOrder[]>().notNull().default([]),
  },
  (table) => [
    primaryKey({ columns: [table.address, table.id] }),
    index("trade_trader_trades_closed_idx").on(
      table.address,
      table.closedAt.desc()
    ),
  ]
)

/** What each whole Toronto day made. Permanent; see data-retention.md. */
export const tradeTraderDays = pgTable(
  "trade_trader_days",
  {
    address: varchar("address", { length: 42 }).notNull(),
    day: varchar("day", { length: 10 }).notNull(),
    pnl: doublePrecision("pnl").notNull(),
    percent: doublePrecision("percent"),
    trades: integer("trades").notNull(),
    won: integer("won").notNull(),
  },
  (table) => [primaryKey({ columns: [table.address, table.day] })]
)

export const tradeTraderFolders = pgTable(
  "trade_trader_folders",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 80 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("ux_trade_trader_folders_name").on(
      table.userId,
      sql`lower(${table.name})`
    ),
  ]
)

/** What one admin marked on a wallet: followed, filed, noted, added, opened. */
export const tradeTraderMarks = pgTable(
  "trade_trader_marks",
  {
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    address: varchar("address", { length: 42 }).notNull(),
    followingSince: timestamp("following_since", { withTimezone: true }),
    folderId: varchar("folder_id", { length: 36 }).references(
      () => tradeTraderFolders.id,
      { onDelete: "set null" }
    ),
    notes: text("notes").notNull().default(""),
    addedAt: timestamp("added_at", { withTimezone: true }),
    openedAt: timestamp("opened_at", { withTimezone: true }),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.address] }),
    index("trade_trader_marks_address_idx").on(table.address),
  ]
)

/** Wallets out of every admin's table. */
export const tradeTraderHidden = pgTable("trade_trader_hidden", {
  address: varchar("address", { length: 42 }).primaryKey(),
  hiddenBy: varchar("hidden_by", { length: 36 }).references(
    () => customShellUsers.id,
    { onDelete: "set null" }
  ),
  hiddenAt: timestamp("hidden_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
})

/**
 * Who passed a trader scan when it was last opened. The scan itself, its name
 * and its filters, is one of the shell's saved views.
 */
export const tradeTraderScans = pgTable("trade_trader_scans", {
  viewId: varchar("view_id", { length: 36 })
    .primaryKey()
    .references(() => customShellSavedViews.id, { onDelete: "cascade" }),
  seen: jsonb("seen").$type<string[]>().notNull().default([]),
  seenAt: timestamp("seen_at", { withTimezone: true }).notNull().defaultNow(),
})

/**
 * Copy trade's settings and its reader's own state, one row. The website and
 * the worker both read Hyperliquid from one address, so what they have spent
 * of the allowance is counted here rather than in either's memory.
 */
export const tradeCopyTradeSettings = pgTable("trade_copy_trade_settings", {
  id: varchar("id", { length: 16 }).primaryKey(),
  /** Read through `readTraderRules`. */
  rules: jsonb("rules").$type<unknown>().notNull().default({}),
  fileReadAt: timestamp("file_read_at", { withTimezone: true }),
  fileTriedAt: timestamp("file_tried_at", { withTimezone: true }),
  fileError: text("file_error"),
  fileWallets: integer("file_wallets").notNull().default(0),
  fileSkipped: integer("file_skipped").notNull().default(0),
  spentMinute: bigint("spent_minute", { mode: "number" }).notNull().default(0),
  spent: integer("spent").notNull().default(0),
  holdUntil: bigint("hold_until", { mode: "number" }).notNull().default(0),
  refusals: integer("refusals").notNull().default(0),
  /** The most money in all copies, and the numbers an account's first set of trade rules is made from. */
  copies: jsonb("copies").$type<unknown>().notNull().default({}),
  /** Listen to every coin, the feed copying and notices hear through. */
  listen: boolean("listen").notNull().default(false),
  /** What the listener last said about itself. Read through `readListenState`. */
  listenState: jsonb("listen_state").$type<unknown>().notNull().default({}),
  /** Since when no trade is heard, and when the bell said so (`copy-trade/hearing-health.ts`). */
  deafSince: bigint("deaf_since", { mode: "number" }),
  deafSaidAt: bigint("deaf_said_at", { mode: "number" }),
})

/** How far each copied address has been heard. The next read starts after it. */
export const tradeTraderHeard = pgTable("trade_trader_heard", {
  address: varchar("address", { length: 42 }).primaryKey(),
  heardUpTo: bigint("heard_up_to", { mode: "number" }).notNull(),
  /** The same of its TWAPs, which Hyperliquid keeps in a list of their own. */
  twapsUpTo: bigint("twaps_up_to", { mode: "number" }).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
})

/** What followed traders opened and closed, kept for a month. */
export const tradeTraderMoves = pgTable(
  "trade_trader_moves",
  {
    address: varchar("address", { length: 42 }).notNull(),
    marketId: varchar("market_id", { length: 80 }).notNull(),
    at: bigint("at", { mode: "number" }).notNull(),
    kind: varchar("kind", { length: 6 }).$type<"opened" | "closed">().notNull(),
    direction: varchar("direction", { length: 5 })
      .$type<"long" | "short">()
      .notNull(),
    /** Up or down from where they got in, on a close. Null on an open. */
    percent: doublePrecision("percent"),
  },
  (table) => [
    primaryKey({
      columns: [table.address, table.marketId, table.at, table.kind],
    }),
    index("trade_trader_moves_at_idx").on(table.at),
  ]
)

/** One admin's Copy trade: the left page, and what they chose on the dashboard. */
export const tradeCopyTradePages = pgTable("trade_copy_trade_pages", {
  userId: varchar("user_id", { length: 36 })
    .primaryKey()
    .references(() => customShellUsers.id, { onDelete: "cascade" }),
  body: text("body").notNull().default(""),
  locked: boolean("locked").notNull().default(false),
  coverUrl: text("cover_url"),
  coverImages: jsonb("cover_images").$type<string[]>().notNull().default([]),
  widgets: jsonb("widgets").$type<unknown>(),
  hiddenSections: jsonb("hidden_sections").$type<unknown>().notNull().default([]),
  sectionOrder: jsonb("section_order").$type<unknown>().notNull().default([]),
  hiddenColumns: jsonb("hidden_columns").$type<unknown>().notNull().default([]),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
})
