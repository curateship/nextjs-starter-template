import * as React from "react"
import {
  ActivityIcon,
  BanknoteIcon,
  CirclePlayIcon,
  CpuIcon,
  HeartPulseIcon,
  HourglassIcon,
  InfoIcon,
  LayersIcon,
  ListChecksIcon,
  PackageIcon,
  RadioIcon,
  ServerIcon,
  ShieldCheckIcon,
  UsersIcon,
} from "lucide-react"

import { DropdownView, QuestionView } from "@/components/shared/dropdown-view"
import { MenuBand } from "@/components/shared/notes/menu-views"
import { PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import { BoxRow, ChoiceRow, FactRow, OnOffRow } from "@/components/trade/setting-rows"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import {
  changeRealMoneySwitch,
  changeWorkerSwitch,
  getWorkersErrorMessage,
  loadWorkers,
  restartWorker,
} from "@/lib/api/trade/workers"
import {
  getTradingEngineSettingsErrorMessage,
  loadTradingEngineSettingsPage,
  type TradingEngineSettingsPage,
} from "@/lib/api/trade/trading-engine-settings"
import { useLoad } from "@/lib/hooks/use-load"
import { formatRelativeTime } from "@/lib/format/format-time"
import { saveRememberedOrderStyle } from "@/lib/api/trade/quick-order"
import type { OrderStyle } from "@/lib/trade/order-style"
import { WARNING } from "@/lib/trade/money-tone"
import { showErrorToast } from "@/lib/toast/error-toast"
import {
  WORKER_STATE_LABELS,
  type WorkersDashboard,
  type WorkerState,
  type WorkerStatus,
} from "@/lib/trade/workers"
import { cn } from "@/lib/utils"
import { LiquidationWarningRow } from "@/components/workers/liquidation-warning-settings"
import { AsterMarginRows } from "@/components/workers/aster-margin-settings"

/**
 * Is the trading engine running, the two switches for it, and the real-money
 * permission.
 *
 * The engine is a separate program from the website, so "is it up?" is a real
 * question with a real answer, and until this existed there was nowhere to ask
 * it. It works entirely off what the engine writes down every few seconds: a
 * copy that has died stops writing, and this says so rather than leaving you to
 * notice that a trade did not happen.
 *
 * A row of Trade's left ⋮ (Tyler, 1 Jan 2027: "move settings from settings page
 * into 3 panels dashboard 3 dot dropdown"). It is read as it opens, and the
 * switches and the engine's state are read again while it stays open. Each
 * question takes the view's place in the same box. When the engine was down and
 * what it got wrong are Overview widgets (`engine-log-widgets.tsx`).
 */

/** Often enough that a stopped engine is noticed, rarely enough to be cheap. */
const REFRESH_MS = 5_000

const STATE_DOT: Record<WorkerState, string> = {
  running: "bg-emerald-600 dark:bg-emerald-400",
  idle: "bg-muted-foreground",
  paused: "bg-amber-500",
  off: "bg-muted-foreground",
  offline: "bg-destructive",
}

export function TradingEngineView({ onLeave }: { onLeave: () => void }) {
  const { data, error, retry } = useLoad(
    loadTradingEngineSettingsPage,
    getTradingEngineSettingsErrorMessage
  )
  if (data) return <EngineSettings start={data} onLeave={onLeave} />
  return (
    <DropdownView title="Trading engine" onLeave={onLeave}>
      {error ? (
        <ErrorRow message={error} onRetry={retry} />
      ) : (
        <LoadingRow label="Reading the trading engine" />
      )}
    </DropdownView>
  )
}

function EngineSettings({
  start,
  onLeave,
}: {
  start: TradingEngineSettingsPage
  onLeave: () => void
}) {
  const [data, setData] = React.useState<WorkersDashboard>(start.workers)
  const [busy, setBusy] = React.useState(false)
  const [orderStyle, setOrderStyle] = React.useState<OrderStyle>(
    start.orderStyle
  )
  // Kept here, because a question takes the boxes' place and they come back
  // afterwards from this.
  const [warning, setWarning] = React.useState(start.liquidationWarning)
  const [styleBusy, setStyleBusy] = React.useState(false)
  const [dismissedError, setDismissedError] = React.useState<string | null>(
    null
  )

  const changeStyle = async (next: OrderStyle) => {
    const was = orderStyle
    setOrderStyle(next)
    setStyleBusy(true)
    try {
      await saveRememberedOrderStyle(next)
    } catch (error) {
      setOrderStyle(was)
      showErrorToast(getWorkersErrorMessage(error))
    } finally {
      setStyleBusy(false)
    }
  }

  React.useEffect(() => {
    let stopped = false
    const read = () =>
      void loadWorkers()
        .then((next) => {
          if (!stopped) setData(next)
        })
        // A refresh that fails is not worth interrupting anybody for — the next
        // is five seconds away, and Status says when the engine was last heard from.
        .catch(() => {})

    const timer = window.setInterval(read, REFRESH_MS)
    return () => {
      stopped = true
      window.clearInterval(timer)
    }
  }, [])

  const flip = async (
    worker: WorkerStatus,
    change: { enabled: boolean } | { paused: boolean }
  ) => {
    setBusy(true)
    try {
      setData(await changeWorkerSwitch({ kind: worker.kind, change }))
    } catch (thrown) {
      showErrorToast(getWorkersErrorMessage(thrown))
    } finally {
      setBusy(false)
    }
  }

  // Which worker the Restart question is open for, and whether the request
  // is on its way. The question owns the consequence sentence. Status then
  // says "Restarting" until the engine picks the mark up at the top of its
  // next pass.
  const [restartAsking, setRestartAsking] = React.useState<WorkerStatus | null>(
    null
  )
  const [restartBusy, setRestartBusy] = React.useState(false)

  const confirmRestart = async () => {
    if (!restartAsking) return
    setRestartBusy(true)
    try {
      setData(await restartWorker(restartAsking.kind))
      setRestartAsking(null)
    } catch (thrown) {
      showErrorToast(getWorkersErrorMessage(thrown))
    } finally {
      setRestartBusy(false)
    }
  }

  const flipRealMoney = async (on: boolean) => {
    setBusy(true)
    try {
      setData(await changeRealMoneySwitch(on))
    } catch (thrown) {
      showErrorToast(getWorkersErrorMessage(thrown))
    } finally {
      setBusy(false)
    }
  }

  // The switch that is asking first. Engine off, Trading off and Real money
  // on can each stop live trading or start spending real money, so one slip
  // of the mouse must not do it. The switch keeps showing its old value while
  // the question is open. The safe direction of each stays one click.
  const [switchAsking, setSwitchAsking] = React.useState<SwitchQuestion | null>(
    null
  )
  const [switchBusy, setSwitchBusy] = React.useState(false)

  const confirmSwitch = async () => {
    if (!switchAsking) return
    setSwitchBusy(true)
    try {
      if (switchAsking.kind === "real-money-on") await flipRealMoney(true)
      else
        await flip(
          switchAsking.worker,
          switchAsking.kind === "engine-off"
            ? { enabled: false }
            : { paused: true }
        )
    } finally {
      setSwitchBusy(false)
      setSwitchAsking(null)
    }
  }

  if (restartAsking) {
    return (
      <QuestionView
        title={`Restart ${restartAsking.label}?`}
        description="The engine will finish its current pass, stop, and be started again by the server. Watched orders are not worked for a few seconds."
        confirmLabel="Restart"
        destructive={false}
        busy={restartBusy}
        onLeave={() => setRestartAsking(null)}
        onConfirm={() => void confirmRestart()}
      />
    )
  }
  if (switchAsking) {
    return (
      <QuestionView
        {...SWITCH_QUESTIONS[switchAsking.kind]}
        busy={switchBusy}
        onLeave={() => setSwitchAsking(null)}
        onConfirm={() => void confirmSwitch()}
      />
    )
  }

  // `WORKER_KINDS` has the one, and the server always answers for it.
  const worker = data.workers[0]
  const figures = Object.fromEntries(worker.figures.map((figure) => [figure.label, figure.value]))
  const feeds = priceFeeds(figures.Prices ?? "Not reported")
  const errorKey = `${worker.kind}:${worker.startedAt}:${worker.latestErrorAt}`

  return (
    <DropdownView
      title="Trading engine"
      flush
      onLeave={onLeave}
      footer={
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => setRestartAsking(worker)}>
          Restart
        </Button>
      }
    >
      <div className="grid grid-cols-[minmax(0,1fr)] p-1.5">
        <StatusRow
          worker={worker}
          downFeeds={feeds.filter((feed) => feed.detail && !feed.live).map((feed) => feed.name)}
          error={errorKey === dismissedError ? null : worker.latestError}
          onDismiss={() => setDismissedError(errorKey)}
        />
        <OnOffRow
          icon={<CpuIcon />}
          label="Engine"
          tip="The program that buys the rungs, fires the stops and places the exits, whether or not the app is open."
          on={worker.enabled}
          busy={busy}
          onChange={(on) => (on ? void flip(worker, { enabled: true }) : setSwitchAsking({ kind: "engine-off", worker }))}
        />
        {worker.enabled ? (
          <OnOffRow
            icon={<CirclePlayIcon />}
            label="Trading"
            tip="Off keeps the engine running but places no orders. Stops drawn as lines on the chart still close their positions."
            on={!worker.paused}
            busy={busy}
            onChange={(on) => (on ? void flip(worker, { paused: false }) : setSwitchAsking({ kind: "trading-off", worker }))}
          />
        ) : (
          <FactRow icon={<CirclePlayIcon />} label="Trading" value="Off" empty tip="Switch the engine on first." />
        )}
      </div>

      <MenuBand storageId="trade-engine-safety" icon={<ShieldCheckIcon />} title="Safety">
        {data.realMoney.masterAllowed ? (
          <OnOffRow
            icon={<BanknoteIcon />}
            label="Real money"
            tip="Off refuses every real order. Practice and testnet always work. Only ever on in one place at a time."
            on={data.realMoney.enabled}
            busy={busy}
            onChange={(on) => (on ? setSwitchAsking({ kind: "real-money-on" }) : void flipRealMoney(false))}
          />
        ) : (
          <FactRow icon={<BanknoteIcon />} label="Real money" value="Locked off" empty tip="The server has locked real money off." />
        )}
        <LiquidationWarningRow saved={warning} onSaved={setWarning} />
      </MenuBand>

      <MenuBand storageId="trade-engine-orders" icon={<ListChecksIcon />} title="Orders">
        <ChoiceRow
          icon={<HourglassIcon />}
          label="Plain orders"
          tip="A right-clicked buy or sell either sits on the exchange until it fills, or waits here until the price is reached. Ladders and grids are always watched."
          options={ORDER_STYLES}
          selected={orderStyle}
          busy={styleBusy}
          onPick={(next) => void changeStyle(next)}
        />
        <AsterMarginRows initialWallets={start.asterMargins} />
      </MenuBand>

      <MenuBand storageId="trade-engine-details" icon={<InfoIcon />} title="Details">
        <div className="px-2">
          <PropertyRows>
            <PropertyFact icon={<ActivityIcon />} label="Doing now" value={doingNow(worker)} />
            <PropertyFact
              icon={<HourglassIcon />}
              label="Running since"
              value={worker.startedAt ? formatRelativeTime(worker.startedAt) : "None"}
            />
            <PropertyFact icon={<LayersIcon />} label="Ladders" value={figures["Ladders working"] ?? "None"} />
            <PropertyFact icon={<HeartPulseIcon />} label="Last heard" value={lastHeard(worker)} />
            <PropertyFact icon={<ServerIcon />} label="Where" value={worker.host ?? "None"} />
            <PropertyFact icon={<PackageIcon />} label="Build" value={figures.Build ?? "Not reported"} />
            <PropertyFact icon={<UsersIcon />} label="Copies alive" value={figures["Copies alive"] ?? "None"} />
            {feeds.map((feed) => (
              <PropertyFact
                key={feed.name}
                icon={<RadioIcon />}
                label={feed.detail ? feed.name : "Prices"}
                value={feed.detail || feed.name}
                tone={feed.detail && !feed.live ? "missing" : "plain"}
              />
            ))}
          </PropertyRows>
        </div>
      </MenuBand>
    </DropdownView>
  )
}

