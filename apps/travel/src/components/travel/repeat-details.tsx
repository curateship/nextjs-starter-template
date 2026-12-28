import * as React from "react"
import {
  BanknoteIcon,
  CalendarCheckIcon,
  CalendarDaysIcon,
  CalendarIcon,
  CalendarOffIcon,
  CalendarPlusIcon,
  ClockIcon,
  GaugeIcon,
  LayersIcon,
  MapPinCheckIcon,
  PaletteIcon,
  PowerIcon,
  RepeatIcon,
  Undo2Icon,
} from "lucide-react"

import { CostField, DayRows, DayValue, PlaceRow, RatingRow, ShowMore, TimeFields, TypeRow, Value } from "@/components/travel/activity-details"
import { OneLine } from "@/components/travel/one-line"
import { PickMenuRow, PickRow, PropertyName } from "@/components/travel/pick-rows"
import { useRepeatActions } from "@/components/travel/repeat-actions"
import { RepeatFields, type RepeatDays } from "@/components/travel/repeat-fields"
import { onlyTimes, SCOPE_LABEL, type Scope } from "@/components/travel/repeat-saving"
import { RepeatTimes, timesLine } from "@/components/travel/repeat-times"
import { SwitchLine } from "@/components/travel/switch-line"
import { typeOf, useTrip } from "@/components/travel/trip-context"
import { useDayLabel } from "@/components/travel/use-day-label"
import { useShorterPanel } from "@/components/travel/use-shorter-panel"
import { useCardSaving, useSaveActivity } from "@/components/travel/use-save-activity"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { TYPE_COLORS, TYPE_COLOR_BAR, TYPE_COLOR_LABEL, readTypeColor, type TypeColor } from "@/lib/travel/activity-types"
import { formatMinutes, formatTime } from "@/lib/travel/board"
import { dayHasPassed, todaysDay } from "@/lib/travel/dates"
import { PROPERTY_ROW } from "@/lib/travel/property-row"
import { runsOf, type RepeatCard } from "@/lib/travel/repeat-cards"
import { offSince } from "@/lib/travel/repeat-off"
import { REPEAT_RAIN_FROM, type RepeatRule } from "@/lib/travel/repeat-rules"
import type { RepeatPatch } from "@/lib/travel/repeat-schemas"
import { dayNumbers, kindWords, stretchWords } from "@/lib/travel/repeat-words"
import type { Repeat } from "@/lib/travel/repeats"
import { formatMoney } from "@/lib/travel/rules"
import { citiesOf } from "@/lib/travel/trip-cities"
import { cn } from "@/lib/utils"

const TYPES_COLOR = "type"
const ANYWHERE = "anywhere"

/** Only what the Repeat line's box changed, so the other half of a repeat cut in two keeps the rest of its own. */
function changedDays(rule: RepeatRule, next: RepeatDays): Partial<RepeatDays> {
  const keys = ["kind", "weekdays", "everyOther", "every", "perWeek", "from", "to", "after"] as const
  return Object.fromEntries(keys.filter((key) => next[key] !== rule[key]).map((key) => [key, next[key]]))
}

