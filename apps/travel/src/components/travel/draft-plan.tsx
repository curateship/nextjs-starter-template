import * as React from "react"
import { Loader2Icon, SparklesIcon } from "lucide-react"

import { forgetDraftOnArrival, wantsDraftOnArrival } from "@/components/travel/draft-on-arrival"
import { AiDropdown, AiReading, AiRefused, kept } from "@/components/travel/ai-dropdown"
import { DayChoice, HowMany } from "@/components/travel/fill-choices"
import { SuggestedName, tickState } from "@/components/travel/idea-rows"
import { StartTimeField } from "@/components/travel/start-time-field"
import { useTrip } from "@/components/travel/trip-context"
import { ActivityTypeIcon } from "@/components/travel/type-icon"
import { useAiAnswer } from "@/components/travel/use-ai-answer"
import { useDayLabel } from "@/components/travel/use-day-label"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { createPlan, draftPlan, fillDay, fillGaps, type DraftItem, type TripDraft } from "@/lib/api/travel/trip-draft"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import type { ActivityType } from "@/lib/travel/activity-types"
import { formatMinutes } from "@/lib/travel/board"
import { hoursOfTrip } from "@/lib/travel/day-times"
import { getTravelErrorMessage, TRAVEL_ERRORS } from "@/lib/travel/errors"
import { daysToFill, DRAFT_DAYS_MAX, firstTicked } from "@/lib/travel/fill-day"
import { showErrorToast } from "@/lib/toast/error-toast"

/** `cameAs` is the name the AI gave it. One renamed is another place, so it is no longer the saved one. */
type Row = DraftItem & { key: string; ticked: boolean; cameAs: string }

const savedIdOf = (row: Row) => (row.title.trim() === row.cameAs ? (row.savedPlaceId ?? null) : null)

// The plan asked for on arrival from New trip, kept until it is closed for good. The trip page can
// draw twice as it arrives, and the second draw takes this answer rather than asking the AI again.
let arrival: { tripId: string; plan: Promise<TripDraft> } | null = null

function arrivalPlan(tripId: string, days: number[]) {
  if (arrival?.tripId !== tripId) arrival = { tripId, plan: draftPlan(tripId, days) }
  return arrival.plan
}

/** Closed for good, so coming back to the trip doesn't open it again. */
function endArrival() {
  forgetDraftOnArrival()
  arrival = null
}

/** "Days 2 and 4", "Day 3", "Days 1, 2 and 5". */
function daysText(days: number[]) {
  if (days.length === 1) return `Day ${days[0]}`
  return `Days ${days.slice(0, -1).join(", ")} and ${days[days.length - 1]}`
}

const daysCount = (count: number) => (count === 1 ? "1 day" : `${count} days`)

/** What to say when fewer fit than were asked for on a day (Travel features 9, part 154), or null when they all did. */
function fewer({ days, items }: TripDraft, count: number | null) {
  const added = (day: number) => items.filter((item) => item.day === day).length
  const short = count === null ? [] : days.filter((day) => added(day) < count!)
  if (!short.length) return null
  return days.length === 1 ? `Only ${added(short[0])} of the ${count} you asked for fit the free time.` : `Fewer than ${count} fit the free time on ${daysText(short)}.`
}

const activities = (count: number) => (count === 1 ? "1 activity" : `${count} activities`)

/**
 * Draft a plan (Travel features part 7; Tyler, 3 Nov 2026: "Sights and food,
 * timed", from "Both" New trip and "+ Add"). It lists the empty days, the next
 * 14 ticked (Travel features 9, part 155), and asks the AI for 3 to 5 timed
 * sights and meals on each one ticked. A trip just made with a first plan
 * asked for skips the list and asks at once. The plan shows here,
 * day by day, to untick, rename or retime; nothing is saved until Add. Ask
 * again asks for another plan in the same place, and counts as one more ask (Travel polish 6, part 27). One of his
 * saved places says "From your Places" and is copied whole (Travel features 11,
 * part 37), unless it is renamed here.
 *
 * With `day` set it is Fill this day (More Travel features part 6: "Timed, in
 * the gaps"): the AI fills that one day's free time around what it holds. With
 * `gaps` it is Fill every gap (Travel features 4, part 10: "+ Add, part-planned
 * days"): the same for the days ticked that already have plans. Both ask how
 * many to add (Travel features 9, part 154).
 */
export const DraftPlan = kept(Plan)