const ORDER_STYLES: readonly { value: OrderStyle; label: string; short: string }[] = [
  { value: "rest", label: "Rests on the exchange", short: "On exchange" },
  { value: "watch", label: "Watched by the engine", short: "Watched" },
]

/**
 * How the engine stands, as one coloured dot and a word, the way an open
 * record does. What it means, and anything wrong, is in the small box it drops
 * (Tyler, 1 Jan 2027, of the badge and the red box: "This needs better
 * placement").
 */
function StatusRow({
  worker,
  downFeeds,
  error,
  onDismiss,
}: {
  worker: WorkerStatus
  downFeeds: readonly string[]
  error: string | null
  onDismiss: () => void
}) {
  // Red stays red: orange is for an engine that runs with something wrong.
  const running = worker.state !== "offline" && worker.state !== "off"
  const needsLook = running && (downFeeds.length > 0 || error !== null)
  const words = worker.restartRequested ? "Restarting" : WORKER_STATE_LABELS[worker.state]
  return (
    <BoxRow
      icon={<ActivityIcon />}
      label="Status"
      value={needsLook ? `${words}, needs a look` : words}
      dot={needsLook ? "bg-amber-500" : STATE_DOT[worker.state]}
    >
      <p className="text-sm">{stateWords(worker)}</p>
      {downFeeds.length > 0 ? (
        <p className={cn("text-sm", WARNING)}>
          {downFeeds.join(", ")} prices are not live.
        </p>
      ) : null}
      {error ? (
        <div className="grid gap-2 border-t pt-3">
          <p className="text-sm wrap-anywhere text-destructive">Last error: {error}</p>
          <Button type="button" variant="outline" size="sm" className="justify-self-end" onClick={onDismiss}>
            Dismiss
          </Button>
        </div>
      ) : null}
    </BoxRow>
  )
}