/** An open repeat's lines (Travel features 9, parts 11 to 33 and 108 to 132). `picked` are the days ticked under Pick days. */
export function RepeatDetails({
  card,
  scope,
  onScope,
  picked,
  onPicked,
}: {
  card: RepeatCard
  scope: Scope
  onScope: (scope: Scope) => void
  picked: readonly number[]
  onPicked: (days: number[]) => void
}) {
  const { page, repeats, typesById, readOnly } = useTrip()
  const { trip } = page
  const { repeat, run } = card
  const [save] = useSaveActivity(card.id)
  const { calledOff } = useCardSaving(card.id)
  const actions = useRepeatActions()
  const timesOnly = onlyTimes(scope)
  const locked = readOnly || timesOnly
  const fromDay = scope === "from" && run ? run.day : null
  const patch = (change: RepeatPatch) => actions.save({ repeatId: repeat.id, fromDay, patch: change })
  const time = card.startTime ? formatTime(card.startTime) : null
  const length = card.durationMinutes === null ? null : formatMinutes(card.durationMinutes)
  const own = run?.changed && !timesOnly ? (run.startTime ? formatTime(run.startTime) : "no time") : null
  const several = timesOnly ? null : timesLine(repeat.rule)
  const runs = runsOf(repeats, repeat)
  // Rated once for the whole repeat, once one of its days is Done or over.
  const rates = runs.some((each) => each.done || dayHasPassed(trip, each.day!))
  const rows = useShorterPanel(card, typeOf(card, typesById), rates)
  const off = offSince(repeat.offDays)
  return (
    <div className="@container/details -mx-2 grid">
      {run ? (
        <PickMenuRow
          look="property"
          icon={<CalendarDaysIcon />}
          label="Changes for"
          disabled={readOnly}
          value={SCOPE_LABEL[scope]}
          selected={scope}
          options={(["every", "day", "from", "days"] as const).map((value) => ({ value, label: SCOPE_LABEL[value] }))}
          onPick={(value) => {
            onScope(value as Scope)
            if (value === "days") onPicked([run.day])
          }}
        />
      ) : null}
      {scope === "days" && run ? <DaysRow card={card} picked={picked} onPicked={onPicked} /> : null}
      {timesOnly ? (
        <p className="px-2 pb-1 text-xs text-muted-foreground">
          Only the time, the length, the notes and the ticks can differ on one day. The rest is the same every day.
        </p>
      ) : null}
      <TypeRow activity={card} disabled={locked} />
      {run ? (
        <div className={PROPERTY_ROW}>
          <PropertyName icon={<CalendarIcon />} label="Day" />
          <OneLine>
            <DayValue day={run.day} />
          </OneLine>
        </div>
      ) : null}
      <PickRow
        look="property"
        icon={<RepeatIcon />}
        label="Repeat"
        disabled={locked}
        value={<Value main={kindWords(repeat.rule)} more={[stretchWords(repeat.rule)]} />}
      >
        <RepeatFields
          id={`repeat-${repeat.id}`}
          value={repeat.rule}
          trip={trip}
          startDay={run?.day ?? 1}
          fits={new Set(runs.map((each) => each.day)).size}
          onChange={(next) => (next ? void patch({ rule: changedDays(repeat.rule, next) }) : undefined)}
        />
      </PickRow>
      <PickRow
        look="property"
        icon={<ClockIcon />}
        label="Time"
        disabled={readOnly}
        empty={!several && !time && !length}
        value={
          several ? (
            <Value main={several} more={[own ? `${own} on this day` : null]} />
          ) : time || length ? (
            <Value main={time ?? length} more={[time ? length : null, own ? `${own} on this day` : null]} />
          ) : (
            "None"
          )
        }
      >
        {timesOnly ? <TimeFields key={calledOff} activity={card} save={save} /> : <RepeatTimes card={card} />}
        {run?.changed && scope !== "days" ? (
          <div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={actions.busy}
              onClick={() => void actions.setDays(repeat.id, [run], { ownTime: null })}
            >
              <Undo2Icon className="size-4" />
              Use the repeat's time on Day {run.day}
            </Button>
          </div>
        ) : null}
      </PickRow>
      {/* By this day's own time, whichever days the lines above change. */}
      <DayRows activity={card} />
      {rows.place ? <PlaceRow activity={card} closed={timesOnly} /> : null}
      <OnlyInRow repeat={repeat} disabled={locked} onSave={patch} />
      <PickRow
        look="property"
        icon={<BanknoteIcon />}
        label="Cost"
        disabled={locked}
        empty={repeat.costCents === null}
        value={
          repeat.costCents === null ? (
            "None"
          ) : (
            <Value main={formatMoney(repeat.costCents, trip.currency)} more={[repeat.costOnce ? "once" : "every day"]} />
          )
        }
      >
        <CostField activity={card} />
        <div className="grid gap-2">
          <Label htmlFor={`repeat-${repeat.id}-cost-once`}>Counted</Label>
          <Select value={repeat.costOnce ? "once" : "every"} onValueChange={(next) => void patch({ costOnce: next === "once" })}>
            <SelectTrigger id={`repeat-${repeat.id}-cost-once`} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="every">Every day</SelectItem>
              <SelectItem value="once">Once</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </PickRow>
      {rows.rating ? <RatingRow activity={card} disabled={locked} /> : null}
      <PickMenuRow
        look="property"
        icon={<PaletteIcon />}
        label="Colour"
        disabled={locked}
        empty={repeat.color === null}
        value={repeat.color === null ? "Same as its type" : <ColorName color={readTypeColor(repeat.color)} />}
        selected={repeat.color ?? TYPES_COLOR}
        options={[{ value: TYPES_COLOR, label: "Same as its type" }, ...TYPE_COLORS.map((color) => ({ value: color as string, label: <ColorName color={color} /> }))]}
        onPick={(color) => void patch({ color: color === TYPES_COLOR ? null : (color as TypeColor) })}
      />
      {/* Days put there one by one are never skipped. */}
      {repeat.rule.kind === "weekly" || repeat.rule.kind === "days" ? null : <SkipsRow repeat={repeat} disabled={locked} onSave={patch} />}
      <SwitchRow
        icon={<GaugeIcon />}
        label="Count in the day's bar"
        checked={repeat.inBar}
        disabled={locked}
        onSave={(inBar) => patch({ inBar })}
      />
      <SwitchRow
        icon={<LayersIcon />}
        label="Can be booked over"
        checked={repeat.bookOver}
        disabled={locked}
        onSave={(bookOver) => patch({ bookOver })}
      />
      {trip.startDate ? (
        <SwitchRow
          icon={<CalendarPlusIcon />}
          label="Phone calendar"
          checked={repeat.onPhone}
          disabled={locked}
          onSave={(onPhone) => patch({ onPhone })}
        />
      ) : null}
      <SwitchRow
        icon={<PowerIcon />}
        label="Switched on"
        hint={off === null ? null : `Off since Day ${off}`}
        checked={off === null}
        disabled={readOnly}
        onSave={(on) => actions.switchOn(repeat.id, on)}
      />
      {rows.showMore ? <ShowMore onClick={rows.showMore} /> : null}
    </div>
  )
}

