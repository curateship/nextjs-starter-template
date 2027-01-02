import type * as React from "react"
import {
  CalendarIcon,
  CalendarOffIcon,
  CandlestickChartIcon,
  CircleDollarSignIcon,
  CirclePlayIcon,
  LandmarkIcon,
  MessageSquareTextIcon,
  TypeIcon,
  WalletIcon,
} from "lucide-react"

import { PropertyButton, PropertyDate, PropertyFact, PropertyLong, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { RecordNotice, type RecordStatus } from "@/components/shared/record-status"
import type { FlowRunReport } from "@/lib/api/trade/flow-runs"
import { botStoppedItself } from "@/lib/bots/bot-needs"

/** A bot's first card. Its name is its recipe's, so a click on it opens the canvas. */
export function BotDetails({
  report: { head, spec },
  status,
  needsYou,
  onOpenCanvas,
  result,
}: {
  report: FlowRunReport
  status: RecordStatus
  /** It stopped itself and its recipe has not run since, so its dot is orange. */
  needsYou: boolean
  onOpenCanvas: () => void
  /** How it has done so far, in a tab of its own. */
  result: React.ReactNode
}) {
  const why = head.stoppedReason ?? "The bot stopped without giving a reason."
  return (
    <RecordDetails
      storageId="bot-details"
      tabs={[
        {
          key: "general",
          name: "General",
          lines: (
            <>
              {needsYou ? <RecordNotice>{`It stopped by itself. ${why}`}</RecordNotice> : null}
              <PropertyRows>
                <PropertyButton icon={<TypeIcon />} label="Name" value={head.automationName} onClick={onOpenCanvas} />
                <PropertyFact icon={<CirclePlayIcon />} label="Status" value={status.label} />
                {botStoppedItself(head) ? (
                  <PropertyLong icon={<MessageSquareTextIcon />} label="Why it stopped">
                    {why}
                  </PropertyLong>
                ) : null}
                <PropertyFact icon={<WalletIcon />} label="Wallet" value={head.walletLabel} />
                <PropertyFact icon={<CircleDollarSignIcon />} label="Money" value={head.real ? "Real" : "Practice"} />
                <PropertyFact icon={<LandmarkIcon />} label="Protocol" value={head.venue} />
                <PropertyFact icon={<CandlestickChartIcon />} label="Candles" value={spec.strategy.interval} />
                <PropertyFact
                  icon={<CalendarIcon />}
                  label="Started"
                  value={<PropertyDate value={new Date(head.startedAt)} time />}
                />
                {head.stoppedAt === null ? null : (
                  <PropertyFact
                    icon={<CalendarOffIcon />}
                    label="Stopped"
                    value={<PropertyDate value={new Date(head.stoppedAt)} time />}
                  />
                )}
              </PropertyRows>
            </>
          ),
        },
        { key: "result", name: "Result", lines: result },
      ]}
    />
  )
}