function stateWords(worker: WorkerStatus): string {
  const heard = worker.lastSeenAt ? ` Last heard from ${lastHeard(worker)}.` : ""
  switch (worker.state) {
    case "offline":
      return worker.lastSeenAt
        ? `Nothing has run since ${lastHeard(worker)}. Ladders are not being worked. No rung will buy and no stop will fire until the engine starts again.`
        : "The engine has never run. Ladders are not being worked. No rung will buy and no stop will fire until the engine starts."
    case "off":
      return "Switched off. It stays off until you switch it back on."
    case "paused":
      return `Running, but placing no orders.${heard}`
    case "idle":
      return `Running, with nothing to work right now.${heard}`
    case "running":
      return `Running and working your orders.${heard}`
  }
}

type SwitchQuestion =
  | { kind: "engine-off"; worker: WorkerStatus }
  | { kind: "trading-off"; worker: WorkerStatus }
  | { kind: "real-money-on" }

/**
 * What each risky switch says before it moves. With the engine off or trading
 * paused, the engine's pass skips orders and price alerts and only closes
 * positions whose stop is a line drawn on the chart (`ladder-worker.ts`).
 */
const SWITCH_QUESTIONS: Record<
  SwitchQuestion["kind"],
  { title: string; description: string; confirmLabel: string }
