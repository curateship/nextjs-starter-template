import * as React from "react"
import { TargetIcon } from "lucide-react"

import {
  DropdownView,
  DropdownViews,
  DropdownViewsContent,
} from "@/components/shared/dropdown-view"
import { GoalFields } from "@/components/trade/goal-fields"
import { OptionCard } from "@/components/trade/option-card"
import {
  beginGoalRead,
  onGoalSaved,
  useGoal,
} from "@/components/trade/use-goal"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { PopoverTrigger } from "@/components/ui/popover"
import { Switch } from "@/components/ui/switch"
import { loadDailyGoal, loadGoalWallets } from "@/lib/api/trade/goal"
import { formatSignedUsd, formatWholeUsd } from "@/lib/trade/format"
import {
  goalLabel,
  goalRemaining,
  goalSource,
  goalTone,
  shortGoalLabel,
  type Goal,
  type GoalProgress,
} from "@/lib/trade/goal"
import { useHiddenPnlClass } from "@/lib/trade/hide-pnl"
import { LOST_MONEY, MADE_MONEY, moneyTone } from "@/lib/trade/money-tone"
import { cn } from "@/lib/utils"

const REFRESH_MS = 15_000

type Read = { goal: Goal; progress: GoalProgress }

/**
 * How today is going against the daily goal, in the top right of every page.
 *
 * Nothing is drawn until the first answer lands, and nothing is drawn at all
 * while the goal is switched off: a button that appears and then vanishes a
 * second later is worse than one that arrives a second late.
 */
function useDailyGoal() {
  const [read, setRead] = React.useState<Read | null>(null)
  const [failed, setFailed] = React.useState(false)

  const refresh = React.useCallback(async () => {
    const take = beginGoalRead()
    try {
      const answer = await loadDailyGoal()
      setRead(answer)
      take(answer.goal)
      setFailed(false)
    } catch {
      setFailed(true)
    }
  }, [])

  React.useEffect(() => {
    let stopped = false
    let timer: number | null = null
    let inFlight: Promise<void> | null = null

    const clearTimer = () => {
      if (timer !== null) window.clearTimeout(timer)
      timer = null
    }
    const run = () => {
      clearTimer()
      if (stopped || document.visibilityState !== "visible" || inFlight) return
      inFlight = refresh().finally(() => {
        inFlight = null
        // A tab nobody is looking at asks its exchanges nothing.
        if (stopped || document.visibilityState !== "visible") return
        clearTimer()
        timer = window.setTimeout(run, REFRESH_MS)
      })
    }
    const onVisibilityChange = () => {
      clearTimer()
      if (document.visibilityState === "visible") run()
    }

    run()
    document.addEventListener("visibilitychange", onVisibilityChange)
    // A new goal gets its target at once rather than at the next ask.
    const stopHearing = onGoalSaved(() => void refresh())
    return () => {
      stopHearing()
      stopped = true
      clearTimer()
      document.removeEventListener("visibilitychange", onVisibilityChange)
    }
  }, [refresh])

  return { read, failed, refresh }
}

export default function GoalHeader() {
  const { read, failed, refresh } = useDailyGoal()
  const hiddenPnl = useHiddenPnlClass()
  const [open, setOpen] = React.useState(false)

  // **A read that failed keeps the figures it last had** (Tyler, 29 Sep 2026).
  // The button used to blank every figure to a dash the moment one read did
  // not answer, which flickered empty every few minutes. The panel behind it
  // still says the read failed and offers Try again, so the age of the figures
  // is never hidden.
  const goal = read?.goal ?? null
  const progress = read?.progress ?? null
  const tone = progress ? goalTone(progress) : null
  const label = progress ? goalLabel(progress) : null

  return (
    <DropdownViews open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          data-icon="inline-start"
          data-nav-shape="text"
          aria-label={
            !read
              ? "Reading today's goal"
              : !goal?.on
                ? "Set today's goal"
                : failed
                  ? "Today's goal could not be read"
                  : `Today's goal. ${label}`
          }
        >
          <TargetIcon className="size-3.5" />
          {/* Two figures and a slash at every width. The target icon and the
              button's spoken name carry what it is, so the word is not worth
              the room it took. */}
          <span
            className={cn(
              "font-mono text-xs font-medium tabular-nums",
              tone === "made" ? MADE_MONEY : tone === "lost" ? LOST_MONEY : undefined,
              hiddenPnl
            )}
          >
            {progress && goal?.on ? shortGoalLabel(progress) : "Set goal"}
          </span>
        </Button>
      </PopoverTrigger>
      <DropdownViewsContent align="end" sideOffset={8} aria-label="Daily goal">
        {read ? (
          <GoalView
            read={read}
            failed={failed}
            hiddenPnl={hiddenPnl}
            onRetry={() => void refresh()}
            onClose={() => setOpen(false)}
          />
        ) : (
          <p className="p-3 text-muted-foreground">Reading today&apos;s goal</p>
        )}
      </DropdownViewsContent>
    </DropdownViews>
  )
}

