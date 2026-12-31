import * as React from "react"
import { ActivityIcon, CoinsIcon, CpuIcon, HourglassIcon, RefreshCwIcon, UsersIcon } from "lucide-react"

import { useTradePageTitle } from "@/app/page-title"
import { useKeptFresh } from "@/components/copy-trade/use-kept-fresh"
import { QuestionDropdown } from "@/components/shared/clicked-dropdown"
import { PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import { Card, CardContent, CardDescription, CardGroup, CardHeader, CardTitle } from "@/components/ui/card"
import { ErrorRow } from "@/components/ui/error-row"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { LoadingRow } from "@/components/ui/loading-row"
import { Switch } from "@/components/ui/switch"
import {
  getCopyTradeErrorMessage,
  loadListenState,
  loadSettings,
  saveListRules,
  saveNewCopyChoices,
  switchListening,
  switchRealMoney,
} from "@/lib/api/trade/copy-trade"
import type { CopyDefaults } from "@/lib/copy-trade/copy-defaults"
import { hearingNow, hearingWords, type ListenState } from "@/lib/copy-trade/listen-state"
import type { TraderRules } from "@/lib/copy-trade/rules"
import {
  LIST_SETTINGS,
  NEW_COPY_SETTINGS,
  newCopyProblem,
  readNumber,
  shownNumber,
  STYLE_SETTINGS,
  type NumberSetting,
} from "@/lib/copy-trade/settings-fields"
import { formatDateTime, formatTimeAgo } from "@/lib/format/format-time"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useAutoSave } from "@/lib/hooks/use-auto-save"
import { useLoad } from "@/lib/hooks/use-load"

/**
 * Settings, Copy trade (Tyler, 30 Dec 2026: "Remove all of it, in this task",
 * of the fee and its screen; the list's rules and the real-money switch live
 * here). Every number saves by itself. The two switches save on the click, and
 * real money asks first.
 */
export default function CopyTradeSettings() {
  useTradePageTitle("Settings")
  const { data, error, retry } = useLoad(loadSettings, getCopyTradeErrorMessage)
  if (!data) {
    return (
      <Card>
        <CardContent>
          {error ? <ErrorRow message={error} onRetry={retry} /> : <LoadingRow label="Reading Copy trade's settings" />}
        </CardContent>
      </Card>
    )
  }
  return (
    <CardGroup>
      <NumbersCard
        title="The list"
        description="Who is ranked in Copy trade. A change counts the next time the table is opened."
        settings={LIST_SETTINGS}
        saved={data.rules}
        onSave={saveListRules}
      />
      <NumbersCard
        title="Style labels"
        description="Where the labels under Style start and stop."
        settings={STYLE_SETTINGS}
        saved={data.rules}
        onSave={saveListRules}
      />
      <NumbersCard
        title="New copies start with"
        description="What the Copy dropdown is filled in with, and what Try with practice money uses. Copies already running keep their own."
        settings={NEW_COPY_SETTINGS}
        saved={data.copies}
        problem={newCopyProblem}
        onSave={saveNewCopyChoices}
      />
      <RealMoneyCard saved={data.realMoney} />
      <ListenCard saved={data.listening} />
    </CardGroup>
  )
}

/** A card of numbers that save by themselves, and only the ones that changed. */
function NumbersCard<Saved extends TraderRules | CopyDefaults>({
  title,
  description,
  settings,
  saved: first,
  problem,
  onSave,
}: {
  title: string
  description: string
  settings: NumberSetting<keyof Saved & string>[]
  saved: Saved
  /** What is wrong with the numbers taken together. */
  problem?: (values: Saved) => string | null
  onSave: (change: Partial<Saved>) => Promise<unknown>
}) {
  const id = React.useId()
  const savedRef = React.useRef(first)
  const [start] = React.useState(() =>
    Object.fromEntries(settings.map((one) => [one.key, shownNumber(one, first[one.key] as number | null)]))
  )
  /** What the boxes say, or the first thing wrong with them. */
  const read = (typed: Record<string, string>): { values: Partial<Saved> } | { problem: string } => {
    const values: Record<string, number | null> = {}
    for (const one of settings) {
      const answer = readNumber(one, typed[one.key])
      if ("problem" in answer) return { problem: `${one.label}: ${answer.problem}` }
      values[one.key] = answer.value
    }
    const wrong = problem?.({ ...first, ...values } as Saved)
    return wrong ? { problem: wrong } : { values: values as Partial<Saved> }
  }
  const { value: typed, change } = useAutoSave(start, {
    save: async (next) => {
      const answer = read(next)
      if ("problem" in answer) return false
      const changed = Object.fromEntries(
        Object.entries(answer.values).filter(([key, value]) => value !== savedRef.current[key as keyof Saved])
      ) as Partial<Saved>
      if (Object.keys(changed).length === 0) return
      await onSave(changed)
      savedRef.current = { ...savedRef.current, ...changed }
    },
    describeError: getCopyTradeErrorMessage,
    blockedReason: (next) => {
      const answer = read(next)
      return "problem" in answer ? answer.problem : null
    },
  })
  const together = settings.every((one) => "value" in readNumber(one, typed[one.key])) ? read(typed) : null

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="grid items-start gap-4 sm:grid-cols-2">
          {settings.map((one) => {
            const answer = readNumber(one, typed[one.key])
            const wrong = "problem" in answer ? answer.problem : null
            return (
              <div key={one.key} className="grid gap-2">
                <FieldLabel htmlFor={`${id}-${one.key}`} hint={one.hint}>
                  {one.label}
                </FieldLabel>
                <Input
                  id={`${id}-${one.key}`}
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder={one.placeholder}
                  value={typed[one.key]}
                  aria-invalid={wrong !== null || undefined}
                  aria-describedby={wrong ? `${id}-${one.key}-wrong` : undefined}
                  onChange={(event) => {
                    const text = event.target.value
                    change((current) => ({ ...current, [one.key]: text }))
                  }}
                />
                {wrong ? (
                  <p id={`${id}-${one.key}-wrong`} className="text-xs text-destructive">
                    {wrong}
                  </p>
                ) : null}
              </div>
            )
          })}
        </div>
        {together && "problem" in together ? (
          <p role="alert" className="text-xs text-destructive">
            {together.problem}
          </p>
        ) : null}
      </CardContent>
    </Card>
  )
}

