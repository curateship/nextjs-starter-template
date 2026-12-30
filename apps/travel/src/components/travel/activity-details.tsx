import * as React from "react"
import {
  BanknoteIcon,
  BookmarkCheckIcon,
  BookmarkPlusIcon,
  CalendarHeartIcon,
  CalendarIcon,
  ChevronDownIcon,
  ClockIcon,
  CloudIcon,
  FlagIcon,
  MapPinIcon,
  ShapesIcon,
  StarIcon,
  SunMediumIcon,
} from "lucide-react"

import { NOT_RATED } from "@/components/travel/stars"
import { canRate, ActivityRatingFields } from "@/components/travel/activity-rating-fields"
import { ActivityPlaceFields, ActivityPlaceReading, hasPlaceToRead } from "@/components/travel/activity-place-fields"
import { useBoardActions } from "@/components/travel/board-actions"
import { NameInPlace, SavingInput } from "@/components/travel/saving-fields"
import { typeOf, useTrip } from "@/components/travel/trip-context"
import { ActivityTypeIcon, TypeChip } from "@/components/travel/type-icon"
import { PickMenuRow, PickRow, PropertyName, ReadRow, TickRow } from "@/components/travel/pick-rows"
import { StartTimeField } from "@/components/travel/start-time-field"
import { TodayChip } from "@/components/travel/today-chip"
import { useDayLabel } from "@/components/travel/use-day-label"
import { useDayPlan } from "@/components/travel/use-day-plan"
import { useSaveActivity, type ActivityPatch } from "@/components/travel/use-save-activity"
import { useShorterPanel } from "@/components/travel/use-shorter-panel"
import { useShownValue } from "@/components/travel/use-shown-value"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import type { Activity } from "@/lib/api/travel/trips"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { endsLine, formatMinutes, formatTime } from "@/lib/travel/board"
import { todaysDay } from "@/lib/travel/dates"
import { PROPERTY_ROW } from "@/lib/travel/property-row"
import { cardRainLine } from "@/lib/travel/rainy-day"
import { weatherRow } from "@/lib/travel/weather"
import { WEATHER_ICON } from "@/lib/travel/weather-icons"
import { isRepeatCard, type DrawnCard } from "@/lib/travel/repeat-cards"
import { MAX_TRIP_DAYS, DAY_PART_LABEL, DAY_PARTS, formatMoney, parseMoney, type DayPart } from "@/lib/travel/rules"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

const IDEAS = "ideas"
const NO_PART = "any"
const NO_TYPE = "none"
const LOOK = "property" as const

/** The main words, then the rest in grey after a dot, as Tyler drew "8:10 AM · 3h". */
export function Value({ main, more }: { main: React.ReactNode; more?: (string | null)[] }) {
  const rest = (more ?? []).filter(Boolean).join(" · ")
  return (
    <span className="min-w-0">
      {main}
      {rest ? <span className="text-muted-foreground"> · {rest}</span> : null}
    </span>
  )
}

/**
 * The open activity's name in the right panel's header, written in place
 * (task "Misc 3"; Tyler, 20 Dec 2026: "make the header title editable", after
 * a large copy of it under the header went).
 */
export function ActivityTitle({ activity, readOnly: locked = false }: { activity: DrawnCard; readOnly?: boolean }) {
  const { readOnly } = useTrip()
  const [save] = useSaveActivity(activity.id)
  return <NameInPlace value={activity.title} maxLength={200} readOnly={readOnly || locked} onSave={(title) => save({ title })} />
}

/**
 * The open activity's details in the right panel, one line each (task "Misc
 * 3": "revamp ui", Tyler's drawing of 20 Dec 2026): an icon and the name in
 * grey, then the value. Type is a chip in its colour, Must do a tick box, and
 * the place is underlined. A line with choices drops them in one press; a
 * typed value or a whole card opens a small box. Every field saves itself.
 * With no signal the lines show but nothing opens, except Place, which then
 * only reads (Travel polish 8, part 11). The picture is set from the row of
 * photos under the lines, so it has no line of its own.
 */