/**
 * Today's figures over the goal's own settings. With no goal set there are no
 * figures, and the settings are open (Tyler, 30 Dec 2026).
 */
function GoalView({
  read,
  failed,
  hiddenPnl,
  onRetry,
  onClose,
}: {
  read: Read
  failed: boolean
  hiddenPnl: string | undefined
  onRetry: () => void
  onClose: () => void
}) {
  const { goal, setGoal } = useGoal(read.goal)
  // As it was when the dropdown opened: the settings must not fold under the
  // hand that has just switched the goal on.
  const [startedUnset] = React.useState(!read.goal.on)
  const switchId = React.useId()
  // With the goal off, today's answer leaves the wallets out so that no
  // exchange is asked. Opening the dropdown to set one is what asks.
  const [asked, setAsked] = React.useState<number | null>()
  React.useEffect(() => {
    if (!startedUnset) return
    let stopped = false
    loadGoalWallets()
      .then((answer) => !stopped && setAsked(answer.walletsWorth))
      .catch(() => !stopped && setAsked(null))
    return () => {
      stopped = true
    }
  }, [startedUnset])
  return (
    <DropdownView title="Today's goal" back={false} onLeave={onClose}>
      {read.goal.on ? (
        <GoalFigures
          goal={read.goal}
          progress={read.progress}
          hiddenPnl={hiddenPnl}
        />
      ) : null}
      {failed ? (
        <ErrorRow
          message="Today's goal could not be read."
          onRetry={onRetry}
          className="p-0 text-xs"
        />
      ) : null}
      <OptionCard
        id="daily-goal"
        title="Daily goal"
        hint="How much you are trying to make in a day. It never stops an order."
        summary={goal.on ? "On" : "Off"}
        defaultOpen={startedUnset}
      >
        <label htmlFor={switchId} className="flex items-center gap-2">
          <Switch
            id={switchId}
            checked={goal.on}
            onCheckedChange={(on) => setGoal({ on })}
          />
          Aim for a goal every day
        </label>
        <GoalFields
          goal={goal}
          walletsWorth={read.progress.walletsWorth ?? asked}
          onChange={setGoal}
        />
      </OptionCard>
    </DropdownView>
  )
}

function GoalFigures({
  goal,
  progress,
  hiddenPnl,
}: {
  goal: Goal
  progress: GoalProgress
  hiddenPnl: string | undefined
}) {
  const remaining = goalRemaining(progress)

  return (
    <>
      <p className="text-xs text-muted-foreground">
        {goalSource(goal, progress.walletsWorth)}
      </p>
      <div className="grid gap-2">
        <Figure label="Target" value={money(progress.target)} />
        <Figure
          label="Made today"
          value={money(progress.made)}
          className={hiddenPnl}
        />
        <Figure
          label="Still to go"
          value={remaining === null ? "-" : formatWholeUsd(remaining)}
          className={hiddenPnl}
        />
        <Figure
          label="Open positions"
          value={
            progress.openProfit === null
              ? "-"
              : formatSignedUsd(progress.openProfit)
          }
          className={cn(
            progress.openProfit === null
              ? undefined
              : moneyTone(progress.openProfit),
            hiddenPnl
          )}
        />
      </div>

      {progress.unpricedFills > 0 ? (
        <p className="text-xs text-muted-foreground">
          {progress.unpricedFills === 1
            ? "One trade today has no money on it yet, so it is in no figure above."
            : `${progress.unpricedFills} trades today have no money on them yet, so they are in no figure above.`}
        </p>
      ) : null}

      {progress.missingVenues.length > 0 ? (
        <p className="text-xs text-muted-foreground">
          {progress.missingVenues.join(" and ")} did not answer, so nothing held
          there is counted.
        </p>
      ) : null}
    </>
  )
}

function Figure({
  label,
  value,
  className,
}: {
  label: string
  value: string
  className?: string
}) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span
        className={cn("font-mono tabular-nums", className)}
      >
        {value}
      </span>
    </div>
  )
}

/** Whole dollars, or a dash when the figure never arrived. */
function money(value: number | null): string {
  return value === null ? "-" : formatWholeUsd(value)
}
