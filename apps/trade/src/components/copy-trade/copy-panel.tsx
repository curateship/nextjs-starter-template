import {
  ArrowLeftRightIcon,
  BanIcon,
  CalendarIcon,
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
  PercentIcon,
  ScaleIcon,
  SlidersHorizontalIcon,
  UserIcon,
  WalletIcon,
} from "lucide-react"

import { copyActions } from "@/components/copy-trade/copy-actions"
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
import { copyConcerns, copyStatus } from "@/lib/copy-trade/copy-needs"
import { hearingWords, type Hearing } from "@/lib/copy-trade/listen-state"
import { awayText, speedText } from "@/lib/copy-trade/sort-copies"
import { traderName } from "@/lib/copy-trade/trader-names"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { COPY_SIDE_LABELS } from "@/lib/trade/copy/copy-rules"
import { formatWholeUsd } from "@/lib/trade/format"
import { moneyTone } from "@/lib/trade/money-tone"

const HIDE_LABEL = "Hide the copy"

/** One copy on the right: how it stands, how it did beside the trader, and its choices. */
export function CopyPanel({
  copy,
  hearing,
  onChanged,
  onOpenTrader,
}: {
  /** None while the table has no rows. */
  copy: CopyListRow | undefined
  hearing: Hearing
  onChanged: () => Promise<unknown>
  onOpenTrader: (address: string) => void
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
  const actions = copyActions({ copy, busy, act, onChanged, onOpenTrader })
  const quiet = copy.status === "active" ? hearingWords(hearing) : null
  const filled = copy.copied > 0
  const status = copyStatus(copy)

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
            {quiet ? <p className="pt-2 text-sm text-muted-foreground">{quiet}</p> : null}
          </RecordDetails>

          <PanelCard
            storageId="copy-trade-copy-result"
            icon={<ScaleIcon />}
            title="Result"
            tip={`Both results are the same trades, as a percent of the ${formatWholeUsd(settings.maxOpenUsd)} you allow at once, after fees. The trader's side is worked out at the prices the trader got.`}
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
          </PanelCard>

          <PanelCard storageId="copy-trade-copy-choices" icon={<SlidersHorizontalIcon />} title="Choices">
            <PropertyRows>
              <PropertyFact
                icon={<CircleDollarSignIcon />}
                label="Per trade"
                value={<ShortDollars value={settings.dollarsPerTrade} />}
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
            </PropertyRows>
          </PanelCard>
        </>
      }
      footer={
        <RecordFooter
          kind="copy-trade-copy"
          defaults={["pause", "settings", "stop"]}
          label="More for this copy"
          actions={actions}
        />
      }
    />
  )
}