export function ActivityDetails({ activity }: { activity: Activity }) {
  const dayLabel = useDayLabel()
  const { page, typesById, readOnly } = useTrip()
  const { trip } = page
  const today = todaysDay(trip)
  const actions = useBoardActions()
  const [save] = useSaveActivity(activity.id)
  const mustDo = useShownValue(activity.mustDo, (next) => save({ mustDo: next }))
  const type = typeOf(activity, typesById)
  const rows = useShorterPanel(activity, type, canRate(activity, trip))
  const time = activity.startTime ? formatTime(activity.startTime) : null
  const length = activity.durationMinutes === null ? null : formatMinutes(activity.durationMinutes)
  const nights = activity.nights ? `${activity.nights} ${activity.nights === 1 ? "night" : "nights"}` : null
  const timeMain = time ?? length ?? nights

  return (
    <div className="@container/details -mx-2 grid">
      <TypeRow activity={activity} disabled={readOnly} />
      {/* More Travel features part 4: AI plans around it, Filter can show only these, and it warns when left in
          Ideas. The flag, not the drawing's star, as on the card, so it isn't read as a rating. It changes on the
          click (Travel polish 5, part 24). */}
      {rows.mustDo ? (
        <TickRow
          id={`activity-${activity.id}-must-do`}
          icon={<FlagIcon />}
          label="Must do"
          checked={mustDo.value}
          disabled={readOnly}
          onChange={mustDo.set}
        />
      ) : null}
      <PickMenuRow
        look={LOOK}
        icon={<CalendarIcon />}
        label="Day"
        disabled={readOnly}
        value={activity.day === null ? "Ideas" : <DayValue day={activity.day} />}
        selected={activity.day === null ? IDEAS : String(activity.day)}
        options={[
          { value: IDEAS, label: "Ideas" },
          ...Array.from({ length: trip.days }, (_, index) => ({
            value: String(index + 1),
            label: dayLabel(index + 1, trip.startDate, today),
          })),
        ]}
        onPick={(value) => void actions.moveTo(activity, value === IDEAS ? null : Number(value))}
      />
      <PickRow
        look={LOOK}
        icon={<ClockIcon />}
        label="Time"
        disabled={readOnly}
        empty={!timeMain}
        value={timeMain ? <Value main={timeMain} more={[time ? length : null, time || length ? nights : null]} /> : "None"}
      >
        <TimeFields activity={activity} save={save} />
        {type?.builtin === "hotel" || activity.nights ? <NightsField activity={activity} /> : null}
      </PickRow>
      {activity.day !== null && !activity.startTime ? (
        // A rough time for a card with no start time; the day sorts by it (Travel features part 2).
        <PickMenuRow
          look={LOOK}
          icon={<SunMediumIcon />}
          label="Part of day"
          disabled={readOnly}
          empty={!activity.dayPart}
          value={activity.dayPart ? DAY_PART_LABEL[activity.dayPart] : "Any time"}
          selected={activity.dayPart ?? NO_PART}
          options={[{ value: NO_PART, label: "Any time" }, ...DAY_PARTS.map((part) => ({ value: part, label: DAY_PART_LABEL[part] }))]}
          onPick={(value) => void save({ dayPart: value === NO_PART ? null : (value as DayPart) })}
        />
      ) : null}
      <DayRows activity={activity} />
      {rows.place ? <PlaceRow activity={activity} /> : null}
      {rows.place && activity.place ? <InPlacesRow activity={activity} /> : null}
      <PickRow
        look={LOOK}
        icon={<BanknoteIcon />}
        label="Cost"
        disabled={readOnly}
        empty={activity.costCents === null}
        value={activity.costCents === null ? "None" : formatMoney(activity.costCents, trip.currency)}
      >
        <CostField activity={activity} />
      </PickRow>
      {rows.rating ? <RatingRow activity={activity} disabled={readOnly} /> : null}
      {rows.showMore ? <ShowMore onClick={rows.showMore} /> : null}
    </div>
  )
}

/** The Day line's words. Today has the green chip in place of its date, as on the Board, so it fits on one line. */
export function DayValue({ day }: { day: number }) {
  const dayLabel = useDayLabel()
  const { page } = useTrip()
  if (day !== todaysDay(page.trip)) return dayLabel(day, page.trip.startDate)
  return (
    <span className="flex items-center gap-1.5">
      Day {day}
      <TodayChip />
    </span>
  )
}

/** Brings back the lines a Work activity leaves out (Travel features 9, part 147). */
export function ShowMore({ onClick }: { onClick: () => void }) {
  return (
    <Button type="button" variant="ghost" size="sm" className="justify-self-start px-2 font-normal text-muted-foreground" onClick={onClick}>
      <ChevronDownIcon className="size-4" />
      Show more
    </Button>
  )
}

/** Its type, as a chip in its colour. Shared with an open repeat (`repeat-panel.tsx`), as the lines under it are. */
export function TypeRow({ activity, disabled }: { activity: DrawnCard; disabled: boolean }) {
  const { page, typesById } = useTrip()
  const [save] = useSaveActivity(activity.id)
  // The type as it is everywhere, whatever colour a repeat of it was given.
  const type = activity.typeId ? typesById.get(activity.typeId) : undefined
  return (
    <PickMenuRow
      look={LOOK}
      icon={<ShapesIcon />}
      label="Type"
      disabled={disabled}
      empty={!type}
      value={type ? <TypeChip type={type} className="max-w-full py-0 align-top" /> : "None"}
      selected={activity.typeId ?? NO_TYPE}
      options={[
        { value: NO_TYPE, label: <span className="text-muted-foreground">No type</span> },
        ...page.types.map((item) => ({
          value: item.id,
          label: (
            <>
              <ActivityTypeIcon type={item} />
              {item.name}
            </>
          ),
        })),
      ]}
      onPick={(typeId) => void save({ typeId: typeId === NO_TYPE ? null : typeId })}
    />
  )
}