> = {
  "engine-off": {
    title: "Switch the engine off?",
    description:
      "Running grids and ladders stop placing orders, and price alerts stop firing, until you switch this back on. Stops drawn as lines on the chart still close their positions.",
    confirmLabel: "Switch off",
  },
  "trading-off": {
    title: "Pause trading?",
    description:
      "Running grids and ladders stop placing orders, and price alerts stop firing, until you switch this back on. Stops drawn as lines on the chart still close their positions.",
    confirmLabel: "Pause trading",
  },
  "real-money-on": {
    title: "Switch real money on?",
    description:
      "Orders on real wallets go to the exchange and spend real money. Only have this on in one place at a time.",
    confirmLabel: "Switch on",
  },
}

function doingNow(worker: WorkerStatus): string {
  return worker.restartRequested ? "Restart requested" : worker.activity
}

function lastHeard(worker: WorkerStatus): string {
  return worker.lastSeenAt ? formatRelativeTime(worker.lastSeenAt) : "Never"
}

function priceFeeds(value: string) {
  return value.split(" · ").map((feed) => {
    const [name, ...rest] = feed.split(": ")
    // With no feed reported yet, the whole figure is these two words.
    const detail =
      rest.join(": ") || (!name || name === "Not reported" ? "" : "Not reported")
    return { name, detail, live: detail.startsWith("live") }
  })
}
