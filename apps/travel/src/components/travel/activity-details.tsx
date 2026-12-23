import * as React from "react"
import {
  BanknoteIcon,
  CalendarHeartIcon,
  CalendarIcon,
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
import { ActivityPlaceFields } from "@/components/travel/activity-place-fields"
import { useBoardActions } from "@/components/travel/board-actions"
import { dayLabel } from "@/components/travel/new-activity"
import { SavingInput } from "@/components/travel/saving-fields"
import { typeOf, useTrip } from "@/components/travel/trip-context"
import { ActivityTypeIcon, TypeChip } from "@/components/travel/type-icon"
import { PickMenuRow, PickRow, PropertyName } from "@/components/travel/pick-rows"
import { StartTimeField } from "@/components/travel/start-time-field"
import { useSaveActivity } from "@/components/travel/use-save-activity"
import { useShownValue } from "@/components/travel/use-shown-value"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import type { Activity } from "@/lib/api/travel/trips"
import { formatTime } from "@/lib/travel/board"
import { todaysDay } from "@/lib/travel/dates"
import { cardRainLine } from "@/lib/travel/rainy-day"
import { weatherRow } from "@/lib/travel/weather"
import { WEATHER_ICON } from "@/lib/travel/weather-icons"
import { PROPERTY_ROW } from "@/lib/travel/property-row"
import { MAX_TRIP_DAYS, DAY_PART_LABEL, DAY_PARTS, formatMoney, parseMoney, type DayPart } from "@/lib/travel/rules"
import type { UpdateActivityInput } from "@/lib/travel/schemas"
import { showErrorToast } from "@/lib/toast/error-toast"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

const IDEAS = "ideas"
const NO_PART = "any"
const NO_TYPE = "none"
const LOOK = "property" as const

/** "3h 30m", or null with no length. */
function lengthText(minutes: number | null) {
  if (minutes === null) return null
  return [Math.floor(minutes / 60) ? `${Math.floor(minutes / 60)}h` : null, minutes % 60 ? `${minutes % 60}m` : null].filter(Boolean).join(" ")
}

/** The main words, then the rest in grey after a dot, as Tyler drew "8:10 AM · 3h". */
function Value({ main, more }: { main: React.ReactNode; more?: (string | null)[] }) {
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
 * a large copy of it under the header went). It is as wide as its words and
 * shortens with the header like any title. Click it and type: Enter or
 * leaving it saves, Escape puts it back, and an emptied name goes back to the
 * saved one. A refused save keeps what was typed and the error toast says why.
 */
export function ActivityTitle({ activity }: { activity: Activity }) {
  const { readOnly } = useTrip()
  const [save] = useSaveActivity(activity.id)
  const [draft, setDraft] = React.useState<string | null>(null)
  async function commit() {
    const title = (draft ?? "").replace(/\s+/g, " ").trim()
    if (draft === null || !title || title === activity.title) {
      setDraft(null)
      return
    }
    if (await save({ title })) setDraft(null)
  }
  return (
    <input
      aria-label="Name"
      value={draft ?? activity.title}
      maxLength={200}
      readOnly={readOnly}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => void commit()}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault()
          event.currentTarget.blur()
        }
        if (event.key === "Escape" && draft !== null) {
          event.preventDefault()
          event.stopPropagation()
          setDraft(null)
        }
      }}
      // The header's own words, not a box: grey while pointed at or typed in, as the details' lines are, with
      // the keyboard ring drawn inside so the header never cuts it off.
      className={cn(
        "h-8 max-w-full min-w-0 truncate rounded-md bg-transparent px-1.5 [font:inherit] [field-sizing:content] outline-none",
        !readOnly && "hover:bg-muted focus:bg-muted",
        focusRingInset
      )}
    />
  )
}

/**
 * The open activity's details in the right panel, one line each (task "Misc
 * 3": "revamp ui", Tyler's drawing of 20 Dec 2026): an icon and the name in
 * grey, then the value. Type is a chip in its colour, Must do a tick box, and
 * the place is underlined. A line with choices drops them in one press; a
 * typed value or a whole card opens a small box. Every field saves itself.
 * With no signal the lines show but nothing opens. The picture is set from
 * the row of photos under the lines, so it has no line of its own.
 */
