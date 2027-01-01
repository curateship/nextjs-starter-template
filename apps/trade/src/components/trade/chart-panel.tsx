import * as React from "react"
import { createPortal } from "react-dom"
import { CandlestickChartIcon, ChevronDownIcon, StarIcon } from "lucide-react"
import { toast } from "sonner"

import {
  ChartOrderMenu,
  type ChartMenuState,
} from "@/components/trade/chart-order-menu"
import {
  ChartArrowMenu,
  type ChartArrowMenuState,
} from "@/components/trade/chart-arrow-menu"
import {
  ChartQuickOrder,
  type QuickOrderState,
} from "@/components/trade/chart-quick-order"
import {
  ChartTakeProfit,
  type ChartTakeProfitState,
} from "@/components/trade/chart-take-profit"
import { ClosePositionView } from "@/components/trade/close-position-dialog"
import { DropdownAt } from "@/components/shared/dropdown-view"
import { useDropdownAt, type ShownView } from "@/components/shared/use-dropdown-at"
import { IndicatorLayer } from "@/components/trade/indicator-layer"
import { MeasureLayer } from "@/components/trade/measure-layer"
import { OrderEditWindow } from "@/components/trade/order-edit-window"
import { PaintLayer } from "@/components/trade/paint/paint-layer"
import { PaintToolbar } from "@/components/trade/paint/paint-toolbar"
import { useChartDrawings } from "@/components/trade/paint/use-drawings"
import { PanelPlaceholder } from "@/components/trade/panel-placeholder"
import { PriceChart, type ChartSurface } from "@/components/trade/price-chart"
import { ChartPriceAction } from "@/components/trade/chart-price-action"
import { prefetchChartEngine } from "@/components/trade/chart-engine"
import { GridLayer } from "@/components/trade/grid-layer"
import type {
  GridOrderState,
  GridPreview,
} from "@/components/trade/grid-order-dialog"
import { GridSettingsWindow } from "@/components/trade/grid-settings-window"
import { LazyOrderWindowFallback } from "@/components/trade/lazy-window-fallback"
import { orderWindowBeside } from "@/components/trade/order-window-form"
import { SmartLadderLayer } from "@/components/trade/smart-ladder-layer"
import type {
  DcaPreview,
  SmartOrderState,
} from "@/components/trade/smart-order-dialog"
import { JournalMarksLayer } from "@/components/trade/journal-marks-layer"
import { TradeLinesLayer } from "@/components/trade/trade-lines-layer"
import { useLongPress } from "@/components/trade/use-long-press"
import type { Trading } from "@/components/trade/use-trading"
import {
  RulesChartCard,
  RulesWatchPanel,
  type RuleHolding,
} from "@/components/trade/rules-watch-panel"
import {
  EntryRulesWindow,
  type PendingEntry,
} from "@/components/trade/entry-rules-window"
import { clearNoteTicks, noteTicksOf } from "@/components/trade/note-ticks"
import { TrendLineLayer } from "@/components/trade/trend-line-layer"
import { VwapLevelLayer } from "@/components/trade/vwap-level-layer"
import type { ChartTag } from "@/components/trade/chart-tags"
import { useChartVwap } from "@/components/trade/use-chart-vwap"
import { useTrendLines } from "@/components/trade/use-trend-lines"
import { useRuleCandles } from "@/components/trade/use-rule-candles"
import {
  lastOrderAt,
  rememberLastOrder,
} from "@/components/trade/last-order-memory"
import { useRememberedChartView } from "@/components/trade/use-chart-view"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useErrorToast } from "@/lib/toast/error-toast"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import {
  getCandlesErrorMessage,
  loadCandles,
  loadOlderCandlesFor,
} from "@/lib/api/trade/candles"
import { useEffectBeforePaint } from "@/lib/hooks/use-effect-before-paint"
import { useWideScreen } from "@/lib/layout/wide-screen"
import {
  groupCandles,
  groupLiveBar,
  intervalMs,
  stitchCandles,
} from "@/lib/trade/chart-history"
import { saveQuickOrderPrefs } from "@/lib/api/trade/quick-order"
import { saveRememberedChartView } from "@/lib/api/trade/chart-view"
import { saveNarrowChartView } from "@/lib/api/trade/panel-layouts"
import { protocolDescription } from "@/lib/api/trade/protocols"
import {
  marketSymbol,
  parseMarketKey,
  type CandleBar,
  type CandleInterval,
  type MarketKey,
  type MarketRow,
} from "@/lib/protocols/contracts"
import { formatPrice, formatUsd } from "@/lib/trade/format"
import type { ChartOptions } from "@/lib/trade/chart-options"
import type { ChartToolbarPosition } from "@/lib/trade/panel-layout"
import type { ChartColors } from "@/lib/trade/chart-theme"
import {
  DEFAULT_MARGIN_BOTTOM,
  DEFAULT_MARGIN_TOP,
  NARROW_START_VIEW,
  type ChartView,
} from "@/lib/trade/chart-view"
import {
  entrySide,
  gridStopLegPrices,
  holdsEntry,
  isGridStopLeg,
  plannedGridReversal,
  stopGridWarning,
  gridWaitingMargin,
  type GridRangeMove,
} from "@/lib/trade/grid"
import { prefetchLadderBase } from "@/lib/trade/ladder-base-cache"
import { prefetchSmartPrefs } from "@/lib/trade/smart-prefs-cache"
import {
  forEachPlanOrderId,
  type SmartGrid,
  type SmartLadder,
} from "@/lib/trade/smart-plan"
import {
  gridHoldingFees,
  type LiveTrade,
  type RemovableTradeHistory,
} from "@/lib/trade/live-trades"
import { positionFees } from "@/lib/trade/position-fees"
import {
  CHART_INTERVAL_FAVORITES_STORAGE_KEY,
  CHART_INTERVALS,
  chartSourceInterval,
  isGroupedChartInterval,
  type ChartInterval,
} from "@/lib/trade/chart-interval"
import { TAKER_FEE_RATE } from "@/lib/trade/paper"
import type {
  StopMerge,
  TargetMerge,
} from "@/lib/trade/order-line-groups"
import { sizeAfterStopDrag } from "@/lib/trade/risk-size"
import type { QuickOrderPrefs } from "@/lib/trade/quick-order"
import {
  loadRecentOrderTypes,
  saveRecentOrderTypes,
  withRecentOrderType,
  type RecentOrderType,
} from "@/lib/trade/recent-order-types"
import type { Drawing } from "@/lib/trade/drawings"
import type { TradeOrder, TradePosition } from "@/lib/trade/paper"
import {
  anyTradingRuleOn,
  checkTradingRules,
  emaCandleNeeds,
  notesToTick,
  vwapRuleLines,
  type RuleEntry,
  type RuleFacts,
  type TradingRules,
} from "@/lib/trade/trading-rules"
import type { PriceAlert } from "@/lib/trade/price-alerts"
import { bracketsWithStopAt } from "@/lib/trade/bracket-shortcuts"
import {
  indicatorPaint,
  type IndicatorSettings,
  type IndicatorState,
} from "@/lib/trade/indicators/registry"
import {
  readTrendLineSettings,
  TREND_LINES,
} from "@/lib/trade/indicators/trend-lines"
import { VWAP } from "@/lib/trade/indicators/vwap"
import { trendLineTurns } from "@/lib/trade/trend-lines"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"
import {
  liveMarkOf,
  useLiveCatchUp,
  watchLiveCandle,
} from "@/lib/trade/live-market"

const CANDLE_LOAD_SETTLE_MS = 250
const NO_CANDLES: CandleBar[] = []
const ORB_SOURCE_INTERVAL: CandleInterval = "15m"
const NO_PRICE_ALERTS: readonly PriceAlert[] = []
const IGNORE_PRICE_ALERT = () => {}

const GridOrderDialog = React.lazy(() =>
  import("@/components/trade/grid-order-dialog").then((module) => ({
    default: module.GridOrderDialog,
  }))
)
const SmartOrderDialog = React.lazy(() =>
  import("@/components/trade/smart-order-dialog").then((module) => ({
    default: module.SmartOrderDialog,
  }))
)
const SmartLadderSettingsWindow = React.lazy(() =>
  import("@/components/trade/smart-ladder-settings-window").then((module) => ({
    default: module.SmartLadderSettingsWindow,
  }))
)

if (typeof window !== "undefined") prefetchChartEngine()

/**
 * The last charts this browser drew, so a revisit paints instantly.
 *
 * Clicking back to a market you were just on used to pay the full price
 * every time — the deliberate settle delay, a server round trip, and the
 * loading shimmer in between — for bars that were on screen seconds ago.
 * Now the remembered bars paint at once and the fresh answer replaces them
 * when it lands. The live feed keeps the forming bar moving either way, so
 * the hand-off is invisible.
 */
const drawnCharts = new Map<string, CandleBar[]>()

const DRAWN_CHARTS_KEPT = 40

/**
 * Charts whose older rows are already drawn behind the venue's slice. A
 * refresh on a bar close then asks the venue again and leaves the store
 * alone: the older rows cannot have changed, and the refresh job keeps the
 * store itself current.
 */
const olderRowsDrawn = new Set<string>()

function rememberDrawnChart(key: string, candles: CandleBar[]) {
  drawnCharts.delete(key)
  drawnCharts.set(key, candles)
  if (drawnCharts.size > DRAWN_CHARTS_KEPT) {
    const oldest = drawnCharts.keys().next().value
    if (oldest !== undefined) {
      drawnCharts.delete(oldest)
      olderRowsDrawn.delete(oldest)
    }
  }
}

function readFavoriteIntervals(): ChartInterval[] {
  try {
    const stored = window.localStorage.getItem(
      CHART_INTERVAL_FAVORITES_STORAGE_KEY
    )
    if (stored === null) return []
    const parsed: unknown = JSON.parse(stored)
    if (!Array.isArray(parsed)) return []
    const saved = new Set(parsed)
    return CHART_INTERVALS.filter((option) => saved.has(option))
  } catch {
    return []
  }
}

/**
 * The timeframe shortcuts and dropdown. The workspace owns the current choice
 * and hands it to both this picker and the chart's fetch, so the two can never
 * disagree. This browser keeps the starred shortcuts beside that choice.
 */
export function IntervalPicker({
  value,
  onChange,
  phone = false,
}: {
  value: ChartInterval
  onChange: (next: ChartInterval) => void
  /**
   * The phone header's one timeframe button. The favourites and the arrow both
   * go: pressing the timeframe itself opens the full list, which is what the
   * arrow beside it did, and the row has no room to say it twice.
   */
  phone?: boolean
}) {
  const [favoriteIntervals, setFavoriteIntervals] = React.useState<
    ChartInterval[]
  >([])

  useEffectBeforePaint(() => {
    setFavoriteIntervals(readFavoriteIntervals())
  }, [])

  const headerIntervals = CHART_INTERVALS.filter(
    (option) => option === value || favoriteIntervals.includes(option)
  )

  function toggleFavorite(option: ChartInterval) {
    const next = favoriteIntervals.includes(option)
      ? favoriteIntervals.filter((favorite) => favorite !== option)
      : CHART_INTERVALS.filter(
          (candidate) =>
            candidate === option || favoriteIntervals.includes(candidate)
        )
    try {
      window.localStorage.setItem(
        CHART_INTERVAL_FAVORITES_STORAGE_KEY,
        JSON.stringify(next)
      )
      setFavoriteIntervals(next)
    } catch {
      showErrorToast(
        "Trade could not remember that favorite timeframe. Check this browser's storage and try again."
      )
    }
  }

  const menu = (
    <DropdownMenuContent align="end">
      {CHART_INTERVALS.map((option) => {
        const favorite = favoriteIntervals.includes(option)
        return (
          <div key={option} className="flex items-center gap-0.5">
            <DropdownMenuCheckboxItem
              checked={option === value}
              className="min-w-0 flex-1"
              onCheckedChange={(checked) => {
                if (checked) onChange(option)
              }}
            >
              {option}
            </DropdownMenuCheckboxItem>
            <Tooltip>
              <TooltipTrigger asChild>
                <DropdownMenuItem
                  aria-label={`${favorite ? "Remove" : "Add"} ${option} ${favorite ? "from" : "to"} favorite timeframes`}
                  className="size-7 shrink-0 justify-center p-0"
                  onSelect={(event) => {
                    event.preventDefault()
                    toggleFavorite(option)
                  }}
                >
                  <StarIcon
                    className={
                      favorite
                        ? "fill-current text-amber-500 dark:text-amber-400"
                        : ""
                    }
                  />
                </DropdownMenuItem>
              </TooltipTrigger>
              <TooltipContent>
                {favorite ? "Remove from favorites" : "Add to favorites"}
              </TooltipContent>
            </Tooltip>
          </div>
        )
      })}
    </DropdownMenuContent>
  )

  if (phone) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            aria-label={`Candle interval, ${value}`}
            className="h-8 shrink-0 px-3 font-medium"
          >
            {value}
          </Button>
        </DropdownMenuTrigger>
        {menu}
      </DropdownMenu>
    )
  }

  return (
    <Tabs
      value={value}
      onValueChange={(next) => onChange(next as ChartInterval)}
      className="gap-0"
    >
      {/* The pill tabs' look: a grey track with the chosen timeframe on a
          white pill, and the arrow inside the same track (Tyler, 8 Nov 2026:
          "change the timeframe ui to this"). The one control in this header
          row with a background; the rest stay bare (31 Oct 2026). */}
      <div className="inline-flex h-8 w-fit items-center rounded-lg bg-muted/60 p-0.5 text-muted-foreground">
        <TabsList
          aria-label="Candle intervals"
          // The track is the box around it, so the arrow sits inside it too.
          className="h-7 rounded-none bg-transparent p-0"
        >
          {headerIntervals.map((option) => (
            <TabsTrigger
              key={option}
              value={option}
              aria-label={`Show ${option} candles`}
              className={cn(option === value ? undefined : "hidden md:inline-flex")}
            >
              {option}
            </TabsTrigger>
          ))}
        </TabsList>
        <DropdownMenu>
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Candle interval"
                  className="rounded-md hover:bg-background/70"
                >
                  <ChevronDownIcon className="size-3.5" />
                </Button>
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent>Choose timeframe</TooltipContent>
          </Tooltip>
          {menu}
        </DropdownMenu>
      </div>
    </Tabs>
  )
}

/**
 * First-paint bars carried by the route's opening answer. `pending: true`
 * means the exchange half of that answer is still streaming in: the slice it
 * names is on its way, so the panel waits for it instead of asking the
 * server a second time for the same candles.
 */
