import { PickGroup } from "@/components/shared/notes/pick-rows"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { DatePicker } from "@/components/ui/date-picker"
import { FieldLabel } from "@/components/ui/field-label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import type { EventSeries } from "@/lib/api/events/events"
import { isValidDateString } from "@/lib/events/calendar-grid"
import {
  describeRepeat,
  firstRepeatDates,
  REPEAT_WEEKS,
  repeatDatesText,
  repeatProblem,
  repeatStartingFrom,
  weekdayName,
  weekdayShortName,
  weekName,
  type RepeatRule,
  type RepeatWeek,
} from "@/lib/events/event-repeat"
import { formatEventClock, formatEventShortDay } from "@/lib/events/event-time"
import { dayForPicker, dayFromPicker } from "@/lib/events/picker-day"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6]

/** How many dates the preview under the sentence names. */
const PREVIEW_DATES = 4

/**
 * The schedule: none, weekly on chosen days, or monthly like "first
 * Tuesday", with an optional end day. Under it, the plain sentence and the
 * first dates it makes, worked out by the same code that makes them. It
 * opens from the Repeat row in the event's ⋮, so it stacks in one column:
 * the box is narrow whatever the screen is.
 */
export function EventRepeatFields({
  repeat,
  startDate,
  disabled,
  onChange,
}: {
  repeat: RepeatRule | null
  /** The event's start day, "2026-10-01", or empty while none is picked. */
  startDate: string
  disabled: boolean
  onChange: (repeat: RepeatRule | null) => void
}) {
  const hasStart = isValidDateString(startDate)
  const problem = repeat && hasStart ? repeatProblem(repeat, startDate) : null

  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted-foreground">
        Each date gets its own page. A change here reaches every future date
        that was not changed on its own.
      </p>
      <div className="flex flex-col gap-4">
        <div className="grid gap-2">
          <FieldLabel htmlFor="event-repeat">Repeats</FieldLabel>
          <Select
            value={repeat?.freq ?? "none"}
            disabled={disabled}
            onValueChange={(value) =>
              onChange(
                value === "weekly" || value === "monthly"
                  ? repeatStartingFrom(value, startDate, repeat?.until ?? null)
                  : null
              )
            }
          >
            <SelectTrigger id="event-repeat" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Does not repeat</SelectItem>
              <SelectItem value="weekly">Every week</SelectItem>
              <SelectItem value="monthly">Every month</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {repeat ? (
          <div className="grid gap-2">
            <FieldLabel
              htmlFor="event-repeat-until"
              hint="The last day a date can fall on. With none, the dates carry on."
            >
              Until
            </FieldLabel>
            <div className="flex gap-2">
              <DatePicker
                id="event-repeat-until"
                value={dayForPicker(repeat.until)}
                placeholder="No end"
                disabled={disabled}
                onChange={(date) =>
                  onChange({
                    ...repeat,
                    until: dayFromPicker(date) || null,
                  })
                }
              />
              {repeat.until ? (
                <Button
                  type="button"
                  variant="ghost"
                  disabled={disabled}
                  onClick={() => onChange({ ...repeat, until: null })}
                >
                  Clear
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>

      {repeat?.freq === "weekly" ? (
        <fieldset className="grid gap-2">
          <legend className="mb-2 text-sm font-medium">On</legend>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {WEEKDAYS.map((weekday) => {
              const checked = repeat.weekdays.includes(weekday)
              return (
                <label
                  key={weekday}
                  className="flex items-center gap-2 text-sm"
                >
                  <Checkbox
                    checked={checked}
                    disabled={disabled}
                    aria-label={weekdayName(weekday)}
                    onCheckedChange={() =>
                      onChange({
                        ...repeat,
                        weekdays: checked
                          ? repeat.weekdays.filter((day) => day !== weekday)
                          : [...repeat.weekdays, weekday].sort((a, b) => a - b),
                      })
                    }
                  />
                  {weekdayShortName(weekday)}
                </label>
              )
            })}
          </div>
        </fieldset>
      ) : null}

      {repeat?.freq === "monthly" ? (
        <div className="flex flex-col gap-4">
          <div className="grid gap-2">
            <FieldLabel htmlFor="event-repeat-week">Week</FieldLabel>
            <Select
              value={String(repeat.week)}
              disabled={disabled}
              onValueChange={(value) =>
                onChange({ ...repeat, week: Number(value) as RepeatWeek })
              }
            >
              <SelectTrigger id="event-repeat-week" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {REPEAT_WEEKS.map((week) => (
                  <SelectItem key={week} value={String(week)}>
                    {weekName(week)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-2">
            <FieldLabel htmlFor="event-repeat-weekday">Day</FieldLabel>
            <Select
              value={String(repeat.weekday)}
              disabled={disabled}
              onValueChange={(value) =>
                onChange({ ...repeat, weekday: Number(value) })
              }
            >
              <SelectTrigger
                id="event-repeat-weekday"
                className="w-full"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {WEEKDAYS.map((weekday) => (
                  <SelectItem key={weekday} value={String(weekday)}>
                    {weekdayName(weekday)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      ) : null}

      {repeat ? (
        <RepeatSummary repeat={repeat} startDate={startDate} problem={problem} />
      ) : null}
    </div>
  )
}

function RepeatSummary({
  repeat,
  startDate,
  problem,
}: {
  repeat: RepeatRule
  startDate: string
  problem: string | null
}) {
  if (repeat.freq === "weekly" && repeat.weekdays.length === 0) {
    return (
      <p className="text-sm text-destructive" role="status">
        Pick at least one day.
      </p>
    )
  }
  if (!isValidDateString(startDate)) {
    return (
      <p className="text-sm text-muted-foreground" role="status">
        {describeRepeat(repeat)}. Pick a start day to see the dates.
      </p>
    )
  }
  if (problem) {
    return (
      <p className="text-sm text-destructive" role="status">
        {problem}
      </p>
    )
  }
  return (
    <div className="grid gap-1 text-sm" role="status">
      <p className="font-medium">{describeRepeat(repeat)}.</p>
      <p className="text-muted-foreground">
        First dates: {repeatDatesText(firstRepeatDates(repeat, startDate, PREVIEW_DATES))}
      </p>
    </div>
  )
}

/**
 * A main event's later dates, as the Later dates tab of the event's ⋮: what
 * is still to come, soonest first, then the past ones, newest first. Pressing one opens it on the right, where a change applies to
 * that date only. The tab scrolls, so the list has no scroll of its own.
 */
export function EventDatesList({
  series,
  disabled,
  onOpenDate,
  festivalOf = () => undefined,
  firstDate = null,
}: {
  series: EventSeries
  disabled: boolean
  onOpenDate: (id: string) => void
  /** The title of the festival a date is in, by the date's id. */
  festivalOf?: (id: string) => string | undefined
  /** The first date's festival line. It is this event, so there is no date of its own to open. */
  firstDate?: React.ReactNode
}) {
  const { coming, past } = splitDates(series)
  const list = (dates: EventSeries["dates"], muted: boolean) => (
    <ul className="divide-y overflow-hidden rounded-md border">
      {dates.map((date) => (
        <li key={date.id}>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onOpenDate(date.id)}
            className={cn(
              "flex w-full flex-wrap items-center gap-2 px-3 py-2 text-left text-sm in-data-[slot=popover-content]:text-[13px] hover:bg-accent/40",
              focusRingInset
            )}
          >
            <span className={muted ? "text-muted-foreground" : "font-medium"}>
              {formatEventShortDay(date.startDate)}, {formatEventClock(date.startTime)}
            </span>
            {date.status === "draft" ? <Badge variant="outline">Draft</Badge> : null}
            {date.editedAlone ? <Badge variant="secondary">Changed on its own</Badge> : null}
            {festivalOf(date.id) ? <Badge variant="outline">{festivalOf(date.id)}</Badge> : null}
          </button>
        </li>
      ))}
    </ul>
  )
  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted-foreground">
        This event is the first date. Open a later one to change it on its own.
      </p>
      {firstDate ? (
        <PickGroup
          title="First date"
          after={
            <p className="px-0.5 text-xs text-muted-foreground">
              Each date joins a festival by itself. Open a later one to pick its festival.
            </p>
          }
        >
          {firstDate}
        </PickGroup>
      ) : null}
      {coming.length ? list(coming, false) : <p className="text-sm">No later date is still to come.</p>}
      {past.length ? (
        <section className="grid gap-2" aria-labelledby="event-past-dates">
          <h3 id="event-past-dates" className="text-sm font-medium">
            Past
          </h3>
          {list(past, true)}
        </section>
      ) : null}
    </div>
  )
}

/** The dates still to come, soonest first, and the ones before the site's today, newest first. */
function splitDates({ dates, today }: EventSeries) {
  const byStart = [...dates].sort((a, b) =>
    `${a.startDate}T${a.startTime}`.localeCompare(`${b.startDate}T${b.startTime}`)
  )
  return {
    coming: byStart.filter((date) => date.startDate >= today),
    past: byStart.filter((date) => date.startDate < today).reverse(),
  }
}

/** On one date of a repeating event: whose date it is, and a way back. */
export function SeriesDateNote({
  main,
  editedAlone,
  disabled,
  onOpenMain,
}: {
  main: { id: string; title: string }
  editedAlone: boolean
  disabled: boolean
  onOpenMain: () => void
}) {
  return (
      <div className="grid gap-3">
        <p className="text-sm text-muted-foreground">
          One date of {main.title}.{" "}
          {editedAlone
            ? "It was changed on its own, so changes to the main event skip it."
            : "A change here reaches this date only, and changes to the main event skip it after that."}
        </p>
        <Button
          type="button"
          variant="outline"
          className="shrink-0"
          disabled={disabled}
          onClick={onOpenMain}
        >
          Open main event
        </Button>
      </div>
  )
}
