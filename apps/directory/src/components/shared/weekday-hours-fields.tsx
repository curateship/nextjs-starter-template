import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  LISTING_WEEKDAY_LABELS,
  LISTING_WEEKDAYS,
  type ListingHours,
  type ListingShift,
  type ListingWeekday,
} from "@/lib/directory/listing-details"
import { BoxProblem } from "@/components/shared/box-problem"

/**
 * A week of times, one row per weekday: a switch, a start and an end. A
 * listing's opening hours and a deal's times both use it, because they are the
 * same shape and a deal can copy a listing's hours straight across.
 */
export function WeekdayHoursFields({
  idPrefix,
  words,
  newDay,
  hours,
  problem,
  disabled,
  onChange,
}: {
  /** Unique on the page, like "listing-hours". */
  idPrefix: string
  /** The column headings, like "Opens" and "Closes". */
  words: { start: string; end: string }
  /** The times a day gets when it is switched on. */
  newDay: ListingShift
  hours: ListingHours
  /** A day refused for missing a time: its empty box is marked, with why under the day. */
  problem?: { day: ListingWeekday; words: string }
  disabled: boolean
  onChange: (hours: ListingHours) => void
}) {
  const updateDay = (day: ListingWeekday, next: ListingHours[ListingWeekday]) =>
    onChange({ ...hours, [day]: next })

  /** Only a finished Monday is worth copying, so the button waits for both its times. */
  const monday = hours.monday?.open && hours.monday.close ? hours.monday : null

  // Columns follow the box it sits in, never the screen: a listing's hours
  // sit in the narrow box its Hours line opens, where a day's two times go side by side under it.
  return (
    <div className="@container grid gap-4">
      <div className="hidden grid-cols-[minmax(8rem,1fr)_1fr_1fr] gap-4 text-sm font-medium @md:grid">
        <span>Day</span>
        <span>{words.start}</span>
        <span>{words.end}</span>
      </div>
      <div className="grid gap-4">
        {LISTING_WEEKDAYS.map((day) => (
          <WeekdayRow
            key={day}
            idPrefix={idPrefix}
            words={words}
            newDay={newDay}
            day={day}
            value={hours[day]}
            problem={day === problem?.day ? problem.words : undefined}
            disabled={disabled}
            onChange={(next) => updateDay(day, next)}
          />
        ))}
      </div>
      {monday ? (
        <div>
          <Button
            type="button"
            variant="outline"
            disabled={disabled}
            onClick={() => {
              // A copy per day, so editing Tuesday afterwards does not also
              // edit Wednesday.
              const copy = () => ({ ...monday })
              onChange({
                ...hours,
                tuesday: copy(),
                wednesday: copy(),
                thursday: copy(),
                friday: copy(),
              })
            }}
          >
            Copy Monday to weekdays
          </Button>
        </div>
      ) : null}
    </div>
  )
}

/** One weekday: the switch that opens it, and the two times it is open. */
function WeekdayRow({
  idPrefix,
  words,
  newDay,
  day,
  value,
  problem,
  disabled,
  onChange,
}: {
  idPrefix: string
  words: { start: string; end: string }
  newDay: ListingShift
  day: ListingWeekday
  value: ListingHours[ListingWeekday]
  problem?: string
  disabled: boolean
  onChange: (value: ListingHours[ListingWeekday]) => void
}) {
  const name = LISTING_WEEKDAY_LABELS[day]
  const start = words.start.toLowerCase()
  const end = words.end.toLowerCase()
  const openId = `${idPrefix}-${day}-open`
  const closeId = `${idPrefix}-${day}-close`
  const mark = (time: string | undefined) =>
    problem && !time ? { "aria-invalid": true, "aria-describedby": `${idPrefix}-${day}-problem` } : {}

  return (
    <div className="grid gap-2 @md:grid-cols-[minmax(8rem,1fr)_1fr_1fr] @md:items-end @md:gap-4">
      <div className="flex h-8 items-center gap-2">
        <Checkbox
          id={`${idPrefix}-${day}`}
          checked={Boolean(value)}
          disabled={disabled}
          onCheckedChange={(checked) =>
            onChange(checked ? { ...newDay } : null)
          }
        />
        <Label htmlFor={`${idPrefix}-${day}`}>{name}</Label>
      </div>
      <div className="grid grid-cols-2 gap-2 @md:contents">
      <div className="grid gap-2">
        <Label htmlFor={openId} className="@md:sr-only">
          {name} {start}
        </Label>
        <Input
          id={openId}
          type="time"
          value={value?.open ?? ""}
          {...mark(value?.open)}
          disabled={disabled || !value}
          onChange={(event) =>
            value && onChange({ ...value, open: event.target.value })
          }
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor={closeId} className="@md:sr-only">
          {name} {end}
        </Label>
        <Input
          id={closeId}
          type="time"
          value={value?.close ?? ""}
          {...mark(value?.close)}
          disabled={disabled || !value}
          onChange={(event) =>
            value && onChange({ ...value, close: event.target.value })
          }
        />
      </div>
      </div>
      <div className="empty:hidden @md:col-span-3">
        <BoxProblem id={`${idPrefix}-${day}`} words={problem} />
      </div>
    </div>
  )
}