type InitialChart = {
  key: string
  interval: CandleInterval
  candles: CandleBar[]
  error: string | null
  pending: boolean
} | null

/**
 * Where a chart's older bars came from, for the header line.
 *
 * `source` is the printed name of the history source when bars older than
 * the venue's own are on screen, and null when the whole chart is the
 * venue's. `failed` means the store could not be filled; the venue's bars
 * stay drawn and `retry` asks again.
 */
export type OlderBarsStatus = {
  /** The market-and-interval this is about, so a stale report is ignored. */
  key: string
  source: string | null
  volumeNote: string | null
  /**
   * One sentence naming whose history is drawn, on a venue that has to say
   * so. Null on every venue whose own candles these are, so their charts
   * read exactly as they always did.
   */
  borrowedNote: string | null
  failed: boolean
  retry: () => void
}

/**
 * The middle of the middle panel: the picked market's price history.
 *
 * This panel owns the fetching and the honest states; `PriceChart` under it
 * only ever sees candles. Data arrives per market-and-interval, and a stale
 * answer — one that lands after another market was picked — is dropped on the
 * floor rather than drawn over the wrong chart.
 */
/** Whether this market's exchange fills every order as a swap (Solana). */
function ordersAreSwaps(marketKey: string): boolean {
  const ref = parseMarketKey(marketKey)
  return ref
    ? protocolDescription(ref.protocol).capabilities.ordersAreSwaps
    : false
}

const NO_RULES_SLOTS: readonly HTMLElement[] = []