/** One line with a switch at its end. */
function SwitchRow({ icon, label, ...line }: { icon: React.ReactNode } & Omit<React.ComponentProps<typeof SwitchLine>, "label"> & { label: string }) {
  return (
    <SwitchLine
      {...line}
      className="min-h-8 rounded-md px-2 py-0.5 text-sm"
      label={
        <span className="flex min-w-0 items-center gap-2 text-muted-foreground [&_svg]:size-4 [&_svg]:shrink-0">
          {icon}
          {label}
        </span>
      }
    />
  )
}

function ColorName({ color }: { color: TypeColor }) {
  return (
    <span className="flex items-center gap-2">
      <span aria-hidden className={cn("size-3 rounded-full", TYPE_COLOR_BAR[color])} />
      {TYPE_COLOR_LABEL[color]}
    </span>
  )
}

/** The days to change at once (Travel features 9, part 120): the ones it runs on at this time, and no others. */
function DaysRow({ card, picked, onPicked }: { card: RepeatCard; picked: readonly number[]; onPicked: (days: number[]) => void }) {
  const dayLabel = useDayLabel()
  const { page, repeats, readOnly } = useTrip()
  const { trip } = page
  const actions = useRepeatActions()
  const { slot } = card.run!
  const days = runsOf(repeats, card.repeat).flatMap(({ run }) => (run?.slot === slot ? run : []))
  const ticked = days.filter((run) => picked.includes(run.day))
  const idBase = React.useId()
  return (
    <PickRow
      look="property"
      icon={<CalendarCheckIcon />}
      label="Days"
      disabled={readOnly}
      empty={!ticked.length}
      value={ticked.length ? dayNumbers(ticked.map((run) => run.day)) : "None ticked"}
    >
      <ScrollArea viewportClassName="max-h-64">
        <ul className="grid gap-1" aria-label="Days to change">
          {days.map((run) => (
            <li key={run.day} className="flex min-h-8 items-center gap-2">
              <Checkbox
                id={`${idBase}-${run.day}`}
                checked={picked.includes(run.day)}
                onCheckedChange={(on) => onPicked(on === true ? [...picked, run.day] : picked.filter((day) => day !== run.day))}
              />
              <Label htmlFor={`${idBase}-${run.day}`} className="min-w-0 flex-1 font-normal">
                <span className="truncate">{dayLabel(run.day, trip.startDate, todaysDay(trip))}</span>
                {run.startTime ? <span className="ml-auto text-xs text-muted-foreground tabular-nums">{formatTime(run.startTime)}</span> : null}
              </Label>
            </li>
          ))}
        </ul>
      </ScrollArea>
      {ticked.length ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="justify-self-start"
          disabled={actions.busy}
          onClick={() => void actions.setDays(card.repeat.id, ticked, { skip: "hand" })}
        >
          <CalendarOffIcon className="size-4" />
          {ticked.length === 1 ? "Skip this day" : "Skip these days"}
        </Button>
      ) : null}
    </PickRow>
  )
}

