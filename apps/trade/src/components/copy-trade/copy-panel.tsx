import {
  ArrowLeftRightIcon,
  BanIcon,
  BanknoteArrowDownIcon,
  BellIcon,
  CalendarIcon,
  CalendarPlusIcon,
  CircleDollarSignIcon,
  CirclePauseIcon,
  CirclePlayIcon,
  CoinsIcon,
  CopyIcon,
  GaugeIcon,
  HourglassIcon,
  InfoIcon,
  LayersIcon,
  ListChecksIcon,
  MinusIcon,
  PercentIcon,
  PlusIcon,
  ScaleIcon,
  SlidersHorizontalIcon,
  UserIcon,
  WalletIcon,
} from "lucide-react"

import { copyActions } from "@/components/copy-trade/copy-actions"
import { CopyMonths } from "@/components/copy-trade/copy-months"
import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { PanelCard } from "@/components/shared/panel-card"
import { ShortChange, ShortDollars, ShortFigure } from "@/components/copy-trade/short-figure"
import { PropertyDate, PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import { RecordNotice } from "@/components/shared/record-status"
import { RecordDetails } from "@/components/shared/record-details"
import { RecordFooter } from "@/components/shared/record-footer"
import { Button } from "@/components/ui/button"
import { getCopyTradeErrorMessage } from "@/lib/api/trade/copy-trade"
import type { CopyListRow } from "@/lib/copy-trade/copies"
import { coinWords } from "@/lib/copy-trade/copy-form"
import { copyConcerns, copyStatus, unpricedWords } from "@/lib/copy-trade/copy-needs"
import { hearingWords, type Hearing } from "@/lib/copy-trade/listen-state"
import { awayText, speedText } from "@/lib/copy-trade/sort-copies"
import { traderName } from "@/lib/copy-trade/trader-names"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import {
  COPY_ADDS_LABELS,
  COPY_PART_SALES_LABELS,
  COPY_SIDE_LABELS,
  copySizeWords,
  pausedPositionsWords,
} from "@/lib/trade/copy/copy-rules"
import { formatWholeUsd } from "@/lib/trade/format"
import { moneyTone } from "@/lib/trade/money-tone"

const HIDE_LABEL = "Hide the copy"

/** One copy on the right: how it stands, how it did beside the trader, and its choices. */
export function CopyPanel({
  copy,
  hearing,
  onChanged,
  onOpenTrader,
  onOpenCopy,
  day,
  onPickDay,
}: {
  /** None while the table has no rows. */
  copy: CopyListRow | undefined
  hearing: Hearing
  onChanged: () => Promise<unknown>
  onOpenTrader: (address: string) => void
  onOpenCopy: (id: string) => void
  /** The day picked in Months, whose trades are listed in the middle. */
  day: string | undefined
  onPickDay: (day: string | undefined) => void
}) {
  const [run, busy] = useAsyncAction(getCopyTradeErrorMessage)
  if (!copy) {
    return (
      <EmptyRecord
        title="Copy"
        icon={<CopyIcon />}
        line="Open a trader and click Copy, or Try with practice money."
        hideLabel={HIDE_LABEL}
      />
    )
  }
  const name = traderName(copy)
  const { settings } = copy
  const act = (work: () => Promise<unknown>) =>
    void run(async () => {
      await work()
      await onChanged()
    })
  const actions = copyActions({ copy, busy, act, onChanged, onOpenTrader, onOpenCopy })
  const quiet = copy.status === "active" || copy.stillSells ? hearingWords(hearing) : null
  const filled = copy.copied > 0
  const status = copyStatus(copy)
  const unpriced = unpricedWords(copy)

  return (
    <RecordFrame
      avatar={<CopyIcon />}
      title={name}
      line={copy.walletLabel}
      status={status}
      hideLabel={HIDE_LABEL}
      body={
        <>
          <RecordDetails storageId="copy-trade-copy-details">
            <PropertyRows>
              <PropertyFact icon={<CirclePlayIcon />} label="Status" value={status.label} />
              <PropertyFact
                icon={<UserIcon />}
                label="Trader"
                value={
                  <Button
                    type="button"
                    variant="link"
                    size="xs"
                    className="h-auto min-w-0 px-0 font-normal"
                    onClick={() => onOpenTrader(copy.address)}
                  >
                    <span className="truncate">{name}</span>
                  </Button>
                }
              />
              <PropertyFact icon={<WalletIcon />} label="Your wallet" value={copy.walletLabel} />
              <PropertyFact
                icon={<CircleDollarSignIcon />}
                label="Money"
                value={copy.money === "practice" ? "Practice" : "Real"}
              />
              <PropertyFact
                icon={<CalendarIcon />}
                label="Started"
                value={<PropertyDate value={new Date(copy.startedAt)} time />}
              />
            </PropertyRows>
            {copyConcerns(copy).map((concern) => (
              <RecordNotice key={concern}>{concern}</RecordNotice>
            ))}
            {copy.status === "paused" ? (
              <p className="pt-2 text-sm text-muted-foreground">{pausedPositionsWords(copy.stillSells)}</p>
            ) : null}
            {quiet ? <p className="pt-2 text-sm text-muted-foreground">{quiet}</p> : null}
          </RecordDetails>

          <PanelCard
            storageId="copy-trade-copy-result"
            icon={<ScaleIcon />}
            title="Result"
            tip={`Both results are the same trades, as a percent of the ${formatWholeUsd(settings.maxOpenUsd)} you allow at once, after fees. Trades still open count at the price now. The trader's side is worked out at the prices the trader got.`}
          >
            <PropertyRows>
              <PropertyFact
                icon={<PercentIcon />}
                label="Made / lost"
                value={filled ? <ShortChange percent={copy.made} className={moneyTone(copy.made)} /> : "None"}
                tone={filled ? "plain" : "empty"}
              />
              <PropertyFact
                icon={<UserIcon />}
                label="The trader"
                value={filled ? <ShortChange percent={copy.trader} className={moneyTone(copy.trader)} /> : "None"}
                tone={filled ? "plain" : "empty"}
              />
              <PropertyFact icon={<ListChecksIcon />} label="Copied" value={copy.copied.toLocaleString("en-US")} />
              <PropertyFact icon={<BanIcon />} label="Skipped" value={copy.skipped.toLocaleString("en-US")} />
              <PropertyFact
                icon={<HourglassIcon />}
                label="Later by"
                tip="How long after the trader your copies typically filled."
                value={copy.laterMs === null ? "Not yet" : speedText(copy.laterMs)}
                tone={copy.laterMs === null ? "empty" : "plain"}
              />
              <PropertyFact
                icon={<ArrowLeftRightIcon />}
                label="Price away"
                tip="How far your price typically was from the trader's. A plus is worse than theirs."
                value={copy.priceAway === null ? "Not yet" : awayText(copy.priceAway)}
                tone={copy.priceAway === null ? "empty" : "plain"}
              />
            </PropertyRows>
            {unpriced ? <RecordNotice>{unpriced}</RecordNotice> : null}
          </PanelCard>

          <CopyMonths days={copy.days} day={day} onPickDay={onPickDay} />

          <PanelCard storageId="copy-trade-copy-choices" icon={<SlidersHorizontalIcon />} title="Choices">
            <PropertyRows>
              <PropertyFact
                icon={<CircleDollarSignIcon />}
                label="Per trade"
                value={
                  settings.percentPerTrade === null ? (
                    <ShortDollars value={settings.dollarsPerTrade} />
                  ) : (
                    copySizeWords(settings)
                  )
                }
              />
              <PropertyFact icon={<PlusIcon />} label="They add" value={COPY_ADDS_LABELS[settings.adds]} />
              <PropertyFact
                icon={<MinusIcon />}
                label="They sell part"
                value={
                  <ShortFigure
                    full={COPY_PART_SALES_LABELS[settings.partSales]}
                    short={settings.partSales === "share" ? "Same share" : "Keep all"}
                  />
                }
              />
              <PropertyFact icon={<LayersIcon />} label="Most at once" value={<ShortDollars value={settings.maxOpenUsd} />} />
              <PropertyFact icon={<GaugeIcon />} label="Top leverage" value={`${settings.maxLeverage}x`} />
              <PropertyFact
                icon={<ArrowLeftRightIcon />}
                label="Copies"
                value={COPY_SIDE_LABELS[settings.side ?? "both"]}
              />
              <PropertyFact
                icon={<ScaleIcon />}
                label="Smallest trade"
                tip="The least the trader has to put in before a trade is copied."
                value={settings.minTraderUsd ? formatWholeUsd(settings.minTraderUsd) : "Any"}
                tone={settings.minTraderUsd ? "plain" : "empty"}
              />
              <PropertyFact icon={<CoinsIcon />} label="Coins" value={coinWords(settings)} />
              <PropertyFact
                icon={<InfoIcon />}
                label="Price may move"
                value={
                  <ShortFigure
                    full={`$${Number((settings.priceAllowance * 100).toFixed(2))} in $100`}
                    short={`${Number((settings.priceAllowance * 100).toFixed(2))}%`}
                  />
                }
              />
              <PropertyFact
                icon={<CirclePauseIcon />}
                label="Pause after losing"
                value={settings.lossLimitUsd ? formatWholeUsd(settings.lossLimitUsd) : "No limit"}
                tone={settings.lossLimitUsd ? "plain" : "empty"}
              />
              <PropertyFact
                icon={<CalendarPlusIcon />}
                label="Trades a day"
                tip="The most new trades it opens from midnight to midnight in Toronto. Adds and sales never count."
                value={settings.tradesPerDay ?? "No limit"}
                tone={settings.tradesPerDay ? "plain" : "empty"}
              />
              <PropertyFact
                icon={<BanknoteArrowDownIcon />}
                label="While paused"
                tip="Still selling, a paused copy sells when the trader sells. It never buys while it is paused."
                value={settings.sellsPaused ? "Still sells" : "Does nothing"}
                tone={settings.sellsPaused ? "plain" : "empty"}
              />
              {copy.money === "practice" ? (
                <PropertyFact
                  icon={<BellIcon />}
                  label="Practice bell"
                  tip="The bell says when this copy buys and when it sells."
                  value={settings.practiceBell ? "On" : "Off"}
                  tone={settings.practiceBell ? "plain" : "empty"}
                />
              ) : null}
            </PropertyRows>
          </PanelCard>
        </>
      }
      footer={
        <RecordFooter
          kind="copy-trade-copy"
          defaults={["pause", "real", "settings", "stop"]}
          label="More for this copy"
          actions={actions}
        />
      }
    />
  )
}
