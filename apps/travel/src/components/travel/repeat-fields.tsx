import * as React from "react"

import { useDayLabel } from "@/components/travel/use-day-label"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { NumberField } from "@/components/ui/number-field"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { MAX_REPEAT_GAP, picksDays, WORKDAYS, type RepeatRule } from "@/lib/travel/repeat-rules"
import { isWorkdays, WEEK, weekdayOf } from "@/lib/travel/repeat-words"
import { dateOfDay } from "@/lib/travel/dates"
import { MAX_TRIP_DAYS } from "@/lib/travel/rules"
import { showErrorToast } from "@/lib/toast/error-toast"

/** The days of a rule, without its times. */
export type RepeatDays = Pick<RepeatRule, "kind" | "weekdays" | "everyOther" | "every" | "perWeek" | "from" | "to" | "after">

/** What picking a kind of repeat starts from: every day of the trip. */
export const EVERY_DAY: RepeatDays = { kind: "daily", weekdays: [], everyOther: false, every: 2, perWeek: 3, from: null, to: null, after: null }

const NONE = "none"
const TRIP = "trip"
const COUNT = "count"

type Choice = typeof NONE | "daily" | "workdays" | "pick" | "every" | "weekly" | "days"
/** The most times a week, three a day. */
const MAX_PER_WEEK = 21

/**
 * Which days a repeat is on (Travel features 9, parts 11, 12, 111, 112, 115
 * and 117): in New activity, in a card's Repeat, and in the open repeat's
 * Repeat line. Weekdays need dates, so a trip with none doesn't list them. Days
 * put there one by one, for so many times a week, have no first or last day.
 */