export function ChartPanel({
  selectedKey,
  interval,
  initialChartView,
  initialNarrowChartView,
  initialChart,
  chartToolbarPosition,
  onChartToolbarPositionChange,
  initialDrawings,
  onDrawingAlertChange,
  lineAlertsPaused = false,
  onResumeLineAlerts,
  onExtendPreference,
  onBufferPreference,
  onAlertPreference,
  selectDrawing = null,
  onDrawingSelected,
  initialQuickOrder,
  priceAlerts = NO_PRICE_ALERTS,
  onCreatePriceAlert = IGNORE_PRICE_ALERT,
  onMovePriceAlert = IGNORE_PRICE_ALERT,
  onDeletePriceAlert = IGNORE_PRICE_ALERT,
  recentOrderScope = null,
  options,
  tradingRules,
  indicators,
  savedTrendLines,
  market,
  trading,
  free,
  equity,
  equityOfWallet,
  shownTrade,
  onClearShownTrade = () => {},
  addTo,
  onAddOpened,
  onOlderBars,
  cornerControl,
  rulesSlots = NO_RULES_SLOTS,
  rulesCard = false,
  onEditRule,
  onSwitchRuleOn,
}: {
  selectedKey: string | null
  /**
   * What the chart shows. A week or a month is fetched and streamed as day
   * bars and grouped here, so everything that fetches, refreshes or places
   * orders reads `barInterval` below instead.
   */
  interval: ChartInterval
  /**
   * The zoom and scroll this account left the chart at, from the route's
   * loader — so the first chart drawn is already at it.
   */
  initialChartView: ChartView | null
  /**
   * The same under 1280px, kept apart so a phone never opens at the wide
   * screen's zoom. Null opens it at `NARROW_START_VIEW`.
   */
  initialNarrowChartView: ChartView | null
  /** First-paint bars that arrived with the route's opening answer. */
  initialChart: InitialChart
  /** The drawing rail position restored with the current workspace layout. */
  chartToolbarPosition?: ChartToolbarPosition | null
  /** Saves the drawing rail into the current and selected named layout. */
  onChartToolbarPositionChange?: (position: ChartToolbarPosition | null) => void
  /** Saved lines for the remembered market, from that same answer. */
  initialDrawings: {
    marketKey: string | null
    rows: Drawing[]
    error: string | null
  }
  /** Told after a drawn line's alert is switched on or off and saved. */
  onDrawingAlertChange?: () => void
  /** The master switch in the left ⋮ is off, which the line's window says. */
  lineAlertsPaused?: boolean
  /** The Line alerts switch in that window: every line is watched again. */
  onResumeLineAlerts?: () => void
  /** The Continuous line switch was flipped: remember it for the next line. */
  onExtendPreference?: (on: boolean) => void
  /** A break buffer saved on one line: remember it for the next line. */
  onBufferPreference?: (buffer: number | null) => void
  onAlertPreference?: (on: boolean) => void
  /**
   * A line to pick out once its market's drawings have arrived, from a row in
   * the Alerts panel. Answered with `onDrawingSelected` once done.
   */
  selectDrawing?: { marketKey: string; id: string } | null
  onDrawingSelected?: () => void
  /**
   * How the right-click order window was last set up, from the same loader.
   * The window opens on a click, so anything read after it is on screen would
   * arrive too late to be any use to somebody already typing.
   */
  initialQuickOrder: QuickOrderPrefs
  /** One shared list behind the chart and the left-side Alerts panel. */
  priceAlerts?: readonly PriceAlert[]
  onCreatePriceAlert?: (input: {
    marketKey: string
    price: number
    currentPrice: number
  }) => void
  onMovePriceAlert?: (input: {
    id: string
    price: number
    currentPrice: number
  }) => void
  onDeletePriceAlert?: (id: string) => void
  /** The signed-in account used to keep this browser's recent kinds separate. */
  recentOrderScope?: string | null
  /** Which supporting parts of the chart are visible. */
  options: ChartOptions
  /**
   * The person's own rules, checked before a real-money entry leaves. A broken
   * rule or an unticked note opens one window: notes to tick, a warning to
   * confirm, or, for a rule set to Block, a refusal with only Go back.
   */
  tradingRules: TradingRules
  /** Which indicators are on and what each is set to, owned by the workspace. */
  indicators: IndicatorSettings
  /** Trend lines as last saved, which is what the server draws them from. */
  savedTrendLines?: IndicatorState
  /** The market on screen, for the rules an order has to obey. */
  market: MarketRow | null
  /**
   * Trading, practice and real together. Always present; it is
   * `trading.wallet` that is null when no wallet has been picked to trade
   * with (or the picked live wallet has no key).
   */
  trading: Trading
  /** Cash free to put behind a trade, from the account's own figures. */
  free: number
  /** What the account is worth — the pot a DCA ladder's shares are cut from. */
  equity: number
  /** The account value for a placed ladder that belongs to another wallet. */
  equityOfWallet?: (walletId: string) => number | null
  /**
   * The finished trade picked in the Journal, drawn over the candles. Null
   * whenever nothing is picked, and ignored when it belongs to another market.
   */
  shownTrade: LiveTrade | null
  /** Clears the Journal selection when its trade is removed from an arrow. */
  onClearShownTrade?: () => void
  /**
   * A position whose row asked to buy more of it.
   *
   * The workspace holds it back until the chart and the traded wallet are both
   * that row's, so by the time it arrives here there is nothing left to check:
   * the order window opens over today's price, on this market, for this
   * wallet. Null the rest of the time.
   */
  addTo: TradePosition | null
  /** Taken; the workspace lets go of the request so it cannot fire twice. */
  onAddOpened: () => void
  /** Where the older bars came from, for the header line beside the timeframe. */
  onOlderBars?: (status: OlderBarsStatus) => void
  /** A chart action pinned inside the plot, immediately left of the price axis. */
  cornerControl?: React.ReactNode
  /**
   * Every Rules block on screen, on the exchange's page and on the market's,
   * each drawn into. Empty while no Rules block shows, and the box is then not
   * drawn at all (Tyler, 15 Oct 2026: "dont need to see this when
   * collapsed"). The check before an entry still runs.
   */
  rulesSlots?: readonly HTMLElement[]
  /**
   * Sums the rules up in a card over the chart, for when the left panel and
   * its Rules box are shut on a wide screen.
   */
  rulesCard?: boolean
  /** The Rules box's cog: opens that rule's settings window. */
  onEditRule?: (ruleId: string) => void
  /** The Rules block's switches, shown while every rule is off. */
  onSwitchRuleOn?: (ruleId: string) => void
}) {
  const wide = useWideScreen()
  const barInterval = chartSourceInterval(interval)
  const groupedAs = isGroupedChartInterval(interval) ? interval : null
  // Only ever written from the fetch's callbacks. "Loading" is not stored:
  // an answer whose key does not match what is wanted right now IS the
  // loading state, so it cannot drift out of step with reality.
  const [answer, setAnswer] = React.useState<{
    /** Which market-and-interval these candles belong to. */
    key: string
    candles: CandleBar[]
    error: string | null
  } | null>(() => {
    const wanted = selectedKey ? `${selectedKey}@${barInterval}` : null
    // A pending marker carries no bars yet; null here is the loading state
    // the panel shows until the streamed slice lands.
    return wanted && initialChart?.key === wanted && !initialChart.pending
      ? {
          key: wanted,
          candles: initialChart.candles,
          error: initialChart.error,
        }
      : null
  })
  // Bumped by the retry button; the fetch effect depends on it.
  const [attempt, setAttempt] = React.useState(0)
  const [olderBars, setOlderBars] = React.useState<OlderBarsStatus | null>(null)
  const [orbAnswer, setOrbAnswer] = React.useState<{
    key: string
    candles: CandleBar[]
    error: string | null
  } | null>(null)
  const [orbAttempt, setOrbAttempt] = React.useState(0)
  const hasStartedCandleLoad = React.useRef(false)
  const handledInitialChart = React.useRef(false)
  // Whether the state initialiser above already put the carried bars on
  // screen. False when the opening slice streams in after the first render —
  // the fetch effect then draws it, which the initialiser can never redo.
  const adoptedAtMount = React.useRef(
    selectedKey !== null &&
      initialChart?.key === `${selectedKey}@${barInterval}` &&
      initialChart?.pending === false
  )

  // The bars fetched, under the timeframe they were fetched in. A week chart
  // and a day chart of one market share these, so moving between them asks
  // for nothing. `shownKey` is what is drawn, which tells the price chart a
  // week chart is a new chart and not more of the day one.
  const wanted = selectedKey ? `${selectedKey}@${barInterval}` : null
  const shownKey = selectedKey ? `${selectedKey}@${interval}` : null
  const needsOrbSource =
    indicators.orb?.on === true &&
    intervalMs(interval) > intervalMs(ORB_SOURCE_INTERVAL)
  const orbWanted =
    selectedKey && needsOrbSource
      ? `${selectedKey}@${ORB_SOURCE_INTERVAL}`
      : null

  // The working bar, streamed — but not through this component. The chart
  // subscribes with this and applies each tick to its last candle itself.
  // Holding the bar in state here re-rendered this whole panel, and every
  // layer drawn over the chart, on every tick of the price.
  //
  // On a week or month chart the stream is today's day bar, folded into the
  // forming week or month with the days before it that are already loaded.
  const fetchedBars = React.useRef<CandleBar[]>([])
  const liveBars = React.useCallback(
    (onBar: (bar: CandleBar) => void) =>
      watchLiveCandle(
        selectedKey,
        barInterval,
        groupedAs
          ? (today) =>
              onBar(groupLiveBar(fetchedBars.current, today, groupedAs))
          : onBar
      ),
    [selectedKey, barInterval, groupedAs]
  )

  // The feed came back after a gap: the working bar alone cannot patch a
  // hole in history, so the snapshot is refetched.
  useLiveCatchUp(() => {
    setAttempt((count) => count + 1)
    if (needsOrbSource) setOrbAttempt((count) => count + 1)
  })

  // The lines drawn on this market. They belong to the market, not to the
  // timeframe, so switching between 4h and 1d leaves them where they are.
  const paint = useChartDrawings(
    selectedKey,
    initialDrawings,
    onDrawingAlertChange,
    options.lineAlertBuffer,
    onBufferPreference,
    options.lineAlertsOn,
    onAlertPreference
  )
  const setPaintTool = paint.setTool
  const createPaintDrawing = paint.create
  const setSelectedDrawing = paint.setSelectedId

  // A row in the Alerts panel names a line on another market. The market is
  // opened first, and the line is picked out here once its drawings have
  // actually arrived, rather than the moment the market was asked for.
  const paintDrawings = paint.drawings
  React.useEffect(() => {
    if (!selectDrawing || selectDrawing.marketKey !== selectedKey) return
    if (!paintDrawings.some((drawing) => drawing.id === selectDrawing.id))
      return
    setSelectedDrawing(selectDrawing.id)
    onDrawingSelected?.()
  }, [
    selectDrawing,
    selectedKey,
    paintDrawings,
    setSelectedDrawing,
    onDrawingSelected,
  ])
  const clearPaintDrawings = paint.clearAll
  const paintTool = options.drawings ? paint.tool : null

  // The line's window opening reads this market's lines again, and the
  // account's line alerts with them, so a fire the engine wrote and the
  // master switch in the left ⋮ are both current the moment the window shows.
  const refreshPaint = paint.refresh
  const onAlertOpen = React.useCallback(() => {
    refreshPaint()
    onDrawingAlertChange?.()
  }, [refreshPaint, onDrawingAlertChange])

  // The lines the Trend lines indicator draws. The server keeps them, so this
  // only asks for them. A switch or a color changes the chart at once.
  const trendLines = useTrendLines({
    marketKey: selectedKey as MarketKey | null,
    interval,
    saved: savedTrendLines,
    closes: attempt,
    onKept: paint.adopt,
  })
  const trendLineState = indicators[TREND_LINES]
  const trendLineSettings = React.useMemo(() => {
    if (!trendLineState?.on) return null
    const read = readTrendLineSettings(trendLineState.params)
    return read.intervals.includes(interval) ? read : null
  }, [trendLineState, interval])

  // Hiding drawings also puts down the active tool and lets go of the picked
  // line. The drawings themselves stay loaded and saved, ready to be shown
  // again in the same positions.
  React.useEffect(() => {
    if (options.drawings) return
    setPaintTool(null)
    setSelectedDrawing(null)
  }, [options.drawings, setPaintTool, setSelectedDrawing])

  // The zoom and scroll, which belong to neither: one view, carried onto
  // whatever market and timeframe you open next. A screen under 1280px keeps
  // its own, so the candles fill a phone instead of sitting at the wide
  // screen's zoom (Tyler, 13 Nov 2026).
  const wideChartView = useRememberedChartView(
    initialChartView,
    saveRememberedChartView
  )
  const narrowChartView = useRememberedChartView(
    initialNarrowChartView ?? NARROW_START_VIEW,
    saveNarrowChartView
  )
  const chartView = wide ? wideChartView : narrowChartView

  // How the order window is set up, held here rather than inside the window —
  // the window is thrown away and rebuilt on every right-click, so it has
  // nowhere to keep anything. Written down as well, best-effort: a failed
  // write only loses the memory, and a toast about it would interrupt somebody
  // who has just placed an order and is watching for it to land.
  const [quickPrefs, setQuickPrefs] = React.useState(initialQuickOrder)
  const rememberQuickOrder = React.useCallback((next: QuickOrderPrefs) => {
    setQuickPrefs(next)
    saveQuickOrderPrefs(next).catch(() => {})
  }, [])
  const [recentOrderTypes, setRecentOrderTypes] = React.useState(() =>
    recentOrderScope ? loadRecentOrderTypes(recentOrderScope) : []
  )
  const recentOrderTypesRef = React.useRef(recentOrderTypes)
  const rememberRecentOrderType = React.useCallback(
    (orderType: RecentOrderType) => {
      const next = withRecentOrderType(recentOrderTypesRef.current, orderType)
      recentOrderTypesRef.current = next
      setRecentOrderTypes(next)
      if (recentOrderScope) saveRecentOrderTypes(recentOrderScope, next)
    },
    [recentOrderScope]
  )

  // Right-clicking the chart: the menu that opens under the pointer, and the
  // order window one of its rows opens at the same spot.
  const [menu, setMenu] = React.useState<ChartMenuState | null>(null)
  const [quick, setQuick] = React.useState<QuickOrderState | null>(null)
  // Exit from the same menu opens a small chart window because that
  // exit may sell only part of a position. Stop loss saves at once.
  const [takeProfit, setTakeProfit] =
    React.useState<ChartTakeProfitState | null>(null)
  // The DCA window, its live preview lines, and the settings window of a placed
  // ladder — the smart-order half of the same right-click.
  const [smart, setSmart] = React.useState<SmartOrderState | null>(null)
  const [preview, setPreview] = React.useState<DcaPreview | null>(null)
  const [ladderSettingsFor, setLadderSettingsFor] =
    React.useState<SmartLadder | null>(null)
  const [ladderSettingsAnchor, setLadderSettingsAnchor] =
    React.useState<Element | null>(null)
  // The grid's half of the same right-click: its window, its preview lines,
  // and the two things a placed grid can be asked to do.
  const [grid, setGrid] = React.useState<GridOrderState | null>(null)
  const [gridPreview, setGridPreview] = React.useState<GridPreview | null>(null)
  const [settingsFor, setSettingsFor] = React.useState<SmartGrid | null>(null)
  const [settingsAnchor, setSettingsAnchor] =
    React.useState<HTMLElement | null>(null)
  // An entry that broke one of the person's own trading rules and is waiting
  // for "anyway" or "Go back" in the warning window. Real money only.
  const [pendingEntry, setPendingEntry] = React.useState<PendingEntry | null>(
    null
  )
  // When this coin was opened on this page — the clock behind the "time on
  // this chart" rule. Written from an effect keyed on the coin, so it restarts
  // on every change of coin and on a reload, and a render never reads a clock.
  const chartOpenedAtRef = React.useRef(0)
  React.useEffect(() => {
    chartOpenedAtRef.current = Date.now()
  }, [selectedKey])
  // The position whose × on the Entry line was pressed. Closing costs real
  // money, so it opens the same dropdown the Positions table opens: how much to
  // sell, and whether it goes at market or rests as a limit that follows the
  // price. The × used to raise a yes-or-no question that always sold all of
  // it at market (Tyler, 3 Oct 2026).
  const {
    shown: closing,
    show: showClosing,
    viewRef: closingRef,
  } = useDropdownAt<string>()
  const askToClose = React.useCallback(
    (position: TradePosition, button: Element) =>
      showClosing(position.id, button),
    [showClosing]
  )
  const [arrowMenu, setArrowMenu] = React.useState<
    (ChartArrowMenuState & { history: RemovableTradeHistory }) | null
  >(null)
  const [reverseGridFor, setReverseGridFor] = React.useState<SmartGrid | null>(
    null
  )
  const [cancelGridFor, setCancelGridFor] = React.useState<SmartGrid | null>(
    null
  )
  // A ladder that has started asks before its remaining buys are called off.
  // An empty ladder can go at once because it holds nothing.
  const [cancelFor, setCancelFor] = React.useState<SmartLadder | null>(null)
  // The waiting order and chart cog that opened its settings window.
  const [editing, setEditing] = React.useState<TradeOrder | null>(null)
  const [editingAnchor, setEditingAnchor] = React.useState<Element | null>(null)
  const plotRef = React.useRef<HTMLDivElement | null>(null)
  const surfaceRef = React.useRef<ChartSurface | null>(null)
  const readSurface = React.useCallback((next: ChartSurface) => {
    surfaceRef.current = next
  }, [])

  // An order window belongs to the market it was opened on. Switching markets
  // — from a row in the table below, say — would otherwise leave it holding a
  // price from the market it just left, and placing that order against the new
  // one. Adjusted during the render that brings the change in, the same way
  // the paint tools drop a half-drawn line: React re-runs the render
  // immediately without painting in between, so no frame shows the stale
  // window.
  const [lastMarket, setLastMarket] = React.useState(selectedKey)
  if (selectedKey !== lastMarket) {
    setLastMarket(selectedKey)
    setPendingEntry(null)
    setMenu(null)
    setArrowMenu(null)
    setQuick(null)
    setTakeProfit(null)
    setSmart(null)
    setPreview(null)
    setLadderSettingsFor(null)
    setLadderSettingsAnchor(null)
    setGrid(null)
    setGridPreview(null)
    setSettingsFor(null)
    setSettingsAnchor(null)
    setCancelFor(null)
    setEditing(null)
    setEditingAnchor(null)
  }

  /**
   * The newest order this browser can see on this coin and wallet — the seed
   * for the "time since the last order" rule after a reload, when the memory
   * in `rememberLastOrder` is empty. Fills, the trades made of fills, resting
   * orders and watched levels all count; the newest wins.
   */
  const seenLastOrderAt = React.useMemo(() => {
    const walletId = trading.wallet?.id
    if (!market || !walletId) return null
    let newest: number | null = null
    const see = (at: number) => {
      if (newest === null || at > newest) newest = at
    }
    for (const trade of trading.trades) {
      if (trade.walletId === walletId && trade.marketKey === market.key)
        see(trade.closedAt)
    }
    for (const fill of trading.fills) {
      if (fill.walletId === walletId && fill.marketKey === market.key)
        see(fill.at)
    }
    for (const order of [...trading.orders, ...trading.watchOrders]) {
      if (order.walletId === walletId && order.marketKey === market.key)
        see(order.createdAt)
    }
    return newest
  }, [
    market,
    trading.wallet?.id,
    trading.trades,
    trading.fills,
    trading.orders,
    trading.watchOrders,
  ])

  // Real money with at least one rule on — the only time an entry is checked.
  const rulesApply =
    trading.wallet?.kind === "live" && anyTradingRuleOn(tradingRules)

  // The candles the switched-on EMA conditions read, for this coin. Nothing
  // is read on a practice wallet or with every rule off.
  const ruleCandleNeeds = React.useMemo(
    () => emaCandleNeeds(tradingRules),
    [tradingRules]
  )
  const ruleCandles = useRuleCandles(
    rulesApply ? (market?.key ?? null) : null,
    ruleCandleNeeds
  )

  // The candles on screen right now: an answer whose tag does not match what
  // is wanted belongs to a market that was switched away from, and is not one.
  //
  // A chart this browser has already drawn stands in until the fresh answer
  // lands — same render as the click, no shimmer, no settle wait. The live
  // feed keeps the forming bar moving either way, so the hand-off from
  // remembered bars to fresh ones is invisible.
  const fetched = React.useMemo(() => {
    if (answer && answer.key === wanted) return answer
    const remembered = wanted ? drawnCharts.get(wanted) : undefined
    return remembered
      ? { key: wanted as string, candles: remembered, error: null }
      : null
  }, [answer, wanted])
  useEffectBeforePaint(() => {
    fetchedBars.current = fetched?.candles ?? []
  }, [fetched])
  const current = React.useMemo(
    () =>
      fetched && shownKey
        ? {
            key: shownKey,
            candles: groupedAs
              ? groupCandles(fetched.candles, groupedAs)
              : fetched.candles,
            error: fetched.error,
          }
        : null,
    [fetched, shownKey, groupedAs]
  )

  // VWAP has candles of its own, which the indicator and a rule share.
  const vwapRules = React.useMemo(
    () => (rulesApply ? vwapRuleLines(tradingRules) : []),
    [rulesApply, tradingRules]
  )
  const vwap = useChartVwap({
    marketKey: selectedKey,
    interval,
    state: indicators[VWAP],
    ruleLines: vwapRules,
    candles: current?.candles ?? NO_CANDLES,
    drawings: paint.drawings,
  })
  const vwapFacts = vwap.facts

  /**
   * What the rule conditions read, straight off what is on screen: the lines
   * drawn on this coin, the price, how long the coin has been open, the last
   * order on it, the running grids and open positions this page holds for
   * this exchange, and the EMA candles. For a held trade the counts leave out
   * the trade itself.
   */
  const ruleFacts = React.useCallback(
    (price: number | null, now: number, held: RuleHolding | null): RuleFacts => {
      const walletId = held?.walletId ?? trading.wallet?.id ?? null
      // Every real-money grid still running on this exchange, whichever
      // wallet it is on: the answers this page reads hold only this exchange.
      const liveGrids = trading.grids.filter(
        (one) =>
          one.status === "active" && trading.liveWalletIds.has(one.walletId)
      )
      const livePositions = trading.positions.filter(
        (one) => one.szi !== 0 && trading.liveWalletIds.has(one.walletId)
      )
      const less = (count: number, self: boolean | undefined) =>
        Math.max(0, count - (self ? 1 : 0))
      return {
        moment: held ? "holding" : "entry",
        price,
        drawings: paint.drawings,
        onChartForMs: now - chartOpenedAtRef.current,
        lastOrderAt: market ? lastOrderAt(market.key, seenLastOrderAt) : null,
        gridsOnExchange: less(liveGrids.length, held?.grid),
        gridsInWallet: less(
          liveGrids.filter((one) => one.walletId === walletId).length,
          held?.grid
        ),
        gridsOnCoin: less(
          liveGrids.filter((one) => one.marketKey === market?.key).length,
          held?.grid
        ),
        positionsOnExchange: less(livePositions.length, held?.position),
        candles: ruleCandles,
        vwap: vwapFacts,
        now,
      }
    },
    [
      market,
      paint.drawings,
      seenLastOrderAt,
      ruleCandles,
      vwapFacts,
      trading.wallet?.id,
      trading.grids,
      trading.positions,
      trading.liveWalletIds,
    ]
  )

  /**
   * What holds an entry placed right now back: the rules it runs into, and
   * the notes of every rule that covers it, each of which must be ticked.
   * Null sends it straight out.
   */
  const heldBack = React.useCallback(
    (
      entry: RuleEntry
    ): Pick<PendingEntry, "marketKey" | "results" | "notes"> | null => {
      if (!rulesApply || !market) return null
      const results = checkTradingRules(
        tradingRules,
        entry,
        ruleFacts(liveMarkOf(market.key) ?? market.price, Date.now(), null)
      )
      const notes = notesToTick(tradingRules, entry)
      const ticked = noteTicksOf(market.key)
      if (results.length === 0 && notes.every((note) => ticked.has(note.key))) {
        return null
      }
      return { marketKey: market.key, results, notes }
    },
    [rulesApply, market, tradingRules, ruleFacts]
  )

  /**
   * The real-money trades already held on the coin on screen: each running
   * grid, each running DCA ladder, and each position that belongs to
   * neither, judged by the rules that cover that kind of entry.
   */
  // Why the Rules box and the chart card check nothing, or null when they do.
  const rulesIdleNote =
    trading.wallet?.kind === "live"
      ? null
      : "Rules only check trades in a real-money wallet."
  const ruleHoldings = React.useMemo((): RuleHolding[] => {
    if (!rulesApply || !market) return []
    const coin = market.symbol
    const named = (walletId: string) => trading.walletNames.get(walletId) ?? null
    const live = (walletId: string) => trading.liveWalletIds.has(walletId)
    const positionOn = (walletId: string) =>
      trading.positions.find(
        (one) =>
          one.walletId === walletId && one.marketKey === market.key && one.szi !== 0
      ) ?? null
    const held: RuleHolding[] = []
    const covered = new Set<string>()
    for (const grid of trading.grids) {
      if (grid.marketKey !== market.key || grid.status !== "active") continue
      if (!live(grid.walletId)) continue
      covered.add(grid.walletId)
      held.push({
        id: grid.id,
        coin,
        kind: "grid",
        wallet: named(grid.walletId),
        entry: { place: "grid", side: entrySide(grid.plan.direction) },
        walletId: grid.walletId,
        grid: true,
        position: positionOn(grid.walletId) !== null,
      })
    }
    for (const ladder of trading.ladders) {
      if (ladder.marketKey !== market.key || ladder.status !== "active") continue
      if (!live(ladder.walletId) || covered.has(ladder.walletId)) continue
      covered.add(ladder.walletId)
      held.push({
        id: ladder.id,
        coin,
        kind: "DCA ladder",
        wallet: named(ladder.walletId),
        entry: { place: "dca", side: "buy" },
        walletId: ladder.walletId,
        grid: false,
        position: positionOn(ladder.walletId) !== null,
      })
    }
    for (const position of trading.positions) {
      if (position.marketKey !== market.key || position.szi === 0) continue
      if (!live(position.walletId) || covered.has(position.walletId)) continue
      held.push({
        id: position.id,
        coin,
        kind: position.szi > 0 ? "long" : "short",
        wallet: named(position.walletId),
        entry: { place: "order", side: position.szi > 0 ? "buy" : "sell" },
        walletId: position.walletId,
        grid: false,
        position: true,
      })
    }
    return held
  }, [
    rulesApply,
    market,
    trading.grids,
    trading.ladders,
    trading.positions,
    trading.walletNames,
    trading.liveWalletIds,
  ])
  /**
   * The position the open order window is adding to, resolved against the live
   * list on every render rather than held as a copy.
   *
   * A position that closes while its window is open — its own stop firing, say
   * — takes the window with it. Leaving it up would mean a window headed
   * "Adding to $500 long" over nothing, whose leverage line and whose whole
   * reason for being open had stopped being true.
   */
  const addingTo =
    quick?.addingToId === undefined
      ? null
      : (trading.positions.find((one) => one.id === quick.addingToId) ?? null)
  // The position it was adding to has closed under it — see `addingTo`.
  // Adjusted during the render that fact arrives in, the way the market switch
  // above drops a stale window, so no frame shows a window headed "Adding to
  // $500 long" over a position that is gone.
  if (quick?.addingToId !== undefined && addingTo === null) {
    setQuick(null)
  }

  /**
   * Opening the order window from a position's row.
   *
   * Which market and which wallet was all settled before `addTo` arrived, so
   * the only thing left is where today's price sits on screen. `yOf` is the
   * exact inverse of the `priceAt` a right-click uses, measured off the same
   * box, so the window lands on the price line rather than near it. A chart
   * whose scale is not drawn yet puts it in the middle rather than refusing to
   * open at all.
   *
   * **An effect, not a render-time adjustment**, and the two lines that read
   * the chart's laid-out box are why: a box and a price scale can only be
   * measured after the browser has laid the chart out, which is the one thing a
   * render is not allowed to look at. Everything else about this window is
   * decided during the render, right above.
   */
  React.useEffect(() => {
    if (!addTo || !market) return
    onAddOpened()
    const px = liveMarkOf(market.key) ?? market.price
    const box = plotRef.current?.getBoundingClientRect()
    const y = surfaceRef.current?.yOf(px) ?? null
    /* eslint-disable react-hooks/set-state-in-effect -- the window's place on
       screen is measured off the laid-out chart, which a render may not read. */
    setMenu(null)
    setQuick({
      side: addTo.szi > 0 ? "buy" : "sell",
      px,
      x: box ? box.left + box.width / 2 : window.innerWidth / 2,
      y: (box?.top ?? 0) + (y ?? (box?.height ?? window.innerHeight) / 2),
      addingToId: addTo.id,
    })
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [addTo, market, onAddOpened])

  const openMenu = React.useCallback(
    (point: { clientX: number; clientY: number }) => {
      // A tool in hand is drawing, not trading. Right-click puts it down in the
      // handler below, and a touch long-press has no order menu to offer.
      if (paintTool || !market) return false
      const surface = surfaceRef.current
      const box = plotRef.current?.getBoundingClientRect()
      if (!surface || !box) return false
      const price = surface.priceAt(point.clientY - box.top)
      if (price === null || price <= 0) return false
      // Asked for the moment the menu opens, so by the time a preset is picked
      // the base the ladder hangs from and both windows' saved settings are
      // usually already in hand.
      if (trading.wallet) {
        prefetchLadderBase(market.key)
        prefetchSmartPrefs()
      }
      setQuick(null)
      setSmart(null)
      setMenu({ price, x: point.clientX, y: point.clientY })
      return true
    },
    [paintTool, market, trading.wallet]
  )
  const longPress = useLongPress(openMenu)

  // The orders a smart order is running — a ladder's rungs and sells, a grid's
  // levels and sells — are drawn by their own layer with their own labels and
  // rules, so the plain order lines must not draw them a second time (or offer
  // to drag them).
  //
  // Walked through `forEachPlanOrderId` rather than reaching into the rungs
  // here, so a kind that is added later cannot be left out of this set by
  // accident. It was: the grid's levels were drawn twice, a green label from
  // the grid layer sitting on top of a grey one from the plain order lines,
  // and the doubled pills read as some second thing at the same price.
  const smartOrderIds = React.useMemo(() => {
    const ids = new Set<string>()
    for (const order of trading.smartOrders) {
      // Watched entries use the plain order layer when the exchange row arrives.
      if (order.kind === "watch") continue
      forEachPlanOrderId(order.kind, order.plan, (orderId) => {
        ids.add(orderId)
      })
    }
    return ids
  }, [trading.smartOrders])
  // A grid draws its own STOP LOSS line and drags it, so the plain bracket
  // line must not draw a second one at the same price — that is a red pill
  // behind a red pill, and it reads as some other thing at the same level.
  //
  // Only the stop. A grid never writes an exit onto the position, so one
  // that is there was put there by hand and still belongs to the plain lines.
  const gridStops = React.useMemo(
    () =>
      new Set(trading.grids.map((one) => `${one.walletId}:${one.marketKey}`)),
    [trading.grids]
  )
  // Where the exchange's own copy of each grid's stop is resting, so the plain
  // order lines can drop it. See `gridStopLegPrices`.
  const gridStopPrices = React.useMemo(
    () => gridStopLegPrices(trading.grids, trading.positions),
    [trading.grids, trading.positions]
  )
  const linePositions = React.useMemo(
    () =>
      trading.positions.map((one) =>
        gridStops.has(`${one.walletId}:${one.marketKey}`)
          ? { ...one, slPx: null }
          : one
      ),
    [trading.positions, gridStops]
  )
  // The position the menu's "Exit" row would add a target to. Keep the
  // shortcut until all three places are used. The active wallet's comes first,
  // so when two wallets both hold the coin the row acts on the one being traded.
  const targetablePosition = React.useMemo(() => {
    const held = trading.positions.filter(
      (one) => one.marketKey === selectedKey && one.targets.length < 3
    )
    return (
      held.find((one) => one.walletId === trading.wallet?.id) ?? held[0] ?? null
    )
  }, [trading.positions, trading.wallet?.id, selectedKey])
  const bareStop = React.useMemo(() => {
    const held = trading.positions.filter(
      (one) => one.marketKey === selectedKey && one.slPx === null
    )
    return (
      held.find((one) => one.walletId === trading.wallet?.id) ?? held[0] ?? null
    )
  }, [trading.positions, trading.wallet?.id, selectedKey])
  // A manual watched order has no position yet, but it still needs the same
  // right-click shortcut while it waits.
  //
  // **Every stopless order the clicked price suits takes the stop**, not only
  // a lone one. The row used to appear for one order and vanish for two, so
  // somebody who had just placed two levels by hand had no way to protect
  // either of them from the chart. Orders on one side share a stop anyway —
  // see `orderStopGroups` — so two of them is no longer an ambiguous question.
  const bareWatchedStops = React.useMemo(
    () =>
      trading.watchOrders.filter(
        (one) =>
          one.walletId === trading.wallet?.id &&
          one.marketKey === selectedKey &&
          !one.reduceOnly &&
          one.slPx === null
      ),
    [trading.watchOrders, trading.wallet?.id, selectedKey]
  )
  const takeProfitPosition = takeProfit
    ? (trading.positions.find((one) => one.id === takeProfit.positionId) ??
      null)
    : null
  const positionStopShortcut =
    menu &&
    bareStop &&
    (bareStop.szi > 0
      ? menu.price < bareStop.entryPx
      : menu.price > bareStop.entryPx)
      ? () => {
          // Draw the position stop from local state now. The wallet save and
          // account refresh continue behind it, through the drag path.
          void trading.dragBrackets(
            bareStop,
            bracketsWithStopAt(bareStop, menu.price)
          )
          setMenu(null)
        }
      : null
  // The same thing for an exit: a waiting order with nowhere to take its
  // profit yet. Tyler asked for this row beside the stop one on 11 Sep 2026,
  // after the stop row learned to cover more than one order.
  const bareWatchedTargets = React.useMemo(
    () =>
      trading.watchOrders.filter(
        (one) =>
          one.walletId === trading.wallet?.id &&
          one.marketKey === selectedKey &&
          !one.reduceOnly &&
          one.tpPx === null
      ),
    [trading.watchOrders, trading.wallet?.id, selectedKey]
  )
  // Which waiting orders a stop at the clicked price would belong to: below
  // what a buy pays, above what a sell pays.
  //
  // **Never both ways from one click.** A price under a buy is also over a
  // sell, so a coin holding both kinds of waiting order would arm a line on
  // two opposite trades at once. The order nearest the click decides which
  // side the row is for.
  const suitedWatches = (
    orders: readonly TradeOrder[],
    losing: boolean
  ): TradeOrder[] => {
    if (!menu) return []
    // A stop also has to be on the losing side of the price the market is at
    // now, or it would get out the instant the order filled — and the chart
    // refuses to draw one there, so the row would save something invisible.
    // An exit has no such limit: reaching it in profit is the whole point.
    const marked = market ? (liveMarkOf(market.key) ?? market.price) : null
    const nowPx = Number.isFinite(marked) ? (marked as number) : null
    const suited = orders.filter((one) => {
      const ahead = (one.side === "buy") === losing
      if (ahead ? menu.price >= one.px : menu.price <= one.px) return false
      if (!losing || nowPx === null) return true
      return one.side === "buy" ? menu.price < nowPx : menu.price > nowPx
    })
    if (suited.length === 0) return []
    const nearest = suited.reduce((best, one) =>
      Math.abs(one.px - menu.price) < Math.abs(best.px - menu.price)
        ? one
        : best
    )
    return suited.filter((one) => one.side === nearest.side)
  }
  const watchedStopTargets = suitedWatches(bareWatchedStops, true)
  const watchedStopShortcut =
    menu && watchedStopTargets.length > 0
      ? () => {
          for (const order of watchedStopTargets) {
            void trading.editOrder(order.walletId, order.id, {
              sz: order.sz,
              leverage: order.leverage,
              tpPx: order.tpPx,
              slPx: menu.price,
            })
          }
          setMenu(null)
        }
      : null
  const watchedExitTargets = suitedWatches(bareWatchedTargets, false)
  const watchedExitShortcut =
    menu && watchedExitTargets.length > 0
      ? () => {
          for (const order of watchedExitTargets) {
            void trading.editOrder(order.walletId, order.id, {
              sz: order.sz,
              leverage: order.leverage,
              tpPx: menu.price,
              slPx: order.slPx,
            })
          }
          setMenu(null)
        }
      : null
  // Protect coins already held before adding a stop to a waiting entry.
  // The watched order's own line still opens its exact edit window.
  const stopLossShortcut = positionStopShortcut ?? watchedStopShortcut

  /**
   * What each menu row is worth in percent, so the row can say "Exit at +6%"
   * rather than leaving the price to be compared against the axis.
   *
   * Measured from where the trade got in — a position's entry, or the price a
   * waiting order will fill at — which is the same thing the order settings
   * window means by its Exit % and Stop loss % boxes. Signed the way the
   * trade makes money, so a short above its entry reads as a loss.
   */
  const gapFromEntry = (entryPx: number, long: boolean, price: number) =>
    entryPx > 0 ? ((price - entryPx) / entryPx) * (long ? 1 : -1) : null
  /** The waiting order a shortcut would act on first: the one nearest the click. */
  const nearestTo = (orders: readonly TradeOrder[], price: number) =>
    orders.length === 0
      ? null
      : orders.reduce((best, one) =>
          Math.abs(one.px - price) < Math.abs(best.px - price) ? one : best
        )
  const exitGap = !menu
    ? null
    : targetablePosition && menu.price > 0
      ? gapFromEntry(
          targetablePosition.entryPx,
          targetablePosition.szi > 0,
          menu.price
        )
      : (() => {
          const order = nearestTo(watchedExitTargets, menu.price)
          return order
            ? gapFromEntry(order.px, order.side === "buy", menu.price)
            : null
        })()
  const stopGap = !menu
    ? null
    : positionStopShortcut && bareStop
      ? gapFromEntry(bareStop.entryPx, bareStop.szi > 0, menu.price)
      : (() => {
          const order = nearestTo(watchedStopTargets, menu.price)
          return order
            ? gapFromEntry(order.px, order.side === "buy", menu.price)
            : null
        })()
  // The alert is measured from the price the market is at now, because that is
  // what "5% above" means to somebody reading the row.
  const alertNowPx = market ? (liveMarkOf(market.key) ?? market.price) : null
  const alertGap =
    menu && alertNowPx !== null && alertNowPx > 0
      ? (menu.price - alertNowPx) / alertNowPx
      : null

  const looseOrders = React.useMemo(
    () => [
      // The grid's own STOP LOSS line is the only one drawn at that price. The
      // exchange's untriggered leg behind it is dropped, the same way every
      // other order type's protection leg already is — see `isGridStopLeg`.
      ...trading.orders.filter(
        (order) =>
          !smartOrderIds.has(order.id) && !isGridStopLeg(order, gridStopPrices)
      ),
      // A watched price, drawn as the order it stands in for.
      //
      // It is the same thing to whoever set it — a level, a size, and where it
      // gets out — and the difference, that nothing is on the exchange until
      // the price is touched, is not something a line on a chart can show. The
      // × cancels it and the settings pill opens it, exactly as they do for an
      // order, because both go through the same smart-order path underneath.
      // Watched prices, from the one shared list — see `watchOrders` on the
      // hook. Built there so this chart and the Open orders tab can never
      // disagree about what exists.
      ...trading.watchOrders,
      // Orders asked for whose answer has not landed yet, so a press shows on
      // the chart at once instead of a second or two later.
      ...trading.placing,
    ],
    [
      trading.orders,
      trading.placing,
      trading.watchOrders,
      smartOrderIds,
      gridStopPrices,
    ]
  )

  // The open window follows the poll, because the order under it can move: the
  // line can be dragged to another price, and everything the window works out
  // is measured from that price. It is compared by what the window actually
  // reads, so an identical row arriving every four seconds costs nothing.
  //
  // An order that has gone — filled, or cancelled in another tab — leaves the
  // window standing on what it last saw rather than vanishing mid-typing.
  // Pressing Save then says so plainly, which is the server's own answer.
  const polled = editing
    ? (trading.orders.find((one) => one.id === editing.id) ??
      trading.watchOrders.find((one) => one.id === editing.id) ??
      null)
    : null
  if (
    polled &&
    editing &&
    (polled.px !== editing.px ||
      polled.sz !== editing.sz ||
      polled.tpPx !== editing.tpPx ||
      polled.slPx !== editing.slPx)
  ) {
    setEditing(polled)
  }

  /**
   * Dragging a stop or target the ladder was aiming: the drag wins — that is
   * the override rule — but it has to be said out loud that the line stopped
   * following the ladder, or the stillness would look like a bug.
   */
  // Every handler the overlay layers receive is pinned with `useCallback`,
  // because the layers are memoized: a keystroke in an order window re-renders
  // this panel, and handlers minted fresh each render would drag all seven
  // layers through a re-render for a change none of them can see.
  const tradingDragBrackets = trading.dragBrackets
  const tradingLadders = trading.ladders
  const dragBrackets = React.useCallback(
    (
      position: TradePosition,
      brackets: {
        targets: Array<{ px: number; sz: number | null }>
        slPx: number | null
      }
    ) => {
      const { walletId, marketKey } = position
      const ladder = tradingLadders.find(
        (one) => one.walletId === walletId && one.marketKey === marketKey
      )
      if (ladder) {
        const same = (a: number | null, b: number | null) =>
          a === null || b === null
            ? a === b
            : Math.abs(a - b) <= Math.abs(a) * 1e-9
        const tpFollowed =
          ladder.plan.takeProfit !== null &&
          ladder.plan.takeProfit.mode !== "fixed" &&
          ladder.plan.takeProfit.mode !== "prevRung"
        const slFollowed =
          ladder.plan.stopLoss?.mode === "percent" ||
          ladder.plan.stopLoss?.mode === "lastRung"
        if (
          (tpFollowed &&
            !same(brackets.targets[0]?.px ?? null, ladder.plan.aimedTpPx)) ||
          (slFollowed && !same(brackets.slPx, ladder.plan.aimedSlPx))
        ) {
          toast.info(
            "That line is yours now. It no longer follows the ladder's rule."
          )
        }
      }
      void tradingDragBrackets(position, brackets)
    },
    [tradingLadders, tradingDragBrackets]
  )

  const walletNameOf = React.useCallback(
    (walletId: string) => trading.walletNames.get(walletId) ?? "Another wallet",
    [trading.walletNames]
  )
  const tradingMove = trading.move
  const onMoveOrder = React.useCallback(
    (walletId: string, orderId: string, price: number) =>
      void tradingMove(walletId, orderId, price),
    [tradingMove]
  )
  const tradingCancel = trading.cancel
  const onCancelOrder = React.useCallback(
    (order: TradeOrder) => void tradingCancel(order),
    [tradingCancel]
  )
  const tradingEditOrder = trading.editOrder
  const tradingOrders = trading.orders
  const tradingWatchOrders = trading.watchOrders
  const onMoveOrderTarget = React.useCallback(
    (walletId: string, orderId: string, price: number) => {
      const order =
        tradingOrders.find((one) => one.id === orderId) ??
        tradingWatchOrders.find((one) => one.id === orderId)
      if (!order) return
      void tradingEditOrder(walletId, orderId, {
        sz: order.sz,
        leverage: order.leverage,
        tpPx: price,
        slPx: order.slPx,
      })
    },
    [tradingOrders, tradingWatchOrders, tradingEditOrder]
  )
  const sizeDecimals = market?.sizeDecimals ?? null
  const onMoveOrderStop = React.useCallback(
    (walletId: string, orderId: string, price: number) => {
      const order =
        tradingOrders.find((one) => one.id === orderId) ??
        tradingWatchOrders.find((one) => one.id === orderId)
      if (!order || order.slPx === null) return
      void tradingEditOrder(walletId, orderId, {
        // An order sized by risk is worked out again from the new stop; every
        // other order keeps the amount it was given. See `sizeAfterStopDrag`.
        sz: sizeAfterStopDrag({
          riskSized: order.riskSized === true,
          entryPx: order.px,
          fromStopPx: order.slPx,
          toStopPx: price,
          sz: order.sz,
          sizeDecimals,
        }),
        leverage: order.leverage,
        tpPx: order.tpPx,
        slPx: price,
      })
    },
    [tradingOrders, tradingWatchOrders, tradingEditOrder, sizeDecimals]
  )
  /**
   * Two hand-placed orders that both carry a stop are put on one stop price,
   * which is what lets the chart draw them one red line instead of two — see
   * `orderStopGroups`. The amount each order is for is left exactly as it was:
   * this move is nobody's decision, so the only thing it may do is move the
   * stop to the price that loses less.
   *
   * Each order is asked for once. A save the server turns down stays turned
   * down until something else about the order changes, rather than going out
   * again on every repaint.
   */
  const mergedStops = React.useRef(new Map<string, number>())
  const mergedTargets = React.useRef(new Map<string, number>())
  /** The browser's copy of one order, whichever list it is currently in. */
  const chartOrder = React.useCallback(
    (orderId: string) =>
      tradingOrders.find((one) => one.id === orderId) ??
      tradingWatchOrders.find((one) => one.id === orderId) ??
      null,
    [tradingOrders, tradingWatchOrders]
  )
  /**
   * Writes a joined line's price onto the orders under it, or takes that level
   * off them. One function for the stop and the exit, because the difference
   * between the two is only which field the price goes in.
   *
   * An order placed with nothing filled in is the whole point of the write: it
   * has no price of its own to compare, and the line's price is the one it
   * joined.
   */
  const saveOrderLevel = React.useCallback(
    (
      orders: readonly { walletId: string; orderId: string }[],
      level: "sl" | "tp",
      price: number | null,
      /** The prices already asked for, so a repaint does not ask again. */
      asked: React.RefObject<Map<string, number>>
    ) => {
      for (const { walletId, orderId } of orders) {
        if (price !== null && asked.current.get(orderId) === price) continue
        const order = chartOrder(orderId)
        if (!order) continue
        if (price === null) asked.current.delete(orderId)
        else asked.current.set(orderId, price)
        void tradingEditOrder(walletId, orderId, {
          sz: order.sz,
          leverage: order.leverage,
          tpPx: level === "tp" ? price : order.tpPx,
          slPx: level === "sl" ? price : order.slPx,
        })
      }
    },
    [chartOrder, tradingEditOrder]
  )
  const onMergeStops = React.useCallback(
    (merges: readonly StopMerge[]) => {
      for (const merge of merges) {
        saveOrderLevel([merge], "sl", merge.price, mergedStops)
      }
    },
    [saveOrderLevel]
  )
  /**
   * The same save for an order that was placed with no exit of its own, so the
   * green line's profit counts it instead of describing one of two orders.
   */
  const onMergeTargets = React.useCallback(
    (merges: readonly TargetMerge[]) => {
      for (const merge of merges) {
        saveOrderLevel([merge], "tp", merge.price, mergedTargets)
      }
    },
    [saveOrderLevel]
  )
  /**
   * The × on a waiting order's stop or exit line.
   *
   * It takes that level off every order the line stands for, and the orders
   * themselves stay exactly where they are: this throws away the protection,
   * not the trade. The remembered merge is forgotten at the same time, or an
   * order given the same price again later would be skipped as already saved.
   */
  const onClearOrderStop = React.useCallback(
    (orders: readonly TradeOrder[]) =>
      saveOrderLevel(
        orders
          .filter((one) => one.slPx !== null)
          .map((one) => ({ walletId: one.walletId, orderId: one.id })),
        "sl",
        null,
        mergedStops
      ),
    [saveOrderLevel]
  )
  const onClearOrderTarget = React.useCallback(
    (orders: readonly TradeOrder[]) =>
      saveOrderLevel(
        orders
          .filter((one) => one.tpPx !== null)
          .map((one) => ({ walletId: one.walletId, orderId: one.id })),
        "tp",
        null,
        mergedTargets
      ),
    [saveOrderLevel]
  )
  const onEditOrder = React.useCallback(
    (orderId: string, anchor: Element) => {
      const order =
        tradingOrders.find((one) => one.id === orderId) ??
        tradingWatchOrders.find((one) => one.id === orderId) ??
        null
      setEditing(order)
      setEditingAnchor(order ? anchor : null)
    },
    [tradingOrders, tradingWatchOrders]
  )
  const tradingCancelLadder = trading.cancelLadder
  const onCancelLadder = React.useCallback(
    (ladder: SmartLadder) => {
      const hasBought = ladder.plan.rungs.some(
        (rung) => rung.status === "filled" || rung.status === "sold"
      )
      if (!hasBought) {
        void tradingCancelLadder(ladder.walletId, ladder.id)
        return
      }
      setCancelFor(ladder)
    },
    [tradingCancelLadder]
  )
  const entryBadgeOf = React.useCallback(
    (position: TradePosition) => {
      const ladder = tradingLadders.find(
        (one) =>
          one.walletId === position.walletId &&
          one.marketKey === position.marketKey &&
          one.plan.rungs.some(
            (rung) => rung.status === "filled" || rung.status === "sold"
          )
      )
      if (!ladder) return null
      const waiting = ladder.plan.rungs.filter(
        (rung) => rung.status === "waiting"
      ).length
      return {
        // Just the count in the bar; the words live on hover.
        text: `${waiting}`,
        hint: `DCA ladder: ${waiting} ${
          waiting === 1 ? "rung" : "rungs"
        } still waiting to buy. The gear changes its settings; the × stops it buying deeper.`,
        onSettings: (anchor: Element) => {
          setLadderSettingsFor(ladder)
          setLadderSettingsAnchor(anchor)
        },
        onRemove: waiting > 0 ? () => onCancelLadder(ladder) : null,
      }
    },
    [tradingLadders, onCancelLadder]
  )
  const tradingCancelRung = trading.cancelRung
  const onCancelRung = React.useCallback(
    (walletId: string, ladderId: string, rungIndex: number) =>
      void tradingCancelRung(walletId, ladderId, rungIndex),
    [tradingCancelRung]
  )
  const tradingReshapeLadder = trading.reshapeLadder
  const onReshapeLadder = React.useCallback(
    (
      ladder: SmartLadder,
      shape:
        | { stopPx: number }
        | { clearStop: true }
        | { anchorPx: number }
        | { deepestPx: number }
        | { exitIndex: number; exitPx: number }
    ) => tradingReshapeLadder(ladder.walletId, ladder.id, shape),
    [tradingReshapeLadder]
  )
  const tradingCancelGridLevel = trading.cancelGridLevel
  const onCancelGridLevel = React.useCallback(
    (walletId: string, gridId: string, levelIndex: number) =>
      void tradingCancelGridLevel(walletId, gridId, levelIndex),
    [tradingCancelGridLevel]
  )
  const tradingMoveGridRange = trading.moveGridRange
  const onMoveGridRange = React.useCallback(
    (one: SmartGrid, move: GridRangeMove) =>
      tradingMoveGridRange(one.walletId, one.id, move),
    [tradingMoveGridRange]
  )
  const tradingMoveGridExit = trading.moveGridExit
  const onMoveGridExit = React.useCallback(
    (one: SmartGrid, which: "takeProfit" | "stopLoss", px: number) =>
      tradingMoveGridExit(one.walletId, one.id, which, px),
    [tradingMoveGridExit]
  )

  const tradingSetGridStop = trading.setGridStop
  const onRemoveGridStop = React.useCallback(
    (one: SmartGrid) =>
      tradingSetGridStop(one.walletId, one.id, null, false, null),
    [tradingSetGridStop]
  )
  const tradingSetGridEnd = trading.setGridEnd
  // Switching End grid off leaves the grid running without an end line.
  const onRemoveGridEnd = React.useCallback(
    (one: SmartGrid) => tradingSetGridEnd(one.walletId, one.id, null),
    [tradingSetGridEnd]
  )

  const orbCurrent = React.useMemo(() => {
    if (!orbWanted) return null
    if (orbAnswer?.key === orbWanted) return orbAnswer
    const remembered = drawnCharts.get(orbWanted)
    return remembered
      ? { key: orbWanted, candles: remembered, error: null }
      : null
  }, [orbAnswer, orbWanted])

  // The Journal's trade, but only while its own market is the one on screen.
  // A trade drawn over another coin's candles would be nonsense.
  const focusTrade =
    shownTrade && shownTrade.marketKey === selectedKey ? shownTrade : null
  const marketTrades = React.useMemo(
    () => trading.trades.filter((trade) => trade.marketKey === selectedKey),
    [trading.trades, selectedKey]
  )
  const marketFills = React.useMemo(
    () => trading.fills.filter((fill) => fill.marketKey === selectedKey),
    [trading.fills, selectedKey]
  )
  const positionFeeTotals = React.useMemo(
    () =>
      new Map(
        trading.positions.map((position) => {
          if (!position.live) return [position.id, position.feesPaid] as const
          const fees = positionFees(trading.fills, position)
          return [position.id, fees?.whole ? fees.paid : null] as const
        })
      ),
    [trading.fills, trading.positions]
  )
  const feesPaidForPosition = React.useCallback(
    (position: TradePosition): number | null =>
      positionFeeTotals.get(position.id) ?? null,
    [positionFeeTotals]
  )
  const gridFeeTotals = React.useMemo(
    () =>
      new Map(
        trading.grids.map(
          (grid) => [grid.id, gridHoldingFees(trading.fills, grid)] as const
        )
      ),
    [trading.fills, trading.grids]
  )
  const feesPaidForGrid = React.useCallback(
    (grid: SmartGrid): number | null => gridFeeTotals.get(grid.id) ?? null,
    [gridFeeTotals]
  )

  /**
   * Where to put the chart, with a picked trade taken into account.
   *
   * The chart frames itself once per `viewKey`, asking this at that moment —
   * so putting the trade's id in the key is what makes picking a row move the
   * chart, without `price-chart.tsx` learning what a trade is. Nothing is
   * remembered from it either: `chartView.readView` still owns the zoom
   * somebody set by hand, and this only borrows its up-and-down squash.
   */
  const readViewForChart = React.useCallback(() => {
    const kept = chartView.readView()
    // Under 1280px the chart always gets the library's own room above and
    // below the candles: a phone view saved with 90% of the height empty
    // above them reapplied that squash on every open, and every pinch then
    // saved it again (Tyler, 13 Nov 2026: "on mobile the chart looks
    // squished"). The zoom and scroll across are still the phone's own.
    const remembered =
      kept && !wide
        ? { ...kept, marginTop: DEFAULT_MARGIN_TOP, marginBottom: DEFAULT_MARGIN_BOTTOM }
        : kept
    const candles = current?.candles ?? []
    if (!focusTrade || candles.length < 2) return remembered

    const entry = barIndexAt(candles, focusTrade.openedAt)
    const exit = barIndexAt(candles, focusTrade.closedAt)
    const span = Math.max(1, exit - entry)
    // Three times as wide as the trade, so what led up to it is on screen too,
    // and never so tight that a one-candle trade fills the whole width.
    const bars = Math.min(Math.max(span * 3, 40), 1_000)
    // The trade sits a little left of centre, leaving room for what came after.
    const to = Math.round(exit + bars * 0.3)
    return {
      bars,
      gap: candles.length - 1 - to,
      marginTop: remembered?.marginTop ?? DEFAULT_MARGIN_TOP,
      marginBottom: remembered?.marginBottom ?? DEFAULT_MARGIN_BOTTOM,
    }
  }, [chartView, current?.candles, focusTrade, wide])

  /**
   * What the switched-on indicators want drawn.
   *
   * Worked out from the closed candles only — the working bar the feed is
   * still filling in is left out on purpose. A level has to hold for several
   * candles before it counts, so the newest bar could not confirm one anyway,
   * and recomputing every level on the chart on every tick would be work for
   * an answer that cannot have changed.
   */
  const indicatorPainted = React.useMemo(
    () =>
      indicatorPaint(
        indicators,
        current?.candles ?? [],
        {
          zone: options.zone,
          interval,
          vwap: vwap.reading,
        },
        orbCurrent
          ? {
              orb: {
                candles: orbCurrent.candles,
                interval: ORB_SOURCE_INTERVAL,
              },
            }
          : undefined
      ),
    [
      indicators,
      current?.candles,
      options.zone,
      interval,
      orbCurrent,
      vwap.reading,
    ]
  )
  const { levels: vwapLevels, tags: vwapTagsOn } = vwap
  const vwapTags = React.useMemo(
    () =>
      vwapTagsOn
        ? vwapLevels.map(
            ({ id, label, price, color }): ChartTag => ({
              id,
              label,
              price,
              color,
              time: null,
            })
          )
        : [],
    [vwapLevels, vwapTagsOn]
  )
  const vwapPrices = React.useMemo(
    () => vwapLevels.map(({ price }) => price),
    [vwapLevels]
  )
  // Every price with a label at the chart's right edge, which VWAP's name tags
  // move away from.
  const labelPrices = React.useMemo(() => {
    const here = <T extends { marketKey: string }>(all: readonly T[]) =>
      all.filter((one) => one.marketKey === selectedKey)
    return [
      ...here(trading.positions).flatMap((one) => [
        one.entryPx,
        one.slPx,
        ...one.targets.map(({ px }) => px),
      ]),
      ...here([...trading.orders, ...trading.watchOrders]).flatMap((one) => [
        one.px,
        one.slPx,
        one.tpPx,
      ]),
      ...here(priceAlerts).map(({ price }) => price),
    ].filter((price): price is number => price !== null)
  }, [
    selectedKey,
    trading.positions,
    trading.orders,
    trading.watchOrders,
    priceAlerts,
  ])

  // Only while the Trendline tool is in hand, because that is when its ends
  // snap to them.
  const snapRules =
    paintTool === "trendline" && trendLineSettings?.snap
      ? trendLineSettings.walk.pairs.recent
      : null
  const loadedBars = current?.candles
  const codePoints = React.useMemo(
    () =>
      snapRules && loadedBars
        ? trendLineTurns(loadedBars, snapRules)
        : undefined,
    [snapRules, loadedBars]
  )

  React.useEffect(() => {
    if (!selectedKey || !orbWanted) return
    let stale = false
    const timeout = setTimeout(() => {
      loadCandles(selectedKey, ORB_SOURCE_INTERVAL)
        .then(({ candles }) => {
          if (stale) return
          rememberDrawnChart(orbWanted, candles)
          setOrbAnswer({ key: orbWanted, candles, error: null })
        })
        .catch((error: unknown) => {
          if (stale) return
          setOrbAnswer({
            key: orbWanted,
            candles: drawnCharts.get(orbWanted) ?? [],
            error: getCandlesErrorMessage(error),
          })
        })
    }, CANDLE_LOAD_SETTLE_MS)
    return () => {
      stale = true
      clearTimeout(timeout)
    }
  }, [selectedKey, orbWanted, orbAttempt])

  // The coarse chart may not have a candle stream at all, so the supporting
  // 15m read follows the clock rather than relying on a tick to announce that
  // its newest bar has closed.
  React.useEffect(() => {
    if (!orbWanted) return
    let timer = 0
    const arm = () => {
      const barMs = intervalMs(ORB_SOURCE_INTERVAL)
      const untilClose = barMs - (Date.now() % barMs) + 2_000
      timer = window.setTimeout(() => {
        if (document.hidden) arm()
        else setOrbAttempt((count) => count + 1)
      }, untilClose)
    }
    arm()
    return () => window.clearTimeout(timer)
  }, [orbWanted, orbAttempt])

  React.useEffect(() => {
    if (!selectedKey || !wanted) return
    // Exactly this slice is still streaming in with the opening answer. Wait
    // for it instead of asking the server a second time — the marker becomes
    // the real slice as one prop change, and that re-runs this effect.
    if (
      initialChart?.pending &&
      initialChart.key === wanted &&
      attempt === 0 &&
      !handledInitialChart.current
    ) {
      return
    }
    let stale = false
    // The first chart has no earlier choice to settle, so it asks on the next
    // turn of the event loop. Later market and timeframe changes wait long
    // enough to collapse rapid clicks into one request. A request that has
    // already reached the server cannot be cancelled from here.
    const draw = (candles: CandleBar[]) => {
      if (stale) return
      rememberDrawnChart(wanted, candles)
      setAnswer({ key: wanted, candles, error: null })
    }
    const report = (status: Omit<OlderBarsStatus, "key" | "retry">) => {
      const full = {
        ...status,
        key: wanted,
        retry: () => setAttempt((count) => count + 1),
      }
      setOlderBars(full)
      onOlderBars?.(full)
    }

    /**
     * The store's rows behind the venue's slice, stitched in without a
     * flicker: the newer bars are the same bars and the chart keeps its zoom.
     *
     * A bonus, not the answer. The venue's bars are already drawn, so a
     * refusal here changes nothing on screen and must not put an error card
     * over bars that are perfectly good. The header line says the older bars
     * could not be loaded instead, with Try again.
     */
    const fillBehind = (venue: CandleBar[]) => {
      loadOlderCandlesFor(selectedKey, barInterval)
        .then(({ candles: older, source, partial }) => {
          if (stale) return
          // Remembered only once rows really came back, and only when the
          // fill finished. A market that had no source when it was first
          // opened, whose fill was empty, or whose source would not answer
          // is asked again on its next open: the answer is one cheap
          // request, and remembering "nothing" made META stay at 30 days
          // for the life of the tab after its source was added.
          if (older.length > 0) {
            draw(stitchCandles(older, venue))
            if (!partial) olderRowsDrawn.add(wanted)
          }
          const seam = venue[0]?.openTime ?? Number.POSITIVE_INFINITY
          const olderShown = older.some((bar) => bar.openTime < seam)
          report({
            source: source && olderShown ? source.label : null,
            volumeNote: source && olderShown ? source.volumeNote : null,
            // Said whenever the bars are borrowed, whether or not any of
            // them ended up older than the venue's own: on a venue with no
            // candles of its own, every bar on the chart is borrowed.
            borrowedNote: source?.borrowedNote ?? null,
            failed: partial,
          })
        })
        .catch(() => {
          if (!stale) {
            report({
              source: null,
              volumeNote: null,
              borrowedNote: null,
              failed: true,
            })
          }
        })
    }

    const timeout = setTimeout(
      () => {
        hasStartedCandleLoad.current = true

        if (
          !handledInitialChart.current &&
          attempt === 0 &&
          initialChart?.key === wanted &&
          !initialChart.pending
        ) {
          handledInitialChart.current = true
          // A slice that streamed in after the first render has not been
          // drawn yet — the mount-time initialiser only sees an answer the
          // document itself carried.
          if (!adoptedAtMount.current) {
            if (initialChart.error) {
              setAnswer({ key: wanted, candles: [], error: initialChart.error })
            } else {
              draw(initialChart.candles)
            }
          }
          if (!initialChart.error) fillBehind(initialChart.candles)
          return
        }

        // A refresh keeps what is already behind the venue's slice. Drawing
        // the slice alone would throw the older rows away for a bar.
        const previous = drawnCharts.get(wanted) ?? []
        loadCandles(selectedKey, barInterval)
          .then(({ candles }) => {
            draw(
              previous.length > 0 ? stitchCandles(previous, candles) : candles
            )
            if (stale || olderRowsDrawn.has(wanted)) return
            fillBehind(candles)
          })
          .catch((error: unknown) => {
            if (stale) return
            // Bars already on screen beat an error card about fetching newer
            // ones — the failure is a refresh that missed, not a chart that
            // could not load.
            if (drawnCharts.has(wanted)) return
            setAnswer({
              key: wanted,
              candles: [],
              error: getCandlesErrorMessage(error),
            })
          })
      },
      !handledInitialChart.current &&
        attempt === 0 &&
        initialChart?.key === wanted
        ? 0
        : hasStartedCandleLoad.current
          ? CANDLE_LOAD_SETTLE_MS
          : 0
    )
    return () => {
      stale = true
      clearTimeout(timeout)
    }
  }, [selectedKey, barInterval, wanted, attempt, initialChart, onOlderBars])

  // Refresh when a bar of this timeframe closes, so the chart appends it by
  // itself instead of waiting for a click. On the 1m chart that is the
  // once-a-minute somebody watching it expects; on the 4h chart it is four
  // hours of silence, because the forming bar is already painted live and
  // only a close changes history. A couple of seconds' grace lets the
  // exchange finish writing the bar, and a hidden tab skips its turn rather
  // than refreshing a chart nobody is looking at.
  React.useEffect(() => {
    if (!wanted) return
    let timer = 0
    const arm = () => {
      const barMs = intervalMs(barInterval)
      const untilClose = barMs - (Date.now() % barMs) + 2_000
      timer = window.setTimeout(() => {
        // A hidden tab skips the refresh but MUST re-arm itself: bumping
        // `attempt` is what usually restarts this effect, and a skipped bump
        // restarts nothing — the first version fell silent forever after one
        // minute in a background tab.
        if (document.hidden) arm()
        else setAttempt((count) => count + 1)
      }, untilClose)
    }
    arm()
    return () => window.clearTimeout(timer)
  }, [wanted, barInterval, attempt])

  /**
   * What is drawn over the candles, pinned with `useCallback` so the chart is
   * not handed a new function every render. The layers under it are memoized,
   * so a keystroke in an order window — which re-renders this panel through
   * its preview state — reaches only the layer whose preview changed, instead
   * of re-rendering all seven on every letter.
   */
  const currentKey = current?.key ?? ""
  /**
   * Why this grid cannot be reversed right now, or null when it can. The
   * greyed-out icon says the reason on hover, per
   * `a-greyed-out-button-says-why.md` — the server refuses these too; saying
   * it before the click beats saying it after.
   */
  const reverseDisabledReason = React.useCallback(
    (grid: SmartGrid): string | null => {
      if (grid.plan.takeProfitPx === null) {
        return "This grid has no End grid line, and the reversal makes the new stop from it. Switch End grid on first."
      }
      if (
        trading.ladders.some(
          (one) =>
            one.walletId === grid.walletId &&
            one.marketKey === grid.marketKey &&
            one.status === "active"
        )
      ) {
        return "A DCA ladder is working this coin, and a reversed grid would fight it."
      }
      if (trading.failed) {
        return "The last wallet read failed, so what the grid holds cannot be trusted. Wait for the next read."
      }
      return null
    },
    [trading.ladders, trading.failed]
  )

  const gridsShown = trading.grids
  const currentMarketPx = market?.price ?? null
  const priceNow = React.useCallback(
    () => (selectedKey ? (liveMarkOf(selectedKey) ?? currentMarketPx) : null),
    [selectedKey, currentMarketPx]
  )
  const openGridSettings = React.useCallback(
    (one: SmartGrid, anchor: HTMLElement) => {
      setSettingsFor(one)
      setSettingsAnchor(anchor)
    },
    []
  )
  const openLadderSettings = React.useCallback(
    (one: SmartLadder, anchor: Element) => {
      setLadderSettingsFor(one)
      setLadderSettingsAnchor(anchor)
    },
    []
  )
  const overlay = React.useCallback(
    (surface: ChartSurface, colors: ChartColors) => (
      <>
        {/* First, so everything else sits over it. An indicator is the
            chart's own reading of the candles — a drawn line, an order or a
            stop is something somebody put there, and that should never end
            up behind a dash. */}
        {/* Under the indicator layer, which draws these levels' name tags. */}
        {vwapLevels.length > 0 ? (
          <VwapLevelLayer
            // A window left open belongs to the chart it was opened on.
            key={`vwap-levels:${shownKey}`}
            surface={surface}
            levels={vwapLevels}
            drawingsVisible={options.drawings}
            wide={wide}
            priceNow={priceNow}
            onKeep={(shape) => createPaintDrawing(shape, priceNow())}
          />
        ) : null}
        <IndicatorLayer
          surface={surface}
          paint={indicatorPainted}
          tags={vwapTags}
          avoid={labelPrices}
        />
        {selectedKey && trendLineSettings && trendLines.lines ? (
          <TrendLineLayer
            // A window left open belongs to the chart it was opened on.
            key={`trend-lines:${shownKey}`}
            surface={surface}
            candles={current?.candles ?? NO_CANDLES}
            lines={trendLines.lines}
            settings={trendLineSettings}
            drawings={paint.drawings}
            drawingsVisible={options.drawings}
            interval={interval}
            zone={options.zone}
            symbol={marketSymbol(selectedKey)}
            wide={wide}
            priceNow={priceNow}
            onKeep={trendLines.keep}
            onSwap={trendLines.swap}
          />
        ) : null}
        {wide && !paintTool && !menu ? (
          <ChartPriceAction surface={surface} onOpen={openMenu} />
        ) : null}
        {options.drawings ? (
          <PaintLayer
            surface={surface}
            candles={current?.candles ?? []}
            watchLiveBars={liveBars}
            drawings={paint.drawings}
            gridStopDrawingIds={
              new Set(
                trading.grids
                  .filter(
                    (grid) =>
                      grid.status === "active" && grid.marketKey === selectedKey
                  )
                  .flatMap((grid) =>
                    grid.plan.lineStop ? [grid.plan.lineStop.drawingId] : []
                  )
              )
            }
            tool={paintTool}
            selectedId={paint.selectedId}
            onSelect={paint.setSelectedId}
            onCreate={(shape) =>
              createPaintDrawing(
                shape,
                selectedKey
                  ? (liveMarkOf(selectedKey) ?? currentMarketPx)
                  : null
              )
            }
            onMove={paint.move}
            onDelete={paint.remove}
            onSetAlert={paint.setAlert}
            onSetBuffer={paint.setBuffer}
            onSetRules={paint.setRules}
            onSetExpiry={paint.setExpiry}
            onAlertOpen={onAlertOpen}
            wide={wide}
            lineAlertsPaused={lineAlertsPaused}
            onResumeLineAlerts={onResumeLineAlerts}
            extendNewLines={options.extendTrendlines}
            onExtendPreference={onExtendPreference}
            codePoints={codePoints}
            snapPrices={vwapPrices}
          />
        ) : null}
        <SmartLadderLayer
          surface={surface}
          colors={colors}
          marketKey={selectedKey}
          ladders={tradingLadders}
          orders={tradingOrders}
          preview={preview}
          tool={paintTool}
          walletName={walletNameOf}
          onCancelRung={onCancelRung}
          onCancelLadder={onCancelLadder}
          onOpenSettings={openLadderSettings}
          onReshapeLadder={onReshapeLadder}
        />
        <GridLayer
          compact={!wide}
          surface={surface}
          colors={colors}
          marketKey={selectedKey}
          currentPx={currentMarketPx}
          grids={gridsShown}
          preview={gridPreview}
          tool={paintTool}
          walletName={walletNameOf}
          feesPaidFor={feesPaidForGrid}
          onReverseGrid={setReverseGridFor}
          reverseDisabledReason={reverseDisabledReason}
          onCancelLevel={onCancelGridLevel}
          onCancelGrid={setCancelGridFor}
          onOpenSettings={openGridSettings}
          onMoveRange={onMoveGridRange}
          onMoveExit={onMoveGridExit}
          onRemoveStop={onRemoveGridStop}
          onRemoveEnd={onRemoveGridEnd}
        />
        {/* Over the orders and under the ruler: a finished trade is history,
            so it must never hide a stop that is live right now, and
            Shift-dragging across it still measures. */}
        {/* Position pills cover ordinary grid chips. The grid stop has a
            higher stacking order so its controls remain visible. */}
        <TradeLinesLayer
          surface={surface}
          colors={colors}
          marketKey={selectedKey}
          currentPx={currentMarketPx}
          // The grid's chips as things the pills slide around, so an Entry
          // pill at a level's own price sits BESIDE its money chip and both
          // stay readable.
          // This layer paints over the paint tools, so it has to know when
          // one is in hand and keep its hands off the pointer — otherwise
          // starting a line near a stop drags the stop.
          tool={paintTool}
          // Every wallet's, not just the active one's: a row in the table
          // below is a link to its own market, and it would be a dead end if
          // the chart then showed nothing.
          positions={linePositions}
          alerts={priceAlerts}
          feesPaidFor={feesPaidForPosition}
          onClosePosition={askToClose}
          orders={looseOrders}
          walletName={walletNameOf}
          onMoveOrder={onMoveOrder}
          onMoveAlert={(id, price) => {
            if (!selectedKey || currentMarketPx === null) return
            onMovePriceAlert({
              id,
              price,
              currentPrice: liveMarkOf(selectedKey) ?? currentMarketPx,
            })
          }}
          onDeleteAlert={onDeletePriceAlert}
          onCancelOrder={onCancelOrder}
          // Dragging a waiting order's stop moves the stop. An order sized by
          // risking a share of the wallet is resized with it so it still risks
          // the same money; an order sized in dollars keeps its dollars.
          onMoveOrderTarget={onMoveOrderTarget}
          onMoveOrderStop={onMoveOrderStop}
          onMergeStops={onMergeStops}
          onMergeTargets={onMergeTargets}
          onClearOrderStop={onClearOrderStop}
          onClearOrderTarget={onClearOrderTarget}
          onEditOrder={onEditOrder}
          entryBadge={entryBadgeOf}
          onSetBrackets={dragBrackets}
          onSurface={readSurface}
        />
        <JournalMarksLayer
          surface={surface}
          trades={marketTrades}
          fills={marketFills}
          focusedTrade={focusTrade}
          positions={linePositions}
          showArrows={options.orderArrows}
          tradeLimit={options.orderArrowTrades}
          onOpenArrowMenu={(history, point) => {
            setMenu(null)
            setArrowMenu({ history, ...point })
          }}
        />
        {/* Last, so while Shift is held its sheet is over everything else
            and a drag across a stop line measures rather than moving the
            stop. Keyed on the market and timeframe: a reading belongs to the
            candles it was taken on, so opening another one puts the ruler
            away rather than carrying a box onto a chart it means nothing
            on. */}
        <MeasureLayer key={currentKey} surface={surface} tool={paintTool} />
        <PaintToolbar
          tool={paintTool}
          onPickTool={setPaintTool}
          drawingCount={paint.drawings.length}
          drawingsVisible={options.drawings}
          rightInset={surface.axisWidth}
          savedPosition={chartToolbarPosition}
          onPositionChange={onChartToolbarPositionChange}
          onClearAll={() => void clearPaintDrawings()}
        />
        {cornerControl ? (
          <div
            className="pointer-events-auto absolute bottom-3 z-20"
            style={{ right: surface.axisWidth + 12 }}
          >
            {cornerControl}
          </div>
        ) : null}
      </>
    ),
    [
      trading.grids,
      menu,
      openMenu,
      indicatorPainted,
      vwapTags,
      vwapLevels,
      vwapPrices,
      labelPrices,
      trendLines.lines,
      trendLines.keep,
      trendLines.swap,
      trendLineSettings,
      codePoints,
      priceNow,
      shownKey,
      interval,
      options.zone,
      current?.candles,
      liveBars,
      options.drawings,
      options.orderArrows,
      options.orderArrowTrades,
      paint.drawings,
      paint.selectedId,
      paint.setSelectedId,
      createPaintDrawing,
      paint.move,
      paint.setAlert,
      paint.setBuffer,
      paint.setRules,
      paint.setExpiry,
      paint.remove,
      paintTool,
      onAlertOpen,
      lineAlertsPaused,
      onResumeLineAlerts,
      options.extendTrendlines,
      onExtendPreference,
      wide,
      chartToolbarPosition,
      onChartToolbarPositionChange,
      cornerControl,
      setPaintTool,
      clearPaintDrawings,
      priceAlerts,
      onMovePriceAlert,
      onDeletePriceAlert,
      selectedKey,
      linePositions,
      looseOrders,
      walletNameOf,
      onMoveOrder,
      onCancelOrder,
      onMoveOrderTarget,
      onMoveOrderStop,
      onMergeStops,
      onMergeTargets,
      onClearOrderStop,
      onClearOrderTarget,
      onEditOrder,
      askToClose,
      entryBadgeOf,
      dragBrackets,
      readSurface,
      tradingLadders,
      tradingOrders,
      preview,
      onCancelRung,
      onReshapeLadder,
      gridsShown,
      gridPreview,
      currentMarketPx,
      onCancelGridLevel,
      onMoveGridRange,
      onMoveGridExit,
      onRemoveGridStop,
      onRemoveGridEnd,
      onCancelLadder,
      openGridSettings,
      openLadderSettings,
      reverseDisabledReason,
      feesPaidForGrid,
      feesPaidForPosition,
      marketTrades,
      marketFills,
      focusTrade,
      currentKey,
    ]
  )

  /**
   * The venue answered with nothing and the borrowed bars are still coming.
   *
   * **Saying "No candles here yet" here is a lie with a short life.** On a
   * venue that publishes no candles of its own — Solana — the venue's answer
   * is ALWAYS empty and every bar arrives from the store a moment later.
   * Drawn straight, the chart announced that the market had no history and
   * then quietly filled with years of it. Measured 4 Sep 2026: 1.5 seconds
   * of that on a warm store, and far longer the first time a coin's history
   * is fetched, which is long enough for Tyler to read it, believe it and
   * report the chart as broken.
   *
   * Derived rather than another piece of state: the older-bars request
   * reports for every market it finishes, success or failure, so "no report
   * for this market yet" is exactly "still waiting".
   */
  const waitingForBorrowedBars =
    current !== null &&
    !current.error &&
    current.candles.length === 0 &&
    olderBars?.key !== wanted

  useErrorToast(
    selectedKey && current && !waitingForBorrowedBars ? current.error : null,
    () => setAttempt((count) => count + 1)
  )
  useErrorToast(
    selectedKey &&
      current &&
      !waitingForBorrowedBars &&
      !current.error &&
      current.candles.length > 0 &&
      orbCurrent?.error
      ? "The opening range could not load the 15m candles it needs. The chart is still working. Try again in a moment."
      : null,
    () => setOrbAttempt((count) => count + 1)
  )

  if (!selectedKey) {
    return (
      <PanelPlaceholder
        icon={<CandlestickChartIcon className="size-4" />}
        title="The chart goes here"
      >
        Pick a market from the list and its candles draw in this space.
      </PanelPlaceholder>
    )
  }

  return (
    <div
      ref={plotRef}
      className="relative h-full min-h-0"
      {...longPress}
      onContextMenu={(event) => {
        if (paintTool) {
          event.preventDefault()
          paint.setTool(null)
          return
        }
        if (openMenu(event)) event.preventDefault()
      }}
    >
      {!current || waitingForBorrowedBars ? (
        <div
          role="status"
          aria-label="Reading candles"
          className="h-full min-h-0 w-full bg-muted/30 motion-safe:animate-pulse motion-reduce:bg-muted/20"
        />
      ) : current.error ? (
        <div className="p-3" />
      ) : current.candles.length === 0 ? (
        <PanelPlaceholder
          icon={<CandlestickChartIcon className="size-4" />}
          title="No candles here yet"
        >
          The exchange has no price history for this market at this timeframe.
        </PanelPlaceholder>
      ) : (
        <div
          key={current.key}
          data-slot="chart-ready"
          className="relative h-full min-h-0 motion-safe:animate-in motion-safe:duration-300 motion-safe:fade-in-0"
        >
          {/* Dukascopy's volume is its own brokerage volume, not the stock
              market's. Said on the pane that draws it, for the bars it
              covers, rather than left for somebody to assume. */}
          {options.volume &&
          olderBars?.key === wanted &&
          olderBars.volumeNote ? (
            <span className="pointer-events-none absolute bottom-1 left-1 z-10 text-xs text-muted-foreground">
              {olderBars.volumeNote}
            </span>
          ) : null}
          {market && rulesCard ? (
            <RulesChartCard
              key={market.key}
              marketKey={market.key}
              rules={tradingRules}
              holdings={ruleHoldings}
              factsFor={ruleFacts}
              onEditRule={onEditRule}
              idleNote={rulesIdleNote}
            />
          ) : null}
          <PriceChart
            candles={current.candles}
            options={options}
            // Market and timeframe in one — the tag these very candles were
            // fetched under. It is what tells a new chart apart from more
            // candles for the one already drawn.
            // With a trade picked, its id joins the tag: the chart frames
            // itself once per tag, so picking a row in the Journal is what
            // moves the chart to it.
            // Crossing 1280px joins the tag too, so the chart frames itself
            // again at the view kept for that width.
            viewKey={`${
              focusTrade ? `${current.key}#${focusTrade.id}` : current.key
            }${wide ? "" : "@narrow"}`}
            compact={!wide}
            readView={readViewForChart}
            onViewChange={chartView.onViewChange}
            liveBars={liveBars}
            // The chart is handed a function and a surface, never a drawing or
            // a position. Every layer inside draws in the same coordinates and
            // none is anything the chart itself knows about.
            overlay={overlay}
          />
        </div>
      )}

      {market
        ? rulesSlots.map((slot, index) =>
            createPortal(
              <RulesWatchPanel
              key={`${market.key}:${index}`}
              marketKey={market.key}
              rules={tradingRules}
              holdings={ruleHoldings}
              factsFor={ruleFacts}
              onEditRule={onEditRule}
              onSwitchRuleOn={onSwitchRuleOn}
              idleNote={rulesIdleNote}
              // The slot is the dashboard's Rules block, whose heading names it.
              bare
            />,
              slot,
              // Each box is its own, so a second Rules block never takes over
              // the first one's picked rule.
              `${market.key}:${index}`
            )
          )
        : null}

      {menu ? (
        <ChartOrderMenu
          menu={menu}
          wide={wide}
          orders={trading.wallet !== null}
          swaps={market ? ordersAreSwaps(market.key) : false}
          smartOrders={trading.wallet !== null}
          recentOrderTypes={recentOrderTypes}
          hasGrid={trading.grids.some(
            (one) => one.marketKey === selectedKey && one.status === "active"
          )}
          hasLadder={trading.ladders.some(
            (one) => one.marketKey === selectedKey && one.status === "active"
          )}
          alertGap={alertGap}
          exitGap={exitGap}
          stopGap={stopGap}
          onClose={() => setMenu(null)}
          onPick={(side) => {
            setQuick({ side, px: menu.price, x: menu.x, y: menu.y })
            setMenu(null)
          }}
          onPickSmart={(preset) => {
            const at = { px: menu.price, x: menu.x, y: menu.y }
            // One smart window at a time. Both stay open through outside
            // clicks now, so without this the two could stack and one
            // Escape would close the pair.
            if (preset === "grid") {
              setSmart(null)
              setGrid(at)
            } else {
              setGrid(null)
              setSmart(at)
            }
            setMenu(null)
          }}
          // A position's Exit opens a window, because part of a position can
          // be sold and the size has to be chosen. A waiting order's exit is
          // the whole order, so there is nothing to ask and it saves at once.
          // The position comes first, exactly as the stop row does.
          onPickTakeProfit={
            targetablePosition && menu.price > 0
              ? () => {
                  setTakeProfit({
                    positionId: targetablePosition.id,
                    px: menu.price,
                    x: menu.x,
                    y: menu.y,
                  })
                  setMenu(null)
                }
              : watchedExitShortcut
          }
          // The losing side of the entry is the matching stop-loss shortcut.
          // A trailing stop beyond entry is still edited from the position's
          // existing stop line, where the current price can also be enforced.
          onPickStopLoss={stopLossShortcut}
          onPickAlert={() => {
            if (!market) return
            onCreatePriceAlert({
              marketKey: market.key,
              price: menu.price,
              currentPrice: liveMarkOf(market.key) ?? market.price,
            })
            setMenu(null)
          }}
        />
      ) : null}
      {quick && market ? (
        <ChartQuickOrder
          // A fresh window per opening. The size box starts empty when it is
          // adding to a position and on the remembered size when it is not, and
          // that is decided once, as it mounts.
          key={`${quick.addingToId ?? "manual"}:${quick.side}:${quick.px}`}
          quick={quick}
          wide={wide}
          market={market}
          wallet={trading.wallet?.label ?? ""}
          walletId={trading.wallet?.id ?? null}
          swaps={ordersAreSwaps(market.key)}
          addingTo={addingTo}
          free={free}
          equity={equity}
          prefs={quickPrefs}
          onRemember={rememberQuickOrder}
          onClose={() => setQuick(null)}
          onPlace={(input) => {
            const send = (overrode?: string[]) => {
              // Checked before `place`, which draws its ghost order before
              // anything is sent — a paused entry must draw nothing.
              trading.place({ marketKey: market.key, ...input, overrode })
              rememberLastOrder(market.key)
              clearNoteTicks(market.key)
              if (!input.market) rememberRecentOrderType(input.side)
            }
            const held = heldBack({ place: "order", side: input.side })
            if (!held) {
              send()
              return
            }
            const action = input.market
              ? `Market ${input.side === "buy" ? "long" : "short"}`
              : input.side === "buy"
                ? "Long"
                : "Short"
            // The window has already shut itself. Go back reopens it on the
            // size it just remembered, with nothing sent and nothing drawn.
            const reopen = quick
            setPendingEntry({
              action: `${action} ${formatUsd(input.sz * input.px)}`,
              ...held,
              send,
              goBack: () => setQuick(reopen),
            })
          }}
        />
      ) : null}
      <OrderEditWindow
        order={editing}
        wallet={
          editing ? (trading.walletNames.get(editing.walletId) ?? "") : ""
        }
        anchor={editingAnchor}
        wide={wide}
        busy={trading.busy}
        onSave={trading.editOrder}
        onClose={() => {
          setEditing(null)
          setEditingAnchor(null)
        }}
      />
      {takeProfit && takeProfitPosition ? (
        <ChartTakeProfit
          state={takeProfit}
          position={takeProfitPosition}
          wallet={
            trading.walletNames.get(takeProfitPosition.walletId) ??
            "Another wallet"
          }
          onSave={(brackets) =>
            void trading.dragBrackets(takeProfitPosition, brackets)
          }
          onClose={() => setTakeProfit(null)}
        />
      ) : null}
      {smart && market ? (
        <React.Suspense
          fallback={
            <LazyOrderWindowFallback
              state={smart}
              wide={wide}
              // The DCA window's header carries the free cash but no wallet
              // name, so the loading frame matches.
              wallet=""
              free={free}
              title="DCA order"
              onClose={() => setSmart(null)}
            />
          }
        >
          <SmartOrderDialog
            state={smart}
            wide={wide}
            market={market}
            equity={equity}
            free={free}
            interval={barInterval}
            busy={trading.busy}
            pairedWithGrid={trading.smartOrders.some(
              (one) =>
                one.kind === "grid" &&
                one.marketKey === market.key &&
                one.status === "active"
            )}
            onPreview={setPreview}
            onClose={() => setSmart(null)}
            onPlace={({ dollars, count, ...input }) => {
              const send = async (overrode?: string[]) => {
                const placed = await trading.placeLadder({
                  marketKey: market.key,
                  ...input,
                  overrode,
                })
                if (placed) {
                  rememberLastOrder(market.key)
                  clearNoteTicks(market.key)
                  rememberRecentOrderType("dca")
                }
                return placed
              }
              const held = heldBack({ place: "dca", side: "buy" })
              if (!held) return send()
              // The window stays open behind the question and closes itself
              // once a confirmed ladder is really placed.
              return new Promise<boolean>((resolve) => {
                setPendingEntry({
                  action: `Long ${dollars === null ? "" : `${formatUsd(dollars)} `}in ${count} ${count === 1 ? "rung" : "rungs"}`,
                  ...held,
                  send: (overrode) => void send(overrode).then(resolve),
                  goBack: () => resolve(false),
                })
              })
            }}
          />
        </React.Suspense>
      ) : null}
      {grid && market ? (
        <React.Suspense
          fallback={
            <LazyOrderWindowFallback
              state={grid}
              wide={wide}
              // The grid window's header carries the free cash but no wallet
              // name, so the loading frame matches.
              wallet=""
              free={free}
              title="Grid order"
              onClose={() => setGrid(null)}
            />
          }
        >
          <GridOrderDialog
            drawings={paint.drawings}
            lineAlertsPaused={lineAlertsPaused}
            state={grid}
            wide={wide}
            market={market}
            equity={equity}
            free={free}
            takerFeeRate={TAKER_FEE_RATE}
            busy={trading.busy}
            otherGridsNeed={trading.grids
              .filter(
                (one) =>
                  one.walletId === trading.wallet?.id && one.status === "active"
              )
              .reduce((sum, one) => sum + gridWaitingMargin(one.plan), 0)}
            pairedWithLadder={trading.smartOrders.some(
              (one) =>
                one.kind === "dca" &&
                one.walletId === trading.wallet?.id &&
                one.marketKey === market.key &&
                one.status === "active"
            )}
            pairedLeverage={
              trading.ladders.find(
                (one) =>
                  one.walletId === trading.wallet?.id &&
                  one.marketKey === market.key &&
                  one.status === "active"
              )?.plan.leverage ?? null
            }
            positionLeverage={
              trading.positions.find(
                (one) =>
                  one.walletId === trading.wallet?.id &&
                  one.marketKey === market.key &&
                  one.szi > 0
              )?.leverage ?? null
            }
            onPreview={setGridPreview}
            onClose={() => {
              setGridPreview(null)
              setGrid(null)
            }}
            onPlace={({ dollars, count, ...input }) => {
              const send = async (overrode?: string[]) => {
                const placed = await trading.placeGrid({
                  marketKey: market.key,
                  ...input,
                  overrode,
                })
                if (placed) {
                  // The saved grid replaces its preview before the browser can
                  // draw both copies on top of each other for one frame.
                  setGridPreview(null)
                  rememberLastOrder(market.key)
                  clearNoteTicks(market.key)
                  rememberRecentOrderType("grid")
                }
                return placed
              }
              const direction = input.params.direction
              const held = heldBack({
                place: "grid",
                side: entrySide(direction),
              })
              if (!held) return send()
              return new Promise<boolean>((resolve) => {
                setPendingEntry({
                  action: `${direction === "long" ? "Buy" : "Short"} ${dollars === null ? "" : `${formatUsd(dollars)} `}in ${count} ${count === 1 ? "level" : "levels"}`,
                  ...held,
                  send: (overrode) => void send(overrode).then(resolve),
                  goBack: () => resolve(false),
                })
              })
            }}
          />
        </React.Suspense>
      ) : null}
      {/* Always drawn: an entry waiting here keeps its coin, so changing the
          coin on screen cannot leave a DCA or grid window waiting forever. */}
      <EntryRulesWindow
        entry={pendingEntry}
        onClose={() => setPendingEntry(null)}
      />
      <ConfirmDialog
        open={reverseGridFor !== null}
        onOpenChange={(open) => {
          if (!open) setReverseGridFor(null)
        }}
        title="Reverse this grid?"
        description={(() => {
          if (!reverseGridFor) return ""
          const plan = reverseGridFor.plan
          const reversal = plannedGridReversal(plan)
          if (!reversal.ok) return reversal.reason
          const held = trading.positions.find(
            (one) =>
              one.walletId === reverseGridFor.walletId &&
              one.marketKey === reverseGridFor.marketKey &&
              holdsEntry(plan.direction, one.szi)
          )
          const heldUsd =
            held && currentMarketPx !== null
              ? Math.abs(held.szi) * currentMarketPx
              : null
          const closes =
            heldUsd !== null
              ? `${plan.direction === "long" ? "Sells" : "Buys back"} about ${formatUsd(heldUsd)} at market, then places`
              : "The grid holds nothing, so this just places"
          return `${closes} a ${reversal.direction === "short" ? "selling" : "buying"} grid over the same range. Its stop goes on the old End grid line at ${formatPrice(reversal.stopPx)}, and a new End grid sits past the old stop. Both lines can be dragged afterwards. The new grid will not reverse again on its own.`
        })()}
        confirmLabel="Reverse the grid"
        onConfirm={() => {
          if (reverseGridFor) {
            void trading.reverseGrid(reverseGridFor.walletId, reverseGridFor.id)
          }
          setReverseGridFor(null)
        }}
      />
      <GridSettingsWindow
        drawings={
          settingsFor?.marketKey === market?.key ? paint.drawings : undefined
        }
        lineAlertsPaused={lineAlertsPaused}
        grid={settingsFor}
        anchor={settingsAnchor}
        wide={wide}
        wallet={
          settingsFor
            ? (trading.walletNames.get(settingsFor.walletId) ??
              "Another wallet")
            : ""
        }
        mark={
          settingsFor && market?.key === settingsFor.marketKey
            ? market.price
            : null
        }
        busy={trading.busy}
        pairedLeverage={
          settingsFor
            ? (trading.ladders.find(
                (one) =>
                  one.walletId === settingsFor.walletId &&
                  one.marketKey === settingsFor.marketKey &&
                  one.status === "active"
              )?.plan.leverage ?? null)
            : null
        }
        positionLeverage={
          settingsFor
            ? (trading.positions.find(
                (one) =>
                  one.walletId === settingsFor.walletId &&
                  one.marketKey === settingsFor.marketKey &&
                  one.szi > 0
              )?.leverage ?? null)
            : null
        }
        onSave={(one, stopLoss, reverseWhenStopped, lineStop) =>
          trading.setGridStop(
            one.walletId,
            one.id,
            stopLoss,
            reverseWhenStopped,
            lineStop
          )
        }
        onReshape={(one, shape) =>
          trading.reshapeGrid(one.walletId, one.id, shape)
        }
        onSetEnd={(one, abovePct) =>
          trading.setGridEnd(one.walletId, one.id, abovePct)
        }
        onSetFollow={(one, following) =>
          trading.setGridFollow(one.walletId, one.id, following)
        }
        onClose={() => {
          setSettingsFor(null)
          setSettingsAnchor(null)
        }}
      />
      {arrowMenu ? (
        <ChartArrowMenu
          menu={arrowMenu}
          onClose={() => setArrowMenu(null)}
          onPick={() => {
            if (shownTrade?.id === arrowMenu.history.id) onClearShownTrade()
            void trading.hideTrades([arrowMenu.history])
            setArrowMenu(null)
          }}
        />
      ) : null}
      {/* The × is only drawn on a position whose coin the chart is showing,
          so today's price is this chart's own: the live tick first, then the
          catalogue's price, then what it was bought at — the same chain the
          Positions table walks, because the dropdown turns that price into the
          dollars it offers to sell. */}
      {closing ? (
        <CloseFromChart
          key={closing.nth}
          closing={closing}
          viewRef={closingRef}
          trading={trading}
          priceOf={(position) =>
            liveMarkOf(position.marketKey) ??
            (market?.key === position.marketKey ? market.price : null) ??
            position.entryPx
          }
          walletNameOf={walletNameOf}
        />
      ) : null}
      <ConfirmDialog
        open={cancelGridFor !== null}
        onOpenChange={(open) => {
          if (!open) setCancelGridFor(null)
        }}
        title="End this grid?"
        description={cancelGridFor ? stopGridWarning(cancelGridFor) : ""}
        confirmLabel="End the grid"
        onConfirm={() => {
          if (cancelGridFor) {
            void trading.cancelGrid(cancelGridFor.walletId, cancelGridFor.id)
          }
          setCancelGridFor(null)
        }}
      />
      {ladderSettingsFor ? (
        <React.Suspense
          fallback={
            <LazyOrderWindowFallback
              state={orderWindowBeside(ladderSettingsAnchor)}
              wide={wide}
              wallet={
                trading.walletNames.get(ladderSettingsFor.walletId) ??
                "Another wallet"
              }
              title="DCA ladder settings"
              onClose={() => {
                setLadderSettingsFor(null)
                setLadderSettingsAnchor(null)
              }}
            />
          }
        >
          <SmartLadderSettingsWindow
            ladder={ladderSettingsFor}
            anchor={ladderSettingsAnchor}
            wide={wide}
            wallet={
              trading.walletNames.get(ladderSettingsFor.walletId) ??
              "Another wallet"
            }
            equity={
              equityOfWallet
                ? equityOfWallet(ladderSettingsFor.walletId)
                : equity
            }
            market={market}
            interval={barInterval}
            position={
              trading.positions.find(
                (one) =>
                  one.walletId === ladderSettingsFor.walletId &&
                  one.marketKey === ladderSettingsFor.marketKey
              ) ?? null
            }
            busy={trading.busy}
            onSaveExits={(ladder, exits) =>
              trading.setLadderExits(ladder.walletId, ladder.id, exits)
            }
            onReshape={(ladder, change) =>
              trading.reshapeLadder(ladder.walletId, ladder.id, change)
            }
            onClose={() => {
              setLadderSettingsFor(null)
              setLadderSettingsAnchor(null)
            }}
          />
        </React.Suspense>
      ) : null}
      <ConfirmDialog
        open={cancelFor !== null}
        onOpenChange={(open) => {
          if (!open) setCancelFor(null)
        }}
        title="Stop this ladder buying deeper?"
        description={
          cancelFor
            ? `${
                cancelFor.plan.rungs.filter((rung) => rung.status === "waiting")
                  .length
              } waiting ${
                cancelFor.plan.rungs.filter((rung) => rung.status === "waiting")
                  .length === 1
                  ? "rung is"
                  : "rungs are"
              } cancelled and buy nothing. Whatever has already been bought stays, with its exits.`
            : ""
        }
        confirmLabel="Stop the ladder"
        onConfirm={() => {
          if (cancelFor) {
            void trading.cancelLadder(cancelFor.walletId, cancelFor.id)
          }
          setCancelFor(null)
        }}
      />
    </div>
  )
}

/**
 * Which candle a moment falls in: the last bar that had opened by then.
 *
 * A binary search rather than a scan, because the chart holds thousands of
 * bars and this is asked every time the chart is framed. A time before the
 * first bar answers 0 — the trade is older than the history on screen, and the
 * left edge is the closest true thing that can be said.
 */
function barIndexAt(candles: readonly CandleBar[], at: number): number {
  let low = 0
  let high = candles.length - 1
  while (low < high) {
    const middle = Math.ceil((low + high) / 2)
    if (candles[middle].openTime <= at) low = middle
    else high = middle - 1
  }
  return low
}

/** The X on an Entry pill: the same dropdown as the X on a Positions row. */
function CloseFromChart({
  closing,
  viewRef,
  trading,
  priceOf,
  walletNameOf,
}: {
  closing: NonNullable<ReturnType<typeof useDropdownAt<string>>["shown"]>
  viewRef: React.RefObject<ShownView | null>
  trading: Trading
  priceOf: (position: TradePosition) => number
  walletNameOf: (walletId: string) => string
}) {
  // Read afresh every render, so a position its own stop has just closed takes
  // the dropdown with it.
  const position = trading.positions.find((one) => one.id === closing.what)
  if (!position) return null
  return (
    <DropdownAt
      spot={closing.spot}
      viewRef={viewRef}
      label={`${marketSymbol(position.marketKey)} position`}
      onClose={closing.close}
    >
      <ClosePositionView
        position={position}
        mark={priceOf(position)}
        walletName={walletNameOf(position.walletId)}
        busy={trading.busy}
        onCloseAll={(one) => void trading.close(one)}
        onClosePart={(one, ask) => void trading.closePart(one, ask)}
        onDismiss={closing.close}
      />
    </DropdownAt>
  )
}
