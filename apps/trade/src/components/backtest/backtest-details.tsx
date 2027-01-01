import {
  CalendarIcon,
  CandlestickChartIcon,
  CirclePlayIcon,
  CoinsIcon,
  HourglassIcon,
  TriangleAlertIcon,
  WorkflowIcon,
} from "lucide-react"

import { backtestDurationText, useBacktestClock } from "@/components/backtest/backtest-duration"
import type { BacktestCoinRow, BacktestRunView } from "@/components/backtest/backtest-run-page"
import { NameRow } from "@/components/bots/bots-record"
import { PropertyButton, PropertyDate, PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import type { RecordAction } from "@/components/shared/record-footer"
import type { RecordStatus } from "@/components/shared/record-status"
import { MADE_MONEY_DOT } from "@/lib/trade/money-tone"

/** What the Backtests table hands an open backtest: what it is called, and what can be done to it. */
export type BacktestRecord = {
  /** The name drawn in the table. */
  title: string
  /** As the table has them now: the opened run is read once and never follows a change. */
  name: string | null
  archived: boolean
  onRename: (name: string) => void
  onOpenRecipe: () => void
  /** `stop` and `onOpenChart` are the panel's own. */
  actions: (own: {
    stop?: { busy: boolean; onStop: () => void }
    onOpenChart?: () => void
  }) => RecordAction[]
}

const NAME_NOTE = "A named run is kept. An unnamed one is replaced the next time the same recipe finishes a backtest."

export function backtestStatus(run: BacktestRunView, stopping = false): RecordStatus {
  if (run.finishedAt !== null) return { label: "Finished", dot: "bg-muted-foreground" }
  return run.stopRequested || stopping
    ? { label: "Stopping", dot: "bg-muted-foreground" }
    : { label: "Running", dot: MADE_MONEY_DOT }
}

/** An open backtest's first card, on the chart and beside the table. */
export function BacktestDetails({
  run,
  coins,
  status,
  record,
}: {
  run: BacktestRunView
  coins: readonly BacktestCoinRow[]
  status: RecordStatus
  record: BacktestRecord
}) {
  const now = useBacktestClock(run.finishedAt === null)
  const failed = coins.some((coin) => coin.status === "error")
  const took = backtestDurationText({ ...run, failed }, now).replace(/^Took /, "")
  return (
    <RecordDetails storageId="backtest-details">
      <PropertyRows>
        <NameRow value={record.name ?? ""} placeholder={run.automationName} note={NAME_NOTE} onCommit={record.onRename} />
        <PropertyFact icon={<CirclePlayIcon />} label="Status" value={status.label} />
        <PropertyButton icon={<WorkflowIcon />} label="Recipe" value={run.automationName} onClick={record.onOpenRecipe} />
        <PropertyFact icon={<CandlestickChartIcon />} label="Candles" value={run.spec.interval} />
        <PropertyFact icon={<CoinsIcon />} label="Coins" value={coins.length.toLocaleString("en-US")} />
        <PropertyFact icon={<CalendarIcon />} label="Ran" value={<PropertyDate value={new Date(run.createdAt)} time />} />
        <PropertyFact icon={<HourglassIcon />} label="Took" value={took} />
        {record.archived ? <PropertyFact icon={<TriangleAlertIcon />} label="Archived" value="Yes" /> : null}
      </PropertyRows>
    </RecordDetails>
  )
}
