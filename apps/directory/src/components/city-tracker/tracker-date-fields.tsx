import * as React from "react"

import { DatePicker } from "@/components/ui/date-picker"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  MONTH_NAMES,
  readTrackerDate,
  SEASON_NAMES,
  TRACKER_EXACT_LABELS,
  TRACKER_EXACTNESS,
  type TrackerDate,
  type TrackerExact,
} from "@/lib/city-tracker/tracker-date"
import { dayForPicker, dayFromPicker } from "@/lib/events/picker-day"

type Draft = { exact: TrackerExact | "none"; day: string; month: number; season: number; year: string }

function draftOf(value: TrackerDate | null, today: string, none: boolean): Draft {
  const day = value?.start ?? today
  const month = Number(day.slice(5, 7)) - 1
  return {
    exact: value?.exact ?? (none ? "none" : "day"),
    day: value?.exact === "day" || !value ? day : "",
    month,
    season: Math.floor(month / 3),
    year: day.slice(0, 4),
  }
}

const two = (value: number) => String(value).padStart(2, "0")

/** The date typed so far, null for "No date yet", or undefined while it is unfinished. */
function dateOf(draft: Draft): TrackerDate | null | undefined {
  if (draft.exact === "none") return null
  const start =
    draft.exact === "day"
      ? draft.day
      : `${draft.year}-${two(draft.exact === "month" ? draft.month + 1 : draft.exact === "season" ? draft.season * 3 + 1 : 1)}-01`
  return readTrackerDate({ start, exact: draft.exact }) ?? undefined
}

/**
 * A date as exact as somebody knows it (task city-tracker/01, Part 3): a day,
 * a month, a season or a year. `onChange` gets undefined while it is
 * unfinished, so a window can refuse it.
 */
export function TrackerDateFields({
  id,
  value,
  today,
  none,
  disabled = false,
  invalid = false,
  onChange,
}: {
  id: string
  /** What it starts from. */
  value: TrackerDate | null
  /** The site's own day, where an empty one opens. */
  today: string
  /** The words for no date at all, such as "Not known". Left out where a date is needed. */
  none?: string
  disabled?: boolean
  invalid?: boolean
  onChange: (date: TrackerDate | null | undefined) => void
}) {
  const [draft, setDraft] = React.useState(() => draftOf(value, today, none !== undefined))
  const change = (patch: Partial<Draft>) => {
    const next = { ...draft, ...patch }
    setDraft(next)
    onChange(dateOf(next))
  }
  const year = (
    <Input
      id={`${id}-year`}
      aria-label="Year"
      inputMode="numeric"
      maxLength={4}
      placeholder="Year"
      className="w-20"
      value={draft.year}
      disabled={disabled}
      aria-invalid={invalid || undefined}
      onChange={(event) => change({ year: event.target.value.replace(/\D/g, "") })}
    />
  )
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select
        value={draft.exact}
        disabled={disabled}
        onValueChange={(next) => change({ exact: next as Draft["exact"], ...(next === "day" && !draft.day ? { day: today } : {}) })}
      >
        <SelectTrigger id={id} className="w-fit" aria-invalid={invalid || undefined}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {none === undefined ? null : <SelectItem value="none">{none}</SelectItem>}
          {TRACKER_EXACTNESS.map((exact) => (
            <SelectItem key={exact} value={exact}>
              {TRACKER_EXACT_LABELS[exact]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {draft.exact === "day" ? (
        <DatePicker
          short
          className="w-auto"
          value={dayForPicker(draft.day)}
          disabled={disabled}
          aria-invalid={invalid}
          onChange={(date) => date && change({ day: dayFromPicker(date) })}
        />
      ) : null}
      {draft.exact === "month" ? (
        <NamePicker label="Month" names={MONTH_NAMES} value={draft.month} disabled={disabled} onPick={(month) => change({ month })} />
      ) : null}
      {draft.exact === "season" ? (
        <NamePicker label="Season" names={SEASON_NAMES} value={draft.season} disabled={disabled} onPick={(season) => change({ season })} />
      ) : null}
      {draft.exact === "none" || draft.exact === "day" ? null : year}
    </div>
  )
}

function NamePicker({
  label,
  names,
  value,
  disabled,
  onPick,
}: {
  label: string
  names: readonly string[]
  value: number
  disabled: boolean
  onPick: (index: number) => void
}) {
  return (
    <Select value={String(value)} disabled={disabled} onValueChange={(next) => onPick(Number(next))}>
      <SelectTrigger aria-label={label} className="w-fit">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {names.map((name, index) => (
          <SelectItem key={name} value={String(index)}>
            {name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