/** The day's weather and holiday live here, not on the day's heading (Tyler, 4 Nov 2026). */
export function DayRows({ activity }: { activity: DrawnCard }) {
  const { weather } = useTrip()
  if (activity.day === null) return null
  const outlook = weatherRow(weather, activity.day)
  const rainAtHour = cardRainLine(activity, weather.forecast)
  const holiday = weather.holidays.find((item) => item.day === activity.day)
  const WeatherIcon = outlook?.kind ? WEATHER_ICON[outlook.kind] : CloudIcon
  return (
    <>
      {outlook ? (
        // Read only: the forecast, or what the day is usually like, then the rain at the card's hour outdoors.
        <ReadRow icon={<WeatherIcon />} label="Weather">
          <Value main={<span className="tabular-nums">{outlook.main}</span>} more={[outlook.more, rainAtHour]} />
        </ReadRow>
      ) : null}
      {holiday ? (
        <ReadRow icon={<CalendarHeartIcon />} label="Holiday">
          {holiday.name}
        </ReadRow>
      ) : null}
    </>
  )
}

/**
 * Whether the place is in Places too: "Saved", or a click that saves it there
 * (Travel features 11, part 29). An activity that is only a name is no place,
 * so it has no such line.
 */
function InPlacesRow({ activity }: { activity: Activity }) {
  const { page, readOnly } = useTrip()
  const actions = useBoardActions()
  if (page.savedIds.includes(activity.id)) {
    return (
      <ReadRow icon={<BookmarkCheckIcon />} label="In Places">
        Saved
      </ReadRow>
    )
  }
  if (readOnly) return null
  return (
    <button
      type="button"
      className={cn(PROPERTY_ROW, "hover:bg-muted", focusRingInset)}
      onClick={() => (actions.busy ? undefined : void actions.savePlaces([activity.id]))}
    >
      <PropertyName icon={<BookmarkPlusIcon />} label="In Places" />
      <span className="truncate underline decoration-muted-foreground/40 underline-offset-4">Save to Places</span>
    </button>
  )
}

/** Where it is. `closed` keeps what is saved there to read, and nothing to change. */
export function PlaceRow({ activity, closed = false }: { activity: DrawnCard; closed?: boolean }) {
  const { readOnly } = useTrip()
  const reads = readOnly || closed
  return (
    <PickRow
      look={LOOK}
      icon={<MapPinIcon />}
      label="Place"
      disabled={reads && !hasPlaceToRead(activity)}
      empty={!activity.place?.name && !activity.place?.address}
      value={
        activity.place?.name || activity.place?.address ? (
          <span className="underline decoration-muted-foreground/40 underline-offset-4">
            {activity.place.name || activity.place.address}
          </span>
        ) : (
          "None"
        )
      }
    >
      <PlaceBox activity={activity} closed={reads} />
    </PickRow>
  )
}

export function RatingRow({ activity, disabled }: { activity: DrawnCard; disabled: boolean }) {
  return (
    <PickRow
      look={LOOK}
      icon={<StarIcon />}
      label="Rating"
      disabled={disabled}
      empty={!activity.rating}
      value={activity.rating ? `${activity.rating} of 5` : NOT_RATED}
    >
      <ActivityRatingFields activity={activity} />
    </PickRow>
  )
}

/** Place's box: the fields, or only what is saved when it was opened with no signal. A signal lost while typing keeps the fields. */
function PlaceBox({ activity, closed }: { activity: DrawnCard; closed: boolean }) {
  const [reading] = React.useState(closed)
  return reading ? <ActivityPlaceReading activity={activity} /> : <ActivityPlaceFields activity={activity} />
}

/** Nights, for a stay (task part 9), under its time. */
function NightsField({ activity }: { activity: Activity }) {
  const [save] = useSaveActivity(activity.id)
  const id = `activity-${activity.id}-nights`
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>Nights</Label>
      <SavingInput
        id={id}
        inputMode="numeric"
        className="w-20"
        value={activity.nights === null ? "" : String(activity.nights)}
        onSave={(next) => {
          const nights = next.trim() === "" ? null : Number(next)
          if (nights !== null && (!Number.isInteger(nights) || nights < 1 || nights > MAX_TRIP_DAYS)) {
            showErrorToast(`Nights is a whole number from 1 to ${MAX_TRIP_DAYS}.`)
            return Promise.resolve(false)
          }
          return save({ nights })
        }}
      />
    </div>
  )
}