export function ActivityDetails({ activity }: { activity: Activity }) {
  const { page, typesById, weather, readOnly } = useTrip()
  const { trip } = page
  const today = todaysDay(trip)
  const actions = useBoardActions()
  const [save] = useSaveActivity(activity.id)
  const mustDo = useShownValue(activity.mustDo, (next) => save({ mustDo: next }))
  const type = typeOf(activity, typesById)
  const mustDoId = `activity-${activity.id}-must-do`

  // The day's weather and holiday live here, not on the day's heading (Tyler, 4 Nov 2026).
  const outlook = activity.day === null ? null : weatherRow(weather, activity.day)
  const rainAtHour = cardRainLine(activity, weather.forecast)
  const holiday = activity.day === null ? null : weather.holidays.find((item) => item.day === activity.day)
  const WeatherIcon = outlook?.kind ? WEATHER_ICON[outlook.kind] : CloudIcon
  const time = activity.startTime ? formatTime(activity.startTime) : null
  const length = lengthText(activity.durationMinutes)
  const nights = activity.nights ? `${activity.nights} ${activity.nights === 1 ? "night" : "nights"}` : null
  const timeMain = time ?? length ?? nights

  return (
    <div className="@container/details -mx-2 grid">
      <PickMenuRow
        look={LOOK}
        icon={<ShapesIcon />}
        label="Type"
        disabled={readOnly}
        empty={!type}
        value={type ? <TypeChip type={type} /> : "None"}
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
      {/* More Travel features part 4: AI plans around it, Filter can show only these, and it warns when left in
          Ideas. The tick box alone says it, with no Yes or No beside it (Tyler, 20 Dec 2026: "the "must do"
          checkmark makes no sense"). The flag, not the drawing's star, as on the card, so it isn't read as a
          rating. The whole line ticks it, and it changes on the click (Travel polish 5, part 24). */}
      {/* The tick box stays beside its name even where the other lines put the value under it. */}
      <label
        htmlFor={mustDoId}
        className={cn(PROPERTY_ROW, "grid-cols-[minmax(0,1fr)_auto] @[15rem]/details:grid-cols-[7rem_minmax(0,1fr)]", !readOnly && "cursor-pointer hover:bg-muted")}
      >
        <PropertyName icon={<FlagIcon />} label="Must do" />
        <span className="flex items-center">
          {/* Black, not the site's main colour (Tyler, 20 Dec 2026: "the must do checkbox should be black"). */}
          <Checkbox
            id={mustDoId}
            className="border-foreground data-checked:border-foreground data-checked:bg-foreground data-checked:text-background dark:data-checked:bg-foreground"
            checked={mustDo.value}
            disabled={readOnly}
            onCheckedChange={(checked) => mustDo.set(checked === true)}
          />
        </span>
      </label>
      <PickMenuRow
        look={LOOK}
        icon={<CalendarIcon />}
        label="Day"
        disabled={readOnly}
        value={activity.day === null ? "Ideas" : dayLabel(activity.day, trip.startDate, today)}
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
      {outlook ? (
        // Read only: the forecast, or what the day is usually like, then the rain at the card's hour outdoors.
        <div className={PROPERTY_ROW}>
          <PropertyName icon={<WeatherIcon />} label="Weather" />
          <Value main={<span className="tabular-nums">{outlook.main}</span>} more={[outlook.more, rainAtHour]} />
        </div>
      ) : null}
      {holiday ? (
        <div className={PROPERTY_ROW}>
          <PropertyName icon={<CalendarHeartIcon />} label="Holiday" />
          <span className="min-w-0 [overflow-wrap:anywhere]">{holiday.name}</span>
        </div>
      ) : null}
      <PickRow
        look={LOOK}
        icon={<MapPinIcon />}
        label="Place"
        disabled={readOnly}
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
        <ActivityPlaceFields activity={activity} />
      </PickRow>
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
      {canRate(activity, trip) ? (
        <PickRow
          look={LOOK}
          icon={<StarIcon />}
          label="Rating"
          disabled={readOnly}
          empty={!activity.rating}
          value={activity.rating ? `${activity.rating} of 5` : NOT_RATED}
        >
          <ActivityRatingFields activity={activity} />
        </PickRow>
      ) : null}
    </div>
  )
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
function CostField({ activity }: { activity: Activity }) {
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
function TimeFields({
  activity,
  save,
}: {
  activity: Activity
  save: (patch: Omit<UpdateActivityInput, "activityId">) => Promise<boolean>
}) {
  const idBase = `activity-${activity.id}`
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
        inIdeas={activity.day === null}
        onChange={setTime}
        onClear={() => {
          setTime("")
          void saveTime(null)
        }}
        onBlur={() => void saveTime(time || null)}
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
      </div>
    </>
  )
}
