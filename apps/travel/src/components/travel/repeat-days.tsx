import * as React from "react"
import { CalendarCheckIcon, CheckIcon, ChevronLeftIcon, ChevronRightIcon, ClockIcon, MinusIcon, type LucideIcon } from "lucide-react"

import { PanelCard } from "@/components/shared/panel-card"
import { FewRows } from "@/components/travel/few-rows"
import { NeedsStartDate } from "@/components/travel/needs-start-date"
import { useRepeatActions } from "@/components/travel/repeat-actions"
import { useTrip } from "@/components/travel/trip-context"
import { useDayLabel } from "@/components/travel/use-day-label"
import { Button } from "@/components/ui/button"
import { formatMinutes } from "@/lib/travel/board"
import { todaysDay } from "@/lib/travel/dates"
import { repeatsOf, runId, runsOf, type RepeatCard } from "@/lib/travel/repeat-cards"
import { apartWords, dayPages, daysApart, markDays, type DayApart, type DayMark, type HalfPlan, type MarkedDay } from "@/lib/travel/repeat-days"
import type { RepeatRule } from "@/lib/travel/repeat-rules"
import type { RepeatDayPatch } from "@/lib/travel/repeat-schemas"
import { repeatTotals } from "@/lib/travel/repeat-totals"
import { ruleTime, seriesOf } from "@/lib/travel/repeats"
import { cn } from "@/lib/utils"

/** A list of days that differ folds past this many. */
const SHOWN = 5

const MARK: Record<DayMark, { icon: LucideIcon | null; words: string }> = {
  done: { icon: CheckIcon, words: "done" },
  changed: { icon: ClockIcon, words: "changed" },
  on: { icon: null, words: "on" },
  out: { icon: MinusIcon, words: "skipped" },
}

/** What an open repeat's days come to: how much is Done, a small calendar and the days that differ (Travel features 9, parts 121, 122 and 125 to 127). */
export function RepeatDaysPart({ card }: { card: RepeatCard }) {
  const { page, repeats } = useTrip()
  const { trip } = page
  const halves = seriesOf(repeatsOf(page), card.repeat)
  const plans: HalfPlan[] = halves.map((half) => ({ id: half.id, plan: repeats.plans.get(half.id)! }))
  const marks = markDays(plans)
  const { days, hours, week } = repeatTotals(runsOf(repeats, card.repeat), trip)
  const ruleOf = (repeatId: string) => halves.find((half) => half.id === repeatId)!.rule
  const apart = plans.flatMap((half) => daysApart([half], ({ day, slot }) => ruleTime(ruleOf(half.id), day, slot, trip.startDate)))
  return (
    <PanelCard icon={<CalendarCheckIcon />} storageId="travel-repeat-days" title="Days" meta={days.all ? `${days.done} of ${days.all} done` : undefined}>
      <div className="grid gap-3">
        {days.all ? (
          hours || week ? (
            <div className="grid gap-0.5 text-sm tabular-nums">
              {hours ? (
                <p>
                  {hoursDone(hours.done)} of {formatMinutes(hours.all)}
                </p>
              ) : null}
              {week ? (
                <p className="text-muted-foreground">
                  {week.name.charAt(0).toUpperCase() + week.name.slice(1)}: {hoursDone(week.done)} of {formatMinutes(week.all)}
                </p>
              ) : null}
            </div>
          ) : null
        ) : (
          <NoDays kind={card.repeat.rule.kind} />
        )}
        {marks.size ? <DaysCalendar key={trip.startDate ?? ""} marks={marks} open={card.run?.day ?? null} /> : null}
        <DaysApart days={apart} />
      </div>
    </PanelCard>
  )
}

const hoursDone = (minutes: number) => (minutes ? formatMinutes(minutes) : "0h")

/** A repeat that is on none of the trip's days says why, with the start date's box where that is what it needs. */
function NoDays({ kind }: Pick<RepeatRule, "kind">) {
  const { trip } = useTrip().page
  if (kind === "weekdays" && !trip.startDate) return <NeedsStartDate />
  return <p className="text-sm text-muted-foreground">{kind === "weekly" ? "It waits in Ideas and is on no day yet." : "It is on no day of this trip."}</p>
}

