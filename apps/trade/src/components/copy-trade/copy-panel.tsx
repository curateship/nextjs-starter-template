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
  PauseIcon,
  PercentIcon,
  PlayIcon,
  ScaleIcon,
  Settings2Icon,
  SlidersHorizontalIcon,
  SquareIcon,
  UserIcon,
  WalletIcon,
} from "lucide-react"

import { ChangeCopyView, COPY_DROPDOWN_WIDTH, StopCopyView } from "@/components/copy-trade/copy-dropdown"
import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyDate, PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { RecordFooter, type RecordAction } from "@/components/shared/record-footer"
import { Button } from "@/components/ui/button"
import { getCopyTradeErrorMessage, pauseCopy, resumeCopy } from "@/lib/api/trade/copy-trade"
import type { CopyListRow } from "@/lib/copy-trade/copies"
import { coinWords } from "@/lib/copy-trade/copy-form"
import { COPY_STATUS_LABELS } from "@/lib/copy-trade/copy-status"
import { hearingWords, type Hearing } from "@/lib/copy-trade/listen-state"
import { awayText, speedText } from "@/lib/copy-trade/sort-copies"
import { traderName } from "@/lib/copy-trade/trader-names"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { COPY_SIDE_LABELS } from "@/lib/trade/copy/copy-rules"
import { formatChange, formatWholeUsd } from "@/lib/trade/format"
import { moneyTone } from "@/lib/trade/money-tone"
import { cn } from "@/lib/utils"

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
  const actions: RecordAction[] =
    copy.status === "stopped"
      ? [
          {
            tick: "trader",
            label: "Open the trader",
            short: "Trader",
            icon: UserIcon,
            primary: true,
            act: () => onOpenTrader(copy.address),
          },
        ]
      : [
          copy.status === "paused"
            ? {
                tick: "pause",
                label: "Resume",
                icon: PlayIcon,
                primary: true,
                busy,
                act: () => act(() => resumeCopy(copy.id)),
              }
            : {
                tick: "pause",
                label: "Pause",
                icon: PauseIcon,
                primary: true,
                busy,
                act: () => act(() => pauseCopy(copy.id)),
              },
          {
            tick: "settings",
            label: "Change settings",
            short: "Settings",
            icon: Settings2Icon,
            width: COPY_DROPDOWN_WIDTH,
            view: (dropdown) => <ChangeCopyView dropdown={dropdown} copy={copy} onSaved={onChanged} />,
          },
          {
            tick: "stop",
            label: "Stop copying",
            short: "Stop",
            icon: SquareIcon,
            destructive: true,
            width: COPY_DROPDOWN_WIDTH,
            view: (dropdown) => <StopCopyView dropdown={dropdown} copy={copy} name={name} onStopped={onChanged} />,
          },
        ]
  const quiet = copy.status === "active" ? hearingWords(hearing) : null
  const filled = copy.copied > 0

  return (
    <RecordFrame
      avatar={<CopyIcon />}
      title={name}
      line={copy.walletLabel}
      hideLabel={HIDE_LABEL}
      body={
        <>
          <RecordDetails storageId="copy-trade-copy-details">
            <PropertyRows>
              <PropertyFact icon={<CirclePlayIcon />} label="Status" value={COPY_STATUS_LABELS[copy.status]} />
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
            {copy.why ? <p className="pt-2 text-sm text-amber-700 dark:text-amber-300">{copy.why}</p> : null}
            {quiet ? <p className="pt-2 text-sm text-amber-700 dark:text-amber-300">{quiet}</p> : null}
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
                label="Made"
                value={
                  <span className={cn(filled && moneyTone(copy.made))}>
                    {filled ? formatChange(copy.made / 100) : "Nothing yet"}
                  </span>
                }
                tone={filled ? "plain" : "empty"}
              />
              <PropertyFact
                icon={<UserIcon />}
                label="The trader"
                value={
                  <span className={cn(filled && moneyTone(copy.trader))}>
                    {filled ? formatChange(copy.trader / 100) : "Nothing yet"}
                  </span>
                }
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
                value={formatWholeUsd(settings.dollarsPerTrade)}
              />
              <PropertyFact icon={<LayersIcon />} label="Most at once" value={formatWholeUsd(settings.maxOpenUsd)} />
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
                value={`$${Number((settings.priceAllowance * 100).toFixed(2))} in $100`}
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