function SwitchRow({
  id,
  title,
  text,
  on,
  busy,
  onChange,
}: {
  id: string
  title: string
  text: string
  on: boolean
  busy: boolean
  onChange: (on: boolean) => void
}) {
  return (
    <CardContent className="flex items-start gap-4">
      <Switch id={id} checked={on} disabled={busy} className="mt-0.5" onCheckedChange={onChange} />
      <div className="grid min-w-0 gap-1">
        <label htmlFor={id} className="font-heading text-base font-medium">
          {title}
        </label>
        <p className="max-w-2xl text-sm text-muted-foreground">{text}</p>
      </div>
    </CardContent>
  )
}

function RealMoneyCard({ saved }: { saved: boolean }) {
  const [on, setOn] = React.useState(saved)
  const [asking, setAsking] = React.useState(false)
  const [run, busy] = useAsyncAction(getCopyTradeErrorMessage)
  const turn = (next: boolean) =>
    run(async () => {
      await switchRealMoney(next)
      setOn(next)
      setAsking(false)
    })
  return (
    <Card>
      <SwitchRow
        id="copy-trade-real-money"
        title="Real-money copying"
        text="Off, copies only go into practice wallets, and copies on a real wallet pause. There is no fee on a copy."
        on={on}
        busy={busy}
        onChange={(next) => (next ? setAsking(true) : void turn(false))}
      />
      <QuestionDropdown
        open={asking}
        onOpenChange={setAsking}
        title="Switch real-money copying on?"
        description="From then on a copy on a real wallet places real orders with that wallet's money. Copies that paused when it went off stay paused until you resume them."
        confirmLabel="Switch on"
        loading={busy}
        onConfirm={() => void turn(true)}
      />
    </Card>
  )
}

function ListenCard({ saved }: { saved: { listen: boolean; state: ListenState } }) {
  const [first, setFirst] = React.useState(saved)
  const { listen, state } = useKeptFresh(first, loadListenState)
  const [run, busy] = useAsyncAction(getCopyTradeErrorMessage)
  // The age of what the engine said moves on with every read above.
  const [now, setNow] = React.useState(() => Date.now())
  React.useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 5_000)
    return () => window.clearInterval(timer)
  }, [])
  const hearing = hearingNow(listen, state, now)
  const seconds = state.startedAt === null ? 0 : (now - state.startedAt) / 1_000
  return (
    <Card>
      <SwitchRow
        id="copy-trade-listen"
        title="Listen to every coin"
        text="Hears every trade on Hyperliquid's main market as it happens, and keeps the ones made by traders you copy or follow. Off, nothing is copied and followed traders send no notices."
        on={listen}
        busy={busy}
        onChange={(next) =>
          void run(async () => {
            await switchListening(next)
            setFirst(await loadListenState())
          })
        }
      />
      {listen ? (
        <CardContent className="grid gap-2">
          <p className="text-sm">{hearingWords(hearing) ?? "Trades are being heard."}</p>
          {hearing === "hearing" || hearing === "down" ? (
            <PropertyRows>
              {state.openSince === null ? null : (
                <PropertyFact
                  icon={<HourglassIcon />}
                  label="Line open since"
                  value={formatDateTime(new Date(state.openSince))}
                />
              )}
              <PropertyFact
                icon={<ActivityIcon />}
                label="Trades heard"
                value={
                  seconds >= 60
                    ? `${state.trades.toLocaleString("en-US")}, about ${Math.round(state.trades / seconds).toLocaleString("en-US")} a second and ${state.busiestSecond.toLocaleString("en-US")} at the busiest`
                    : state.trades.toLocaleString("en-US")
                }
              />
              <PropertyFact icon={<CoinsIcon />} label="Coins" value={state.coins.toLocaleString("en-US")} />
              <PropertyFact
                icon={<UsersIcon />}
                label="Listening for"
                value={`${state.copied.toLocaleString("en-US")} copied and ${state.followed.toLocaleString("en-US")} followed`}
              />
              <PropertyFact
                icon={<RefreshCwIcon />}
                label="Line opened again"
                value={`${state.drops.toLocaleString("en-US")} ${state.drops === 1 ? "time" : "times"}`}
              />
              <PropertyFact
                icon={<CpuIcon />}
                label="The whole engine uses"
                value={`${state.cpuPercent.toFixed(1)}% of one processor core, ${Math.round(state.memoryMb).toLocaleString("en-US")} MB at most`}
              />
              {state.heardAt === null ? null : (
                <PropertyFact
                  icon={<HourglassIcon />}
                  label="Last trade heard"
                  value={formatTimeAgo(new Date(state.heardAt))}
                />
              )}
            </PropertyRows>
          ) : null}
          {state.problem ? <p className="text-sm text-amber-700 dark:text-amber-300">{state.problem}</p> : null}
        </CardContent>
      ) : null}
    </Card>
  )
}