/** A month at a time, or numbered days in rows of seven. Clicking a day opens it, and takes the Board there. */
function DaysCalendar({ marks, open }: { marks: ReadonlyMap<number, MarkedDay>; open: number | null }) {
  const dayLabel = useDayLabel()
  const { page, openActivity, showCosts } = useTrip()
  const { trip } = page
  const today = todaysDay(trip)
  const pages = dayPages(trip)
  const pageOf = (day: number) => pages.findIndex((each) => each.squares.some((square) => square?.day === day))
  const [at, setAt] = React.useState(() => Math.max(0, pageOf(open ?? today ?? Math.min(...marks.keys()))))
  const shown = pages[Math.min(at, pages.length - 1)]
  const used = new Set([...marks.values()].map(({ mark }) => mark))
  return (
    <div className="grid gap-2 rounded-lg border p-2">
      <div className="flex min-h-8 items-center justify-between gap-2">
        <span className="px-1 text-sm font-medium" aria-live="polite">{shown.title}</span>
        {pages.length > 1 ? (
          <span className="flex">
            {/* Each keeps its place where there is nothing on its side. */}
            <Button type="button" variant="ghost" size="icon-sm" aria-label="Previous days" className={cn(at === 0 && "invisible")} onClick={() => setAt(at - 1)}>
              <ChevronLeftIcon className="size-4" />
            </Button>
            <Button type="button" variant="ghost" size="icon-sm" aria-label="Next days" className={cn(at >= pages.length - 1 && "invisible")} onClick={() => setAt(at + 1)}>
              <ChevronRightIcon className="size-4" />
            </Button>
          </span>
        ) : null}
      </div>
      <div className="grid grid-cols-7 gap-0.5 text-center text-xs tabular-nums">
        {trip.startDate ? ["M", "T", "W", "T", "F", "S", "S"].map((letter, index) => <span key={index} aria-hidden className="py-1 text-muted-foreground">{letter}</span>) : null}
        {shown.squares.map((square, index) => {
          const marked = square?.day ? marks.get(square.day) : undefined
          if (!square || !marked) {
            return (
              <span key={index} className={cn("flex h-9 items-start justify-center pt-1.5", square?.day ? "text-muted-foreground" : "text-muted-foreground/40")}>
                {square?.words}
              </span>
            )
          }
          const { icon: Icon, words } = MARK[marked.mark]
          const day = square.day!
          return (
            <button
              key={index}
              type="button"
              aria-label={`${dayLabel(day, trip.startDate, today)}, ${words}`}
              aria-current={day === open || undefined}
              className={cn(
                "flex h-9 cursor-pointer flex-col items-center gap-0.5 rounded-md pt-1.5 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                marked.mark === "out" ? "text-muted-foreground" : "font-medium",
                day === open && "bg-muted",
                day === today && "ring-1 ring-border"
              )}
              onClick={async () => {
                await openActivity(runId(marked.repeatId, day, marked.slot))
                showCosts?.day(day)
              }}
            >
              {square.words}
              {Icon ? <Icon className="size-3" aria-hidden /> : <span aria-hidden className="mt-1 size-1 rounded-full bg-current" />}
            </button>
          )
        })}
      </div>
      {used.size > 1 || !used.has("on") ? (
        <p className="flex flex-wrap gap-x-3 gap-y-1 px-1 text-xs text-muted-foreground" aria-hidden>
          {(["done", "changed", "out"] as const).flatMap((mark) => {
            const { icon: Icon, words } = MARK[mark]
            return used.has(mark) && Icon
              ? [
                  <span key={mark} className="flex items-center gap-1">
                    <Icon className="size-3" />
                    {words.charAt(0).toUpperCase() + words.slice(1)}
                  </span>,
                ]
              : []
          })}
        </p>
      ) : null}
    </div>
  )
}

/** What undoes a day that differs, and what the button says. */
function wayBack({ words }: DayApart): { label: string; patch: RepeatDayPatch } {
  if (words.is === "kept") return { label: "Skip", patch: { shown: false } }
  if (words.is !== "out") return { label: "Put back", patch: { ownTime: null } }
  // By hand or as a card, so the day goes back to what it was. Anything else is the kind of day it is.
  return words.why === "hand" || words.why === "card" ? { label: "Put back", patch: { skip: null } } : { label: "Show anyway", patch: { shown: true } }
}

function DaysApart({ days }: { days: readonly DayApart[] }) {
  const { readOnly } = useTrip()
  const actions = useRepeatActions()
  if (!days.length) return null
  return (
    <div className="grid gap-1">
      <h3 className="text-sm font-medium">Days that differ</h3>
      <FewRows rows={days} few={SHOWN}>
        {(shown) => (
          <ul className="grid">
            {shown.map((each) => {
              const { label, patch } = wayBack(each)
              const words = apartWords(each)
              return (
                <li key={`${each.day} ${each.slots.join()} ${each.words.is}`} className="flex min-h-8 items-center gap-2 text-sm">
                  <span className="min-w-0 flex-1 text-muted-foreground">{words}</span>
                  {readOnly ? null : (
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      aria-label={`${label}: ${words}`}
                      disabled={actions.busy}
                      onClick={() => void actions.setDays(each.repeatId, each.slots.map((slot) => ({ day: each.day, slot })), patch)}
                    >
                      {label}
                    </Button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </FewRows>
    </div>
  )
}