/** "Only in Toronto" (Travel features 9, part 130), from the places the trip's days are spent in. */
function OnlyInRow({ repeat, disabled, onSave }: { repeat: Repeat; disabled: boolean; onSave: (patch: RepeatPatch) => Promise<unknown> }) {
  const { page } = useTrip()
  const { onlyCity } = repeat
  const cities = citiesOf(page.trip.days, page.activities)
  // A trip all in one place has nothing to choose between.
  if (cities.length < 2 && !onlyCity) return null
  const keyOf = ({ lat, lng }: { lat: number; lng: number }) => `${lat} ${lng}`
  const own = onlyCity && keyOf(onlyCity)
  const options = [
    { value: ANYWHERE, label: "Anywhere" },
    ...cities.map(({ city, days }) => ({
      value: keyOf(city),
      label: (
        <span className="grid">
          {city.name}
          <span className="text-xs text-muted-foreground">{dayNumbers(days)}</span>
        </span>
      ),
    })),
    // The places changed since it was picked.
    ...(onlyCity && !cities.some(({ city }) => keyOf(city) === own) ? [{ value: own!, label: onlyCity.name }] : []),
  ]
  return (
    <PickMenuRow
      look="property"
      icon={<MapPinCheckIcon />}
      label="Only in"
      disabled={disabled}
      empty={!onlyCity}
      value={onlyCity?.name ?? "Anywhere"}
      selected={own ?? ANYWHERE}
      options={options}
      onPick={(value) => void onSave({ onlyCity: cities.find(({ city }) => keyOf(city) === value)?.city ?? null })}
    />
  )
}

/** The days it leaves out by itself (Travel features 9, parts 16 to 18 and 131). All but rain are on at first (Tyler, 27 Dec 2026). */
function SkipsRow({ repeat, disabled, onSave }: { repeat: Repeat; disabled: boolean; onSave: (patch: RepeatPatch) => Promise<unknown> }) {
  const { page } = useTrip()
  const dated = page.trip.startDate !== null
  const skips = [
    { key: "skipHolidays" as const, label: "Public holidays", word: "holidays", listed: dated },
    { key: "skipFlights" as const, label: "Flight days", word: "flights", listed: true },
    { key: "skipClosed" as const, label: "Days its place is closed", word: "closed days", listed: dated && repeat.openingHours !== null },
    { key: "skipRain" as const, label: `Days with ${REPEAT_RAIN_FROM}% rain or more`, word: "rainy days", listed: dated },
  ].filter((each) => each.listed)
  const on = skips.filter((each) => repeat[each.key]).map((each) => each.word)
  const words = on.join(", ")
  return (
    <PickRow
      look="property"
      icon={<CalendarOffIcon />}
      label="Skips"
      disabled={disabled}
      empty={!on.length}
      value={on.length ? words.charAt(0).toUpperCase() + words.slice(1) : "Nothing"}
    >
      {skips.map(({ key, label }) => (
        <SwitchLine key={key} label={label} checked={repeat[key]} onSave={(checked) => onSave({ [key]: checked })} />
      ))}
    </PickRow>
  )
}