function Plan({
  open,
  tripId,
  startDate,
  today,
  types,
  day = null,
  gaps = false,
  onClose,
  onDone,
  onMade,
}: {
  open: boolean
  tripId: string
  startDate: string | null
  /** The trip's day that is today, whose heading says so. Null while the trip isn't on. */
  today: number | null
  types: readonly ActivityType[]
  /** Fill this one day's free time, rather than drafting every empty day. */
  day?: number | null
  /** Fill the free time on every day that already has plans. */
  gaps?: boolean
  onClose: () => void
  onDone: () => void
  /** The plan was made; the trip reloads, then this closes. */
  onMade: () => Promise<void>
}) {
  const dayLabel = useDayLabel()
  const { page, repeats } = useTrip()
  const { answer, reason, reading, ask } = useAiAnswer<{ plan: TripDraft; count: number | null }>()
  const [rows, setRows] = React.useState<Row[]>([])
  const [count, setCount] = React.useState<number | null>(null)
  // The days ticked by hand; until then the next 14.
  const [picked, setPicked] = React.useState<readonly number[] | null>(null)
  const [listOpen, setListOpen] = React.useState(true)
  const [run, busy] = useAsyncAction(getTravelErrorMessage)
  const typesById = React.useMemo(() => new Map(types.map((type) => [type.id, type])), [types])

  // The days this is about: the one, the ones with plans, or the empty ones. The server fills by the same rule.
  const about = React.useMemo(
    () => (open ? daysToFill(page.trip, page.activities, repeats).filter((each) => (day === null ? each.planned === gaps : each.day === day)) : []),
    [day, gaps, open, page, repeats]
  )
  const listed = about.filter((each) => each.windows.length > 0).map((each) => each.day)
  const chosen = picked ? picked.filter((each) => listed.includes(each)) : firstTicked(listed, today)
  const full = day === null ? about.filter((each) => !each.windows.length).map((each) => each.day) : []
  const nothingFree = open && !listed.length ? (day !== null ? TRAVEL_ERRORS.fillNoFreeTime : gaps ? TRAVEL_ERRORS.fillNoGaps : TRAVEL_ERRORS.draftNoEmptyDays) : null

  /** Asks for a plan of what is picked, in place of the one on show (Travel polish 6, part 27). */
  function start(request = () => (day !== null ? fillDay(tripId, day, count) : gaps ? fillGaps(tripId, chosen, count) : draftPlan(tripId, chosen))) {
    if (day === null && !chosen.length) return showErrorToast("Tick the days to plan first.")
    const over = chosen.length - DRAFT_DAYS_MAX
    if (day === null && over > 0) return showErrorToast(`AI plans at most ${DRAFT_DAYS_MAX} days at a time. Untick ${over} to go on.`)
    void ask(
      async () => ({ plan: await request(), count: day !== null || gaps ? count : null }),
      ({ plan }) => {
        setListOpen(false)
        setRows(plan.items.map((item, index) => ({ ...item, key: `${index} ${item.title}`, ticked: true, cameAs: item.title })))
      }
    )
  }
  const onArrival = React.useEffectEvent(() => {
    if (open && day === null && !gaps && wantsDraftOnArrival(tripId) && chosen.length) start(() => arrivalPlan(tripId, chosen))
  })
  React.useEffect(() => onArrival(), [])

  const finish = () => {
    endArrival()
    onDone()
  }

  const shown = reading ? null : answer
  const ticked = rows.filter((row) => row.ticked)
  const change = (key: string, patch: Partial<Row>) => {
    setRows((was) => was.map((row) => (row.key === key ? { ...row, ...patch } : row)))
  }

  async function create() {
    if (ticked.length === 0) {
      showErrorToast("Tick at least one activity to add.")
      return
    }
    if (ticked.some((row) => !row.title.trim())) {
      showErrorToast("Give every ticked activity a name, or untick it.")
      return
    }
    const ok = await run(async () => {
      await createPlan(
        tripId,
        ticked.map((row) => ({
          day: row.day,
          title: row.title.trim(),
          typeId: row.typeId,
          startTime: row.startTime,
          durationMinutes: row.durationMinutes,
          savedPlaceId: savedIdOf(row),
        }))
      )
      await onMade()
    })
    if (ok) finish()
  }

  const { on: hoursOn } = hoursOfTrip(page.trip)
  const byDay = new Map<number, Row[]>()
  for (const row of rows) byDay.set(row.day, [...(byDay.get(row.day) ?? []), row])

  // Select all, and a tick on each day's heading for that day's rows (Travel polish 4, part 6).
  const tickAll = (list: Row[], on: boolean) => {
    const keys = new Set(list.map((row) => row.key))
    setRows((was) => was.map((row) => (keys.has(row.key) ? { ...row, ticked: on } : row)))
  }

  const title = day !== null ? `Fill Day ${day}` : gaps ? "Fill every gap" : "Draft a plan"
  return (
    <AiDropdown
      open={open}
      title={title}
      tip={
        day !== null
          ? `AI suggests sights and meals for the free time on Day ${day}, around what's planned. Untick or change any before adding them.`
          : gaps
            ? "AI suggests sights and meals for the free time on each day that already has plans. Untick or change any before adding them."
            : "AI suggests sights and meals for each day with nothing planned. Untick or change any before adding them."
      }
      answered={answer !== null}
      reading={reading}
      busy={busy}
      onAsk={() => start()}
      onClose={onClose}
      onDone={finish}
      action={
        shown ? (
          <Button type="button" size="sm" disabled={busy} onClick={() => void create()}>
            {busy ? <Loader2Icon className="size-4 animate-spin" /> : null}
            Add {ticked.length ? activities(ticked.length) : "activities"}
          </Button>
        ) : reading || reason || nothingFree ? null : (
          <Button type="button" size="sm" onClick={() => start()}>
            <SparklesIcon className="size-4" />
            {day !== null ? `Fill Day ${day}` : `${gaps ? "Fill" : "Draft"} ${chosen.length ? daysCount(chosen.length) : "days"}`}
          </Button>
        )
      }
    >
      {nothingFree && !shown && !reading ? (
        <p className="text-sm text-destructive">{nothingFree}</p>
      ) : (
        <>
          {day !== null || gaps ? <HowMany label={day !== null ? "How many?" : "How many a day?"} value={count} onChange={setCount} /> : null}
          {day === null ? (
            <DayChoice days={listed} ticked={chosen} startDate={startDate} today={today} open={listOpen} onOpen={setListOpen} onChange={setPicked} />
          ) : null}
          {full.length && listOpen ? (
            <p className="text-xs text-muted-foreground">
              {daysText(full)} {full.length === 1 ? "has" : "have"} no free time left.
            </p>
          ) : null}
        </>
      )}
      {reading ? (
        <AiReading>{day !== null ? `Filling Day ${day}.` : gaps ? "Filling the free time." : "Drafting the days."}</AiReading>
      ) : reason ? (
        <AiRefused reason={reason} onAsk={() => start()} />
      ) : shown ? (
        <>
          {fewer(shown.plan, shown.count) ? <p className="text-sm text-muted-foreground">{fewer(shown.plan, shown.count)}</p> : null}
          {/* One day's own tick is already "all" when the plan is for a single day. */}
          {byDay.size > 1 ? (
            <Label className="w-fit">
              <Checkbox checked={tickState(rows)} onCheckedChange={(on) => tickAll(rows, on === true)} />
              Select all
            </Label>
          ) : null}
          {[...byDay.entries()].map(([day, dayRows]) => (
            <section key={day} className="-mx-3 grid grid-cols-[minmax(0,1fr)] gap-2 border-t px-3 pt-3">
              <h3 className="text-sm font-semibold">
                <label className="flex w-fit items-center gap-2">
                  <Checkbox checked={tickState(dayRows)} onCheckedChange={(on) => tickAll(dayRows, on === true)} />
                  {dayLabel(day, startDate, today)}
                </label>
              </h3>
              {dayRows.map((row) => (
                // On a phone the time goes under the name, which then has the line.
                <div key={row.key} className="flex min-w-0 items-center gap-2 max-sm:flex-wrap">
                  <Checkbox
                    checked={row.ticked}
                    onCheckedChange={(on) => change(row.key, { ticked: on === true })}
                    aria-label={`Add ${row.title || "this activity"}`}
                  />
                  <ActivityTypeIcon type={row.typeId ? typesById.get(row.typeId) : null} />
                  <div className="grid min-w-0 flex-1 gap-1 max-sm:min-w-3/4">
                    <SuggestedName row={row} onChange={(patch) => change(row.key, patch)} />
                    {savedIdOf(row) ? <p className="text-xs text-muted-foreground">From your Places</p> : null}
                  </div>
                  <div className="w-28 shrink-0 max-sm:ml-12">
                    <StartTimeField
                      id={`draft-time-${row.key}`}
                      label={`Start time of ${row.title || "this activity"}`}
                      labelHidden
                      clears={false}
                      value={row.startTime ?? ""}
                      hours={hoursOn(row.day)}
                      onChange={(next) => change(row.key, { startTime: next || null, ticked: true })}
                    />
                  </div>
                  <span className="w-12 shrink-0 text-right text-xs max-sm:text-left text-muted-foreground tabular-nums">
                    {row.durationMinutes ? formatMinutes(row.durationMinutes) : ""}
                  </span>
                </div>
              ))}
            </section>
          ))}
        </>
      ) : null}
    </AiDropdown>
  )
}
