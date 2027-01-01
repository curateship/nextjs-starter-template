import * as React from "react"
import {
  ActivityIcon,
  AlertTriangleIcon,
  CalendarDaysIcon,
  ChartNoAxesColumnIcon,
  CheckIcon,
  CopyIcon,
  HistoryIcon,
  HourglassIcon,
  LayersIcon,
  Link2Icon,
  PercentIcon,
  ReceiptIcon,
  RefreshCwIcon,
  ScaleIcon,
  ShieldAlertIcon,
  StarIcon,
  StickyNoteIcon,
  TagIcon,
  TrendingDownIcon,
  TrophyIcon,
  UserIcon,
  WalletIcon,
  FolderIcon,
} from "lucide-react"

import { BesideDollars, ShortChange, ShortDollars, ShortFigure } from "@/components/copy-trade/short-figure"
import type { useTraderFiling } from "@/components/copy-trade/folder-cell"
import { PnlMonthGrid } from "@/components/pnl/pnl-month-grid"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyFact, PropertyMenuRow, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { ShowPublicFigures } from "@/components/trade/pnl-amount"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { Textarea } from "@/components/ui/textarea"
import { getCopyTradeErrorMessage, saveTraderNotes } from "@/lib/api/trade/copy-trade"
import { accountAgeDays, wonPer100 } from "@/lib/copy-trade/ranking"
import { TRADER_PERIOD_LABELS, type TraderPeriod } from "@/lib/copy-trade/rules"
import { ageText } from "@/lib/copy-trade/sort-traders"
import { TRADER_NOTES_MAX, type TraderDetail } from "@/lib/copy-trade/trader"
import { marketSymbolOf, shortAddress } from "@/lib/copy-trade/trader-names"
import { warningSigns, type TraderPosition } from "@/lib/copy-trade/warning-signs"
import { formatDate, formatDuration, formatTimeAgo } from "@/lib/format/format-time"
import { useFormAutoSave } from "@/lib/hooks/use-auto-save"
import { showErrorToast } from "@/lib/toast/error-toast"
import { formatChange, formatWholeUsd } from "@/lib/trade/format"
import { moneyTone } from "@/lib/trade/money-tone"
import type { DayResult } from "@/lib/trade/pnl/day-buckets"
import { currentMonth, dayStart } from "@/lib/trade/pnl/periods"
import { describeDuration } from "@/lib/trade/trading-rules"
import { cn } from "@/lib/utils"

/**
 * The cards of a trader's right panel. Each one says what was counted, in
 * percentages, and money only where the money itself is the fact.
 */

const HYPERLIQUID_KEEPS = "Hyperliquid keeps only a wallet's newest 10,000 buys and sells."

export function TraderDetails({
  trader,
  filing,
}: {
  trader: TraderDetail
  filing: ReturnType<typeof useTraderFiling>
}) {
  const [now] = React.useState(() => Date.now())
  const age = accountAgeDays(trader.firstDay, now)
  const folder = filing.nameOf(filing.selected(trader.folderId))
  return (
    <RecordDetails storageId="copy-trade-trader-details">
      <PropertyRows>
        <PropertyFact
          icon={<UserIcon />}
          label="Name"
          tip="The name its owner set on Hyperliquid's own leaderboard."
          value={trader.name ?? "None"}
          tone={trader.name ? "plain" : "empty"}
        />
        <PropertyFact
          icon={<WalletIcon />}
          label="Address"
          value={
            <span className="flex min-w-0 items-center gap-1">
              <span className="truncate">{shortAddress(trader.address)}</span>
              <CopyAddressButton address={trader.address} />
            </span>
          }
        />
        {trader.kind === "vault" ? (
          <PropertyFact
            icon={<TagIcon />}
            label="Type"
            tip="A vault trades money other people put in, through one wallet."
            value="Vault"
          />
        ) : null}
        <PropertyFact
          icon={<LayersIcon />}
          label="Account size"
          value={trader.accountValue === null ? "Not known" : <ShortDollars value={trader.accountValue} />}
          tone={trader.accountValue === null ? "empty" : "plain"}
        />
        <PropertyFact
          icon={<HourglassIcon />}
          label="Account age"
          value={age === null ? ageText(age) : <ShortFigure full={ageText(age)} short={`${age.toLocaleString("en-US")}d`} />}
          tone={trader.firstDay === null ? "empty" : "plain"}
        />
        <PropertyMenuRow
          icon={<FolderIcon />}
          label="Folder"
          value={folder ?? "None"}
          tone={folder ? "plain" : "empty"}
          options={filing.options}
          selected={filing.selected(trader.folderId)}
          busy={filing.busy}
          onPick={(picked) => void filing.pick(picked, [trader.address])}
        />
        <PropertyFact
          icon={<StarIcon />}
          label="Favorite"
          value={trader.following ? "Yes" : "No"}
          tone={trader.following ? "plain" : "empty"}
        />
        <PropertyFact
          icon={<RefreshCwIcon />}
          label="Last read"
          value={
            trader.reading ? (
              "Reading now"
            ) : trader.readAt === null ? (
              "Not yet"
            ) : (
              <ShortFigure
                full={formatTimeAgo(new Date(trader.readAt))}
                short={`${formatDuration(now - trader.readAt).split(" ")[0]} ago`}
              />
            )
          }
          tone={trader.readAt === null ? "empty" : "plain"}
        />
      </PropertyRows>
      {trader.readError ? (
        <p className="pt-2 text-sm text-amber-700 dark:text-amber-300">{`The last read failed: ${trader.readError}`}</p>
      ) : null}
    </RecordDetails>
  )
}

