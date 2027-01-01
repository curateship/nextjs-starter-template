import * as React from "react"
import { ActivityIcon, CoinsIcon, CpuIcon, EarIcon, HourglassIcon, RefreshCwIcon, UsersIcon } from "lucide-react"

import { useKeptFresh } from "@/components/copy-trade/use-kept-fresh"
import { FactRow, OnOffRow } from "@/components/trade/setting-rows"
import { getCopyTradeErrorMessage, loadListenState, switchListening } from "@/lib/api/trade/copy-trade"
import { hearingNow, hearingWords } from "@/lib/copy-trade/listen-state"
import { formatDuration, formatTimeAgo } from "@/lib/format/format-time"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"

type Listening = Awaited<ReturnType<typeof loadListenState>>

/**
 * The Listening tab of Copy trade's left ⋮ (Tyler, 1 Jan 2027: "Listening
 * should be its own tab"): the switch, then what the engine hears while it is
 * on.
 */
export function CopyTradeListening() {
  const { data, error, retry, setData } = useLoad(loadListenState, getCopyTradeErrorMessage)
  const [run, busy] = useAsyncAction(getCopyTradeErrorMessage)
  return (
    <div className="grid p-1.5">
      <OnOffRow
        icon={<EarIcon />}
        label="Listen to every coin"
        tip="Hears every trade on Hyperliquid as it happens, stocks included, and keeps the ones made by traders you copy or have as a favorite. Off, nothing is copied and favorites send no notices."
        on={data?.listen ?? null}
        busy={busy}
        onRetry={error ? retry : undefined}
        onChange={(next) =>
          void run(async () => {
            await switchListening(next)
            setData(await loadListenState())
          })
        }
      />
      {data?.listen ? <WhatItHears saved={data} /> : null}
    </div>
  )
}

const figure = (value: number) => value.toLocaleString("en-US")

function WhatItHears({ saved }: { saved: Listening }) {
  const { listen, state } = useKeptFresh(saved, loadListenState)
  // The age of what the engine said moves on with every read above.
  const [now, setNow] = React.useState(() => Date.now())
  React.useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 5_000)
    return () => window.clearInterval(timer)
  }, [])
  const hearing = hearingNow(listen, state, now)
  const quiet = hearingWords(hearing)
  const seconds = state.startedAt === null ? 0 : (now - state.startedAt) / 1_000
  return (
    <>
      {quiet ? <p className="px-1.5 py-1 text-sm text-muted-foreground">{quiet}</p> : null}
      {hearing === "hearing" || hearing === "down" ? (
        <>
          {state.openSince === null ? null : (
            <FactRow icon={<HourglassIcon />} label="Listening" value={`For ${formatDuration(now - state.openSince)}`} />
          )}
          {state.heardAt === null ? null : (
            <FactRow icon={<HourglassIcon />} label="Last trade" value={formatTimeAgo(new Date(state.heardAt))} />
          )}
          <FactRow icon={<ActivityIcon />} label="Trades" value={figure(state.trades)} />
          {seconds >= 60 ? (
            <FactRow icon={<ActivityIcon />} label="A second" value={`About ${figure(Math.round(state.trades / seconds))}`} />
          ) : null}
          <FactRow icon={<ActivityIcon />} label="Busiest second" value={figure(state.busiestSecond)} />
          <FactRow icon={<CoinsIcon />} label="Coins" value={figure(state.coins)} />
          {state.unheard > 0 ? (
            <FactRow icon={<CoinsIcon />} label="Not heard yet" value={figure(state.unheard)} tip="Hyperliquid refused these when the line opened. Trade asks again every 30 seconds." />
          ) : null}
          <FactRow icon={<UsersIcon />} label="Copied" value={figure(state.copied)} />
          <FactRow icon={<UsersIcon />} label="Favorites" value={figure(state.followed)} />
          <FactRow icon={<RefreshCwIcon />} label="Reconnected" value={`${figure(state.drops)} ${state.drops === 1 ? "time" : "times"}`} />
          <FactRow icon={<CpuIcon />} label="Processor" value={`${state.cpuPercent.toFixed(1)}% of a core`} tip="What the whole trading engine uses, of one processor core." />
          <FactRow icon={<CpuIcon />} label="Memory" value={`${figure(Math.round(state.memoryMb))} MB at most`} tip="What the whole trading engine uses." />
        </>
      ) : null}
      {state.problem ? <p className="px-1.5 py-1 text-sm text-amber-700 dark:text-amber-300">{state.problem}</p> : null}
    </>
  )
}