export function RepeatFields({
  id,
  value,
  onChange,
  trip,
  startDay,
  optional = false,
  fits,
}: {
  id: string
  /** Null is "Does not repeat", which only New activity has. */
  value: RepeatDays | null
  onChange: (next: RepeatDays | null) => void
  trip: { days: number; startDate: string | null }
  /** The day it is added from: the weekday ticked to start with, and the day "Every 2 days" counts from. */
  startDay: number
  optional?: boolean
  /** How many of "A number of times" the trip has room for, once there is a repeat to count. */
  fits?: number
}) {
  const dayLabel = useDayLabel()
  const [picking, setPicking] = React.useState(false)
  const choice: Choice = !value
    ? NONE
    : value.kind === "weekdays"
      ? picking || !isWorkdays(value.weekdays)
        ? "pick"
        : "workdays"
      : value.kind
  const base: RepeatDays = value ?? EVERY_DAY
  const set = (patch: Partial<RepeatDays>) => onChange({ ...base, ...patch })
  const dated = trip.startDate !== null

  function choose(next: Choice) {
    setPicking(next === "pick")
    if (next === NONE) onChange(null)
    else if (next === "daily") set({ kind: "daily" })
    else if (next === "workdays") set({ kind: "weekdays", weekdays: [...WORKDAYS] })
    else if (next === "pick") {
      const day = weekdayOf(dateOfDay(trip.startDate, startDay))
      set({ kind: "weekdays", weekdays: value?.kind === "weekdays" ? value.weekdays : day === null ? [] : [day] })
    } else if (next === "every") set({ kind: "every", from: base.from ?? (startDay > 1 ? startDay : null) })
    // Days put there by hand have no first, last or number of times.
    else set({ kind: next, from: null, to: null, after: null })
  }

  const days = Array.from({ length: trip.days }, (_, index) => index + 1)
  return (
    <>
      <div className="grid gap-2">
        <Label htmlFor={`${id}-repeat`}>Repeat</Label>
        <Select value={choice} onValueChange={(next) => choose(next as Choice)}>
          <SelectTrigger id={`${id}-repeat`} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {optional ? <SelectItem value={NONE}>Does not repeat</SelectItem> : null}
            <SelectItem value="daily">Every day</SelectItem>
            {dated || choice === "workdays" ? <SelectItem value="workdays">Weekdays</SelectItem> : null}
            {dated || choice === "pick" ? <SelectItem value="pick">Pick weekdays</SelectItem> : null}
            <SelectItem value="every">Every few days</SelectItem>
            <SelectItem value="weekly">So many times a week</SelectItem>
            {/* What cards joined into one repeat are on. Nothing else starts as it. */}
            {choice === "days" ? <SelectItem value="days">Its own days</SelectItem> : null}
          </SelectContent>
        </Select>
        {value?.kind === "weekdays" && !dated ? (
          <p className="text-xs text-muted-foreground">Add a start date to see this repeat.</p>
        ) : null}
      </div>
      {value?.kind === "weekdays" ? (
        <>
          {choice === "pick" ? (
            <div role="group" aria-label="Weekdays" className="grid grid-cols-7 gap-1">
              {WEEK.map((each) => (
                <label key={each.value} className="grid cursor-pointer justify-items-center gap-1.5 text-xs text-muted-foreground">
                  <Checkbox
                    aria-label={each.long}
                    checked={value.weekdays.includes(each.value)}
                    onCheckedChange={(on) => {
                      const weekdays = on === true ? [...value.weekdays, each.value] : value.weekdays.filter((day) => day !== each.value)
                      if (weekdays.length) set({ weekdays })
                      else showErrorToast("A repeat needs at least one weekday.")
                    }}
                  />
                  <span aria-hidden>{each.short}</span>
                </label>
              ))}
            </div>
          ) : null}
          <div className="grid gap-2">
            <Label htmlFor={`${id}-weeks`}>Weeks</Label>
            <Select value={value.everyOther ? "other" : "all"} onValueChange={(next) => set({ everyOther: next === "other" })}>
              <SelectTrigger id={`${id}-weeks`} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Every week</SelectItem>
                <SelectItem value="other">Every other week</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </>
      ) : null}
      {value?.kind === "every" ? (
        <NumberField
          id={`${id}-every`}
          label="Days from one to the next"
          value={value.every}
          min={2}
          max={MAX_REPEAT_GAP}
          inputClassName="w-20"
          onChange={(every) => set({ every })}
        />
      ) : null}
      {value?.kind === "weekly" ? (
        <div className="grid gap-2">
          <NumberField
            id={`${id}-per-week`}
            label="Times a week"
            value={value.perWeek}
            min={1}
            max={MAX_PER_WEEK}
            inputClassName="w-20"
            onChange={(perWeek) => set({ perWeek })}
          />
          <p className="text-xs text-muted-foreground">It waits at the top of Ideas. Drag it onto the days you want.</p>
        </div>
      ) : null}
      {value && !picksDays(value) ? (
        <>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid min-w-0 gap-2">
              <Label htmlFor={`${id}-from`}>First day</Label>
              <Select
                value={value.from === null ? TRIP : String(value.from)}
                onValueChange={(next) => {
                  const from = next === TRIP ? null : Number(next)
                  set({ from, to: from !== null && value.to !== null && value.to < from ? from : value.to })
                }}
              >
                <SelectTrigger id={`${id}-from`} className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={TRIP}>Trip start</SelectItem>
                  {days.map((day) => (
                    <SelectItem key={day} value={String(day)}>
                      {dayLabel(day, trip.startDate)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid min-w-0 gap-2">
              <Label htmlFor={`${id}-to`}>Last day</Label>
              <Select
                value={value.after !== null ? COUNT : value.to === null ? TRIP : String(value.to)}
                onValueChange={(next) =>
                  next === COUNT ? set({ to: null, after: 10 }) : set({ to: next === TRIP ? null : Number(next), after: null })
                }
              >
                <SelectTrigger id={`${id}-to`} className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={TRIP}>Trip end</SelectItem>
                  <SelectItem value={COUNT}>A number of times</SelectItem>
                  {days.slice((value.from ?? 1) - 1).map((day) => (
                    <SelectItem key={day} value={String(day)}>
                      {dayLabel(day, trip.startDate)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          {value.after !== null ? (
            <div className="grid gap-2">
              <NumberField
                id={`${id}-after`}
                label="Times"
                value={value.after}
                min={1}
                max={MAX_TRIP_DAYS}
                inputClassName="w-20"
                onChange={(after) => set({ after })}
              />
              {fits !== undefined && fits < value.after ? (
                <p className="text-xs text-muted-foreground">
                  {fits} of {value.after} fit in this trip.
                </p>
              ) : null}
            </div>
          ) : null}
        </>
      ) : null}
    </>
  )
}
