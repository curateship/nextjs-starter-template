import { ChartLineIcon, FlaskConicalIcon } from "lucide-react"

import { BacktestDetails, backtestStatus, type BacktestRecord } from "@/components/backtest/backtest-details"
import type { BacktestCoinRow, BacktestRunView } from "@/components/backtest/backtest-run-page"
import { BacktestStatsPanel } from "@/components/backtest/backtest-stats-panel"
import { useBacktestFigures } from "@/components/backtest/use-backtest-figures"
import { RecordFrame } from "@/components/crm/record-frame"
import { PanelCard } from "@/components/shared/panel-card"
import { RecordFooter } from "@/components/shared/record-footer"
import { backtestMeter } from "@/lib/trade/backtest/progress"
import { resultSummary } from "@/lib/trade/backtest/result"

/**
 * A line picked in the Backtests table: its Details and Result on the right,
 * and Open chart in the footer, which opens its chart and graph in the middle
 * (Tyler, 10 Nov 2026: "clicking on the table item should open up the right
 * panel to show the results and in the footer have a button to click on to
 * show the chart and graph").
 */
export function BacktestPreviewPanel({
  run,
  coins,
  record,
  onOpen,
}: {
  run: BacktestRunView
  coins: BacktestCoinRow[]
  record: BacktestRecord
  /** Opens the chart and graph in the middle. */
  onOpen: () => void
}) {
  const { window, graphStats } = useBacktestFigures(run)
  const done = run.finishedAt !== null
  const meter = backtestMeter(coins)
  const status = backtestStatus(run)
  return (
    <RecordFrame
      avatar={<FlaskConicalIcon />}
      title={record.title}
      status={status}
      hideLabel="Hide the backtest"
      footer={
        <RecordFooter
          kind="bots-backtest"
          // The recipe's canvas beside the chart (Tyler, 11 Nov 2026: "Add
          // another button called "Open canvas" here").
          defaults={["canvas", "chart"]}
          label="More for this backtest"
          actions={record.actions({ onOpenChart: onOpen })}
        />
      }
      body={
        <>
      <BacktestDetails run={run} coins={coins} status={status} record={record} />
      <PanelCard storageId="backtest-result" icon={<ChartLineIcon />} title="Result">
        <BacktestStatsPanel
          summary={resultSummary(run.summary)}
          result={run.result}
          spec={run.spec}
          stats={graphStats}
          window={window}
          coinsTotal={coins.length}
          progress={meter.value}
          progressText={meter.text}
          running={!done}
        />
      </PanelCard>
        </>
      }
    />
  )
}