function CopyAddressButton({ address }: { address: string }) {
  const [copied, setCopied] = React.useState(false)
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-xs"
      aria-label={copied ? "Address copied" : "Copy the whole address"}
      onClick={() => {
        navigator.clipboard.writeText(address).then(
          () => {
            setCopied(true)
            window.setTimeout(() => setCopied(false), 1_500)
          },
          () => showErrorToast("The address could not be copied.")
        )
      }}
    >
      {copied ? <CheckIcon className="size-3.5" /> : <CopyIcon className="size-3.5" />}
    </Button>
  )
}

/** "76 of 100", and "76%" where that has no room. */
function Of100({ per }: { per: number | null }) {
  return per === null ? "-" : <ShortFigure full={`${per} of 100`} short={`${per}%`} />
}

/** The counted figures for the period picked in Filter. */
export function TraderResults({
  trader,
  period,
  children,
}: {
  trader: TraderDetail
  period: TraderPeriod
  /** More lines under these, such as how fast copies of this trader fill. */
  children?: React.ReactNode
}) {
  const figures = trader.figures[period]
  const whyNot = trader.whyNot[period]
  const long = figures ? wonPer100(figures.long, figures.trades) : null
  return (
    <PanelCard
      storageId="copy-trade-trader-results"
      icon={<ChartNoAxesColumnIcon />}
      title="Results"
      meta={TRADER_PERIOD_LABELS[period].toLowerCase()}
      tip="A trade runs from holding nothing to holding nothing again, and won when it made money after fees. Average trade is the dollars a trade held at its biggest. Worst stretch is the biggest fall of the account from a high to the low after it. For Typical hold, half its trades were open longer and half shorter. Spot trades are left out."
    >
      {whyNot ? <p className="pb-2 text-sm text-muted-foreground">{whyNot}</p> : null}
      {figures && figures.trades > 0 ? (
        <>
          <PropertyRows>
            <PropertyFact icon={<TrophyIcon />} label="Win rate" value={<Of100 per={wonPer100(figures.won, figures.trades)} />} />
            <PropertyFact icon={<HistoryIcon />} label="Trades" value={figures.trades.toLocaleString("en-US")} />
            <PropertyFact icon={<ScaleIcon />} label="Average trade" value={<ShortDollars value={figures.averageUsd} />} />
            <PropertyFact
              icon={<PercentIcon />}
              label="Made / lost"
              tip={
                period === "90"
                  ? "Trade works out this percent from the account's history, so money moved in or out can bend it. The dollars are the finished trades after fees."
                  : "The percent is Hyperliquid's own. The dollars are the finished trades after fees."
              }
              value={
                <span className="flex min-w-0 items-center gap-1.5 truncate">
                  {figures.made === null ? (
                    "Not known"
                  ) : (
                    <ShortChange percent={figures.made} className={cn("shrink-0", moneyTone(figures.made))} />
                  )}
                  <BesideDollars value={figures.pnl} />
                </span>
              }
            />
            <PropertyFact icon={<ReceiptIcon />} label="Fees paid" value={<ShortDollars value={figures.fees} />} />
            <PropertyFact
              icon={<TrendingDownIcon />}
              label="Worst stretch"
              value={figures.worstStretch === null ? "Not known" : `-${figures.worstStretch.toFixed(1)}%`}
              tone={figures.worstStretch === null ? "empty" : "plain"}
            />
            {figures.typicalMinutes === null ? null : (
              <PropertyFact
                icon={<HourglassIcon />}
                label="Typical hold"
                value={
                  <ShortFigure
                    full={describeDuration(figures.typicalMinutes * 60_000)}
                    short={formatDuration(figures.typicalMinutes * 60_000)}
                  />
                }
              />
            )}
            {long === null ? null : (
              <PropertyFact icon={<ActivityIcon />} label="Longs" value={<Of100 per={long} />} />
            )}
            {children}
          </PropertyRows>
          <h3 className="pt-3 pb-1 text-sm font-medium text-muted-foreground">Coins traded most</h3>
          <ul className="grid gap-1 text-sm">
            {figures.topCoins.map((coin) => (
              <li key={coin.marketId} className="flex min-w-0 items-center justify-between gap-3">
                <span className="truncate">{marketSymbolOf(coin.marketId)}</span>
                <span className="shrink-0 text-muted-foreground">
                  {`${coin.trades.toLocaleString("en-US")} ${coin.trades === 1 ? "trade" : "trades"}`}
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : whyNot ? null : (
        <p className="text-sm text-muted-foreground">No finished trades in this period.</p>
      )}
      {trader.recordStart === null ? null : (
        <p className="pt-3 text-xs text-muted-foreground">
          {`This record starts on ${formatDate(new Date(trader.recordStart))}. ${
            trader.hasTrades ? HYPERLIQUID_KEEPS : "Opening the trader reads as far back as Hyperliquid keeps."
          }`}
        </p>
      )}
    </PanelCard>
  )
}

export function TraderWarnings({
  trader,
  period,
  positions,
}: {
  trader: TraderDetail
  period: TraderPeriod
  positions: readonly TraderPosition[] | null
}) {
  const [now] = React.useState(() => Date.now())
  const figures = trader.figures[period]
  if (!figures) return null
  const signs = warningSigns({
    figures,
    firstDay: trader.firstDay,
    lastTradeAt: trader.lastTradeAt,
    positions,
    youngUnderDays: trader.rules.daysOldNeeded,
    now,
  })
  return (
    <PanelCard
      storageId="copy-trade-trader-warnings"
      icon={<ShieldAlertIcon />}
      title="Warning signs"
      meta={signs.length || undefined}
      tip={`Counted from ${TRADER_PERIOD_LABELS[period].toLowerCase()} and from what the trader holds now. Never a guess about the person.`}
    >
      {signs.length ? (
        <ul className="grid gap-3">
          {signs.map((sign) => (
            <li key={sign.key} className="flex gap-2 text-sm">
              <AlertTriangleIcon className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span className="grid min-w-0 gap-0.5">
                <span className="font-medium">{sign.title}</span>
                <span className="text-muted-foreground">{sign.text}</span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          {`No warning signs in this record.${
            trader.recordStart === null ? "" : ` It starts on ${formatDate(new Date(trader.recordStart))}.`
          }`}
        </p>
      )}
    </PanelCard>
  )
}

export function TraderPositions({
  positions,
  error,
  onRetry,
}: {
  positions: readonly TraderPosition[] | null
  error: string | null
  onRetry: () => void
}) {
  return (
    <PanelCard
      storageId="copy-trade-trader-positions"
      icon={<LayersIcon />}
      title="Open positions now"
      meta={positions?.length || undefined}
      tip="Read from Hyperliquid when this panel opened. Its main market only. The last figure is how far the price is from Hyperliquid closing the position by force."
    >
      {positions === null ? (
        error ? (
          <ErrorRow message={error} onRetry={onRetry} />
        ) : (
          <LoadingRow label="Reading positions" />
        )
      ) : positions.length ? (
        <ul className="grid gap-3 text-sm">
          {positions.map((held, index) => (
            <li key={`${held.marketId}:${index}`} className="grid gap-0.5">
              <span className="flex min-w-0 items-center justify-between gap-3">
                <span className="truncate font-medium">{marketSymbolOf(held.marketId)}</span>
                <span className={cn("shrink-0", held.percent !== null && moneyTone(held.percent))}>
                  {held.percent === null ? "Not known" : formatChange(held.percent / 100)}
                </span>
              </span>
              <span className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 text-muted-foreground">
                <span>{`${held.direction === "long" ? "Long" : "Short"} ${held.leverage}x, ${formatWholeUsd(held.usd)}`}</span>
                <span className={cn(held.liquidationPercent !== null && held.liquidationPercent <= 10 && "text-destructive")}>
                  {held.liquidationPercent === null
                    ? "No forced close"
                    : `${held.liquidationPercent.toFixed(1)}% from a forced close`}
                </span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Nothing open right now.</p>
      )}
    </PanelCard>
  )
}

export function TraderLinkedWallets({
  trader,
  onOpen,
}: {
  trader: TraderDetail
  onOpen: (address: string) => void
}) {
  const { counted, total, master } = trader.linked
  const wallets = master ? [master] : counted
  return (
    <PanelCard
      storageId="copy-trade-trader-linked"
      icon={<Link2Icon />}
      title="Other wallets"
      meta={total || undefined}
    >
      <div className="grid gap-2 text-sm">
        {wallets.length ? (
          <>
            <p className="text-muted-foreground">
              {master
                ? "This wallet is linked to another one, and the ranking counts the two together under it."
                : `The figures count ${counted.length === 1 ? "this wallet" : `these ${counted.length} wallets`} together with the trader's own.${
                    total > counted.length ? ` It has ${total} linked wallets and Trade reads ${counted.length} of them.` : ""
                  }`}
            </p>
            <ul className="-mx-2 grid">
              {wallets.map((address) => (
                <li key={address}>
                  <Button
                    type="button"
                    variant="ghost"
                    className="w-full justify-start px-2 font-normal"
                    onClick={() => onOpen(address)}
                  >
                    {shortAddress(address)}
                  </Button>
                </li>
              ))}
            </ul>
          </>
        ) : null}
        <p className="text-muted-foreground">
          Only wallets linked on Hyperliquid can be found. A separate wallet stays unseen.
        </p>
      </div>
    </PanelCard>
  )
}

/** Each day's result, kept for good after Hyperliquid drops the trades behind it. */
export function TraderMonths({ trader }: { trader: TraderDetail }) {
  const [now] = React.useState(() => Date.now())
  const [month, setMonth] = React.useState(() => currentMonth(now))
  const days = React.useMemo(
    () =>
      new Map(
        trader.days.map((day): [string, DayResult] => [
          day.day,
          { day: day.day, money: day.pnl, unpriced: 0, trades: day.trades },
        ])
      ),
    [trader.days]
  )
  if (trader.days.length === 0) return null
  return (
    <PanelCard
      storageId="copy-trade-trader-months"
      icon={<CalendarDaysIcon />}
      title="Months"
      tip="What the trader's finished trades made each day after fees, on Toronto time. Trade keeps these days after Hyperliquid drops the trades."
    >
      <ShowPublicFigures>
        <div className="-mx-1">
          <PnlMonthGrid
            inPanel
            days={days}
            month={month}
            onMonthChange={setMonth}
            now={now}
            recordsSince={dayStart(trader.days[0].day)}
          />
        </div>
      </ShowPublicFigures>
    </PanelCard>
  )
}

/** Tyler's own words about a trader. They save themselves while he types, and the line under them says so. */
export function TraderNotes({ trader, onSaved }: { trader: TraderDetail; onSaved: () => void }) {
  const [text, setText] = React.useState(trader.notes)
  const [error, setError] = React.useState<string | null>(null)
  const { state } = useFormAutoSave({
    value: text,
    ready: true,
    save: async (notes) => {
      await saveTraderNotes(trader.address, notes.trim())
      setError(null)
      onSaved()
    },
    describeError: (failure) => {
      const why = getCopyTradeErrorMessage(failure)
      setError(why)
      return why
    },
  })
  return (
    <PanelCard storageId="copy-trade-trader-notes" icon={<StickyNoteIcon />} title="Notes" tip="Only you see these.">
      <div className="grid gap-1.5">
        <Textarea
          aria-label="Notes about this trader"
          rows={4}
          maxLength={TRADER_NOTES_MAX}
          placeholder="What you think of this trader"
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        {/* Nothing to say until there are notes. */}
        {text || state !== "saved" ? (
          <p role="status" className={cn("text-xs", state === "failed" ? "text-destructive" : "text-muted-foreground")}>
            {state === "failed" ? `Not saved. ${error ?? ""}` : state === "saved" ? "Saved" : "Saving…"}
          </p>
        ) : null}
      </div>
    </PanelCard>
  )
}
