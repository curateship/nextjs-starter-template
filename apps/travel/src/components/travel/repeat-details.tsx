import * as React from "react"
import {
  BanknoteIcon,
  CalendarCheckIcon,
  CalendarDaysIcon,
  CalendarOffIcon,
  CalendarRangeIcon,
  ClockIcon,
  GaugeIcon,
  LayersIcon,
  MapPinCheckIcon,
  PaletteIcon,
  PowerIcon,
  RepeatIcon,
  SmartphoneIcon,
  Undo2Icon,
} from "lucide-react"

import { PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { CostField, DayFacts, DayValue, PhotosLine, RatingLine, ShowMore, TimeFields, useContactLines } from "@/components/travel/activity-details"
import { TickRow } from "@/components/travel/place-choices"
import { BoxLine, ChoiceLine, DoneLine, generalTab, TickLine, TypeLine, useContactTab, Value } from "@/components/travel/record-lines"
import { useRepeatActions } from "@/components/travel/repeat-actions"
import { RepeatFields, type RepeatDays } from "@/components/travel/repeat-fields"
import { onlyTimes, SCOPE_LABEL, type Scope } from "@/components/travel/repeat-saving"
import { RepeatTimes, timesLine } from "@/components/travel/repeat-times"
import { typeOf, useTrip } from "@/components/travel/trip-context"
import { useDayLabel } from "@/components/travel/use-day-label"
import { useCardSaving, useSaveActivity } from "@/components/travel/use-save-activity"
import { useShorterPanel } from "@/components/travel/use-shorter-panel"
import { useShownValue } from "@/components/travel/use-shown-value"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { TYPE_COLORS, TYPE_COLOR_BAR, TYPE_COLOR_LABEL, readTypeColor, type TypeColor } from "@/lib/travel/activity-types"
import { formatMinutes, formatTime } from "@/lib/travel/board"
import { dayHasPassed, todaysDay } from "@/lib/travel/dates"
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

/**
 * An open repeat's Details, with Contact as a tab of it (Travel features 9, parts 11 to 33
 * and 108 to 132). Changes for is first, since it decides which days every other
 * line changes. `picked` are the days ticked under Pick days.
 */
export function RepeatDetails({
  card,
  done,
  onDone,
  scope,
  onScope,
  picked,
  onPicked,
}: {
  card: RepeatCard
  done: boolean
  onDone: () => void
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
  const contact = useContactTab(useContactLines(card, { place: rows.place, closed: locked }))
  const off = offSince(repeat.offDays)
  const idBase = `repeat-${repeat.id}`
  return (
    <RecordDetails
      storageId="travel-activity-details"
      tabs={[
        generalTab(
        <PropertyRows>
          {run ? (
            <ChoiceLine
              icon={<CalendarRangeIcon />}
              label="Changes for"
              tip="Only the time, the length, the notes and the ticks can differ on one day. The rest is the same every day."
              readOnly={readOnly}
              value={SCOPE_LABEL[scope]}
              selected={scope}
              options={(["every", "day", "from", "days"] as const).map((value) => ({ value: value as string, label: SCOPE_LABEL[value] }))}
              onPick={(value) => {
                onScope(value as Scope)
                if (value === "days") onPicked([run.day])
              }}
            />
          ) : null}
          {scope === "days" && run ? <DaysLine card={card} picked={picked} onPicked={onPicked} /> : null}
          {run ? <DoneLine done={done} readOnly={readOnly} onPress={onDone} /> : null}
          {/* The type as it is everywhere, whatever colour this repeat was given. */}
          <TypeLine
            type={repeat.typeId ? typesById.get(repeat.typeId) : null}
            types={page.types}
            readOnly={locked}
            onPick={(typeId) => void save({ typeId })}
          />
          {run ? <PropertyFact icon={<CalendarDaysIcon />} label="Day" value={<DayValue day={run.day} />} /> : null}
          <BoxLine
            icon={<RepeatIcon />}
            label="Repeat"
            readOnly={locked}
            value={<Value main={kindWords(repeat.rule)} more={[stretchWords(repeat.rule)]} />}
          >
            <RepeatFields
              id={idBase}
              value={repeat.rule}
              trip={trip}
              startDay={run?.day ?? 1}
              fits={new Set(runs.map((each) => each.day)).size}
              onChange={(next) => (next ? void patch({ rule: changedDays(repeat.rule, next) }) : undefined)}
            />
          </BoxLine>
          <BoxLine
            icon={<ClockIcon />}
            label="Time"
            readOnly={readOnly}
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
          </BoxLine>
          {/* By this day's own time, whichever days the lines above change. */}
          <DayFacts activity={card} />
          {contact.inGeneral}
          <OnlyInLine repeat={repeat} readOnly={locked} onSave={patch} />
          <BoxLine
            icon={<BanknoteIcon />}
            label="Cost"
            readOnly={locked}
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
              <Label htmlFor={`${idBase}-cost-once`}>Counted</Label>
              <Select value={repeat.costOnce ? "once" : "every"} onValueChange={(next) => void patch({ costOnce: next === "once" })}>
                <SelectTrigger id={`${idBase}-cost-once`} className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="every">Every day</SelectItem>
                  <SelectItem value="once">Once</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </BoxLine>
          {rows.rating ? <RatingLine activity={card} readOnly={locked} /> : null}
          <ChoiceLine
            icon={<PaletteIcon />}
            label="Colour"
            readOnly={locked}
            empty={repeat.color === null}
            value={repeat.color === null ? "Same as its type" : <ColorName color={readTypeColor(repeat.color)} />}
            selected={repeat.color ?? TYPES_COLOR}
            options={[{ value: TYPES_COLOR, label: "Same as its type" }, ...TYPE_COLORS.map((color) => ({ value: color as string, label: <ColorName color={color} /> }))]}
            onPick={(color) => void patch({ color: color === TYPES_COLOR ? null : (color as TypeColor) })}
          />
          {/* Days put there one by one are never skipped. */}
          {repeat.rule.kind === "weekly" || repeat.rule.kind === "days" ? null : <SkipsLine repeat={repeat} readOnly={locked} onSave={patch} />}
          <SavedTick
            id={`${idBase}-bar`}
            icon={<GaugeIcon />}
            label="Count in the day's bar"
            checked={repeat.inBar}
            readOnly={locked}
            onSave={(inBar) => patch({ inBar })}
          />
          <SavedTick
            id={`${idBase}-over`}
            icon={<LayersIcon />}
            label="Can be booked over"
            checked={repeat.bookOver}
            readOnly={locked}
            onSave={(bookOver) => patch({ bookOver })}
          />
          {trip.startDate ? (
            <SavedTick
              id={`${idBase}-phone-calendar`}
              icon={<SmartphoneIcon />}
              label="Phone calendar"
              checked={repeat.onPhone}
              readOnly={locked}
              onSave={(onPhone) => patch({ onPhone })}
            />
          ) : null}
          <SavedTick
            id={`${idBase}-on`}
            icon={<PowerIcon />}
            label="Switched on"
            more={off === null ? null : `Off since Day ${off}`}
            checked={off === null}
            readOnly={readOnly}
            onSave={(on) => actions.switchOn(repeat.id, on)}
          />
          {rows.showMore ? <ShowMore onClick={rows.showMore} /> : null}
          <PhotosLine activity={card} />
        </PropertyRows>
        ),
        contact.tab,
      ]}
    />
  )
}

/** A line with a tick that changes on the click, and goes back if the save is refused. */
function SavedTick({ checked, onSave, ...line }: Omit<React.ComponentProps<typeof TickLine>, "onChange"> & { onSave: (checked: boolean) => Promise<unknown> }) {
  const shown = useShownValue(checked, onSave)
  return <TickLine {...line} checked={shown.value} onChange={shown.set} />
}

function ColorName({ color }: { color: TypeColor }) {
  return (
    <span className="flex items-center gap-2">
      <span aria-hidden className={cn("size-3 rounded-full", TYPE_COLOR_BAR[color])} />
      {TYPE_COLOR_LABEL[color]}
    </span>
  )
}

/** The days a repeat runs at one of its times. */
const useRunDays = (card: RepeatCard) => {
  const { repeats } = useTrip()
  return runsOf(repeats, card.repeat).flatMap(({ run }) => (run?.slot === card.run!.slot ? run : []))
}

/** Those days to tick, for a change to some of them. */
export function RunTicks({ card, picked, onPicked }: { card: RepeatCard; picked: readonly number[]; onPicked: (days: number[]) => void }) {
  const dayLabel = useDayLabel()
  const { trip } = useTrip().page
  const days = useRunDays(card)
  const idBase = React.useId()
  return (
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
  )
}

/** The days to change at once (Travel features 9, part 120): the ones it runs on at this time, and no others. */
function DaysLine({ card, picked, onPicked }: { card: RepeatCard; picked: readonly number[]; onPicked: (days: number[]) => void }) {
  const { readOnly } = useTrip()
  const actions = useRepeatActions()
  const ticked = useRunDays(card).filter((run) => picked.includes(run.day))
  return (
    <BoxLine
      icon={<CalendarCheckIcon />}
      label="Days"
      readOnly={readOnly}
      empty={!ticked.length}
      value={ticked.length ? dayNumbers(ticked.map((run) => run.day)) : "None"}
    >
      <RunTicks card={card} picked={picked} onPicked={onPicked} />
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
    </BoxLine>
  )
}

/** "Only in Toronto" (Travel features 9, part 130), from the places the trip's days are spent in. */
function OnlyInLine({ repeat, readOnly, onSave }: { repeat: Repeat; readOnly: boolean; onSave: (patch: RepeatPatch) => Promise<unknown> }) {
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
    <ChoiceLine
      icon={<MapPinCheckIcon />}
      label="Only in"
      readOnly={readOnly}
      empty={!onlyCity}
      value={onlyCity?.name ?? "Anywhere"}
      selected={own ?? ANYWHERE}
      options={options}
      onPick={(value) => void onSave({ onlyCity: cities.find(({ city }) => keyOf(city) === value)?.city ?? null })}
    />
  )
}

/** The days it leaves out by itself (Travel features 9, parts 16 to 18 and 131). All but rain are on at first (Tyler, 27 Dec 2026). */
function SkipsLine({ repeat, readOnly, onSave }: { repeat: Repeat; readOnly: boolean; onSave: (patch: RepeatPatch) => Promise<unknown> }) {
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
    <BoxLine
      icon={<CalendarOffIcon />}
      label="Skips"
      readOnly={readOnly}
      empty={!on.length}
      value={on.length ? words.charAt(0).toUpperCase() + words.slice(1) : "None"}
    >
      {skips.map(({ key, label }) => (
        <SkipTick key={key} label={label} checked={repeat[key]} onSave={(checked) => onSave({ [key]: checked })} />
      ))}
    </BoxLine>
  )
}

function SkipTick({ label, checked, onSave }: { label: string; checked: boolean; onSave: (checked: boolean) => Promise<unknown> }) {
  const shown = useShownValue(checked, onSave)
  return <TickRow label={label} checked={shown.value} onChange={shown.set} />
}