/** The cost in the trip's one currency, which the trip's Money card adds up. */
export function CostField({ activity }: { activity: DrawnCard }) {
  const { page } = useTrip()
  const currency = page.trip.currency
  const [save] = useSaveActivity(activity.id)
  const id = `activity-${activity.id}-cost`
  return (
    <div className="grid gap-2">
      {/* The row already says Cost (Tyler, 4 Nov 2026: "Remove all these duplicate labels"). */}
      <Label htmlFor={id} className="sr-only">
        Cost ({currency})
      </Label>
      <SavingInput
        id={id}
        inputMode="decimal"
        value={activity.costCents === null ? "" : formatMoney(activity.costCents, currency)}
        placeholder={`0 ${currency}`}
        putBack
        onSave={(next) => {
          if (!next.trim()) return save({ costCents: null })
          const cents = parseMoney(next)
          if (cents === null) {
            showErrorToast("Type the cost as a number, such as 1200 or 12.50.")
            return Promise.resolve(false)
          }
          return save({ costCents: cents })
        }}
      />
    </div>
  )
}

/** Start time and length (task part 4), and nights for a stay (task part 9). */
export function TimeFields({
  activity,
  save,
}: {
  activity: DrawnCard
  save: (patch: ActivityPatch) => Promise<boolean>
}) {
  const idBase = `activity-${activity.id}`
  const plan = useDayPlan()
  const [time, setTime] = React.useState(activity.startTime ?? "")
  const [savedTime, setSavedTime] = React.useState(activity.startTime)
  if (activity.startTime !== savedTime) {
    setSavedTime(activity.startTime)
    setTime(activity.startTime ?? "")
  }
  // The start time last sent, so Clear then leaving the box is one save, not two.
  const sentTime = React.useRef(activity.startTime)
  React.useEffect(() => {
    sentTime.current = activity.startTime
  }, [activity.startTime])
  async function saveTime(next: string | null) {
    if (next === sentTime.current) return
    sentTime.current = next
    // A refused save is tried again the next time the box is left.
    if (!(await save({ startTime: next }))) sentTime.current = activity.startTime
  }
  const hours = activity.durationMinutes === null ? "" : String(Math.floor(activity.durationMinutes / 60))
  const minutes = activity.durationMinutes === null ? "" : String(activity.durationMinutes % 60)

  const ends = endsLine(activity.startTime, activity.durationMinutes)

  // The length last sent, so minutes typed while the hours are still saving are added to them.
  const length = React.useRef(activity.durationMinutes)
  React.useEffect(() => {
    length.current = activity.durationMinutes
  }, [activity.durationMinutes])

  /** Saves one of the two boxes with what the other holds. Whole numbers only (Travel polish 2, part 2). */
  async function saveLength(part: "hours" | "minutes", typed: string) {
    const text = typed.trim()
    if (!/^\d*$/.test(text)) {
      showErrorToast("Type whole hours and minutes, such as 1 h 30 m.")
      return false
    }
    const was = length.current ?? 0
    const total = part === "hours" ? Number(text) * 60 + (was % 60) : was - (was % 60) + Number(text)
    const durationMinutes = total || null
    if (durationMinutes === length.current) return true
    length.current = durationMinutes
    const ok = await save({ durationMinutes })
    if (!ok) length.current = activity.durationMinutes
    return ok
  }

  return (
    <>
      <StartTimeField
        id={`${idBase}-time`}
        value={time}
        times={plan.times(activity.day, isRepeatCard(activity) ? activity.repeat.seriesId : activity.id)}
        hours={plan.hoursOn(activity.day ?? 1)}
        onChange={setTime}
        onCommit={(next) => void saveTime(next || null)}
      />
      <div className="grid gap-2">
        <Label htmlFor={`${idBase}-hours`}>Length</Label>
        <div className="flex items-center gap-2">
          <SavingInput
            id={`${idBase}-hours`}
            aria-label="Hours"
            inputMode="numeric"
            className="w-16"
            value={hours}
            putBack
            onSave={(next) => saveLength("hours", next)}
          />
          <span className="text-sm text-muted-foreground">h</span>
          <SavingInput
            id={`${idBase}-minutes`}
            aria-label="Minutes"
            inputMode="numeric"
            className="w-16"
            value={minutes}
            putBack
            onSave={(next) => saveLength("minutes", next)}
          />
          <span className="text-sm text-muted-foreground">m</span>
        </div>
        {/* From the saved time and length, so it changes as each saves (Travel polish 6, part 26). */}
        {ends ? <p className="text-xs text-muted-foreground">{ends}</p> : null}
      </div>
    </>
  )
}
