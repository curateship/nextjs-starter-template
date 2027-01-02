import * as React from "react"
import { Link } from "@tanstack/react-router"
import {
  BanknoteIcon,
  BookmarkCheckIcon,
  BookmarkPlusIcon,
  BookOpenIcon,
  CalendarDaysIcon,
  CalendarHeartIcon,
  ChevronDownIcon,
  ClockIcon,
  CloudIcon,
  FlagIcon,
  GlobeIcon,
  HistoryIcon,
  ImageIcon,
  MapPinIcon,
  PhoneIcon,
  StarIcon,
  SunMediumIcon,
} from "lucide-react"

import { PropertyButton, PropertyFact, PropertyLong, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { ActivityPhotosRow, useShownPhotos } from "@/components/travel/activity-photos-row"
import { ActivityPlaceFields, ActivityPlaceReading, hasPlaceToRead } from "@/components/travel/activity-place-fields"
import { ActivityRatingFields, canRate } from "@/components/travel/activity-rating-fields"
import { useBoardActions } from "@/components/travel/board-actions"
import { LengthField } from "@/components/travel/length-field"
import { OneLine } from "@/components/travel/one-line"
import { NightsField } from "@/components/travel/place-choices"
import { shortAddress } from "@/components/travel/place-details"
import { LinkField, PhoneField } from "@/components/travel/place-link-fields"
import { BoxLine, ChoiceLine, DayLine, DoneLine, generalTab, TickLine, TypeLine, useContactTab, Value, VALUE_LINK } from "@/components/travel/record-lines"
import { SavingInput } from "@/components/travel/saving-fields"
import { RatingValue } from "@/components/travel/stars"
import { StartTimeField } from "@/components/travel/start-time-field"
import { TodayChip } from "@/components/shared/today-chip"
import { typeOf, useTrip } from "@/components/travel/trip-context"
import { useDayLabel } from "@/components/travel/use-day-label"
import { useDayPlan } from "@/components/travel/use-day-plan"
import { useSaveActivity, type ActivityPatch } from "@/components/travel/use-save-activity"
import { useShorterPanel } from "@/components/travel/use-shorter-panel"
import { useShownValue } from "@/components/travel/use-shown-value"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import type { Activity } from "@/lib/api/travel/trips"
import { beenHereText } from "@/lib/travel/been-here"
import { endsLine, formatMinutes, formatTime } from "@/lib/travel/board"
import { todaysDay } from "@/lib/travel/dates"
import { TRAVEL_ERRORS } from "@/lib/travel/errors"
import { hotelsByNight, nightsWords } from "@/lib/travel/hotel-nights"
import { phoneLink } from "@/lib/travel/phone-link"
import { cardRainLine } from "@/lib/travel/rainy-day"
import { isRepeatCard, type DrawnCard } from "@/lib/travel/repeat-cards"
import { DAY_PART_LABEL, DAY_PARTS, formatMoney, parseMoney, type DayPart } from "@/lib/travel/rules"
import { weatherRow } from "@/lib/travel/weather"
import { WEATHER_ICON } from "@/lib/travel/weather-icons"
import { showErrorToast } from "@/lib/toast/error-toast"

const NO_PART = "any"

/**
 * The open activity's Details, with Contact as a tab of it, one line for each detail
 * (task "Misc 3": "revamp ui"; the shared cards since Travel trips 4, part 6).
 * Status is first and the photos are last. A line with choices drops them in
 * one click; a typed value opens a small box. Every field saves itself. With
 * no signal the lines show but nothing opens, except Address, which then only
 * reads (Travel polish 8, part 11).
 */
export function ActivityDetails({ activity, done, onDone }: { activity: Activity; done: boolean; onDone: () => void }) {
  const { page, typesById, readOnly } = useTrip()
  const { trip } = page
  const actions = useBoardActions()
  const [save] = useSaveActivity(activity.id)
  const mustDo = useShownValue(activity.mustDo, (next) => save({ mustDo: next }))
  const type = typeOf(activity, typesById)
  const rows = useShorterPanel(activity, type, canRate(activity, trip))
  const contact = useContactTab(useContactLines(activity, { place: rows.place, closed: readOnly }))
  const time = activity.startTime ? formatTime(activity.startTime) : null
  const length = activity.durationMinutes === null ? null : formatMinutes(activity.durationMinutes)
  const nights = activity.nights ? nightsWords(activity.nights) : null
  const timeMain = time ?? length ?? nights

  return (
    <RecordDetails
      storageId="travel-activity-details"
      tabs={[
        generalTab(
        <PropertyRows>
          <DoneLine done={done} readOnly={readOnly} onPress={onDone} />
          <BeenHereLine activityId={activity.id} />
          <TypeLine type={type} types={page.types} readOnly={readOnly} onPick={(typeId) => void save({ typeId })} />
          {/* More Travel features part 4: AI plans around it, Filter can show only these, and it warns when left in
              Ideas. The flag, as on the card, so it isn't read as a rating. */}
          {rows.mustDo ? (
            <TickLine
              id={`activity-${activity.id}-must-do`}
              icon={<FlagIcon />}
              label="Must do"
              checked={mustDo.value}
              readOnly={readOnly}
              onChange={mustDo.set}
            />
          ) : null}
          <DayLine
            icon={<CalendarDaysIcon />}
            label="Day"
            readOnly={readOnly}
            value={activity.day === null ? "Ideas" : <DayValue day={activity.day} />}
            day={activity.day}
            onPick={(day) => void actions.moveTo(activity, day)}
          />
          <BoxLine
            icon={<ClockIcon />}
            label="Time"
            readOnly={readOnly}
            empty={!timeMain}
            value={timeMain ? <Value main={timeMain} more={[time ? length : null, time || length ? nights : null]} /> : "None"}
          >
            <TimeFields activity={activity} save={save} />
            {type?.builtin === "hotel" || activity.nights ? <ActivityNights activity={activity} save={save} /> : null}
          </BoxLine>
          {activity.day !== null && !activity.startTime ? (
            // A rough time for a card with no start time; the day sorts by it (Travel features part 2).
            <ChoiceLine
              icon={<SunMediumIcon />}
              label="Part of day"
              readOnly={readOnly}
              empty={!activity.dayPart}
              value={activity.dayPart ? DAY_PART_LABEL[activity.dayPart] : "Any time"}
              selected={activity.dayPart ?? NO_PART}
              options={[{ value: NO_PART, label: "Any time" }, ...DAY_PARTS.map((part) => ({ value: part as string, label: DAY_PART_LABEL[part] }))]}
              onPick={(value) => void save({ dayPart: value === NO_PART ? null : (value as DayPart) })}
            />
          ) : null}
          <DayFacts activity={activity} />
          {contact.inGeneral}
          {rows.place && activity.place ? <InPlacesLine activity={activity} /> : null}
          <BoxLine
            icon={<BanknoteIcon />}
            label="Cost"
            readOnly={readOnly}
            empty={activity.costCents === null}
            value={activity.costCents === null ? "None" : formatMoney(activity.costCents, trip.currency)}
          >
            <CostField activity={activity} />
          </BoxLine>
          {rows.rating ? <RatingLine activity={activity} readOnly={readOnly} /> : null}
          {rows.showMore ? <ShowMore onClick={rows.showMore} /> : null}
          <PhotosLine activity={activity} />
        </PropertyRows>
        ),
        contact.tab,
      ]}
    />
  )
}

/** The Day line's words. Today has the green chip in place of its date, as on the Board, so it fits on one line. */
export function DayValue({ day }: { day: number }) {
  const dayLabel = useDayLabel()
  const { page } = useTrip()
  if (day !== todaysDay(page.trip)) return <OneLine>{dayLabel(day, page.trip.startDate)}</OneLine>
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

/**
 * "Kyoto, March 2026, you gave it 2 of 5" (Travel features 3, part 10), when
 * this activity's place was done on another trip. The trip's name opens that
 * visit.
 */
function BeenHereLine({ activityId }: { activityId: string }) {
  const { page } = useTrip()
  const visit = page.beenHere.find((each) => each.activityId === activityId)
  if (!visit) return null
  const rest = beenHereText(visit).slice(`Been here: ${visit.tripName}`.length)
  return (
    <PropertyFact
      icon={<HistoryIcon />}
      label="Been here before"
      value={
        <OneLine>
          <Link to="/trips/$tripId" params={{ tripId: visit.tripId }} search={{ open: visit.visitId }} className={VALUE_LINK}>
            {visit.tripName}
          </Link>
          {rest}
        </OneLine>
      }
    />
  )
}

/** The day's weather and holiday live here, not on the day's heading (Tyler, 4 Nov 2026). */
export function DayFacts({ activity }: { activity: DrawnCard }) {
  const { weather } = useTrip()
  if (activity.day === null) return null
  const outlook = weatherRow(weather, activity.day)
  const rainAtHour = cardRainLine(activity, weather.forecast)
  const holiday = weather.holidays.find((item) => item.day === activity.day)
  const WeatherIcon = outlook?.kind ? WEATHER_ICON[outlook.kind] : CloudIcon
  return (
    <>
      {outlook ? (
        // The forecast, or what the day is usually like, then the rain at the card's hour outdoors.
        <PropertyFact
          icon={<WeatherIcon />}
          label="Weather"
          value={<Value main={<span className="tabular-nums">{outlook.main}</span>} more={[outlook.more, rainAtHour]} />}
        />
      ) : null}
      {holiday ? <PropertyFact icon={<CalendarHeartIcon />} label="Holiday" value={holiday.name} /> : null}
    </>
  )
}

/**
 * Whether the place is in Places too: "Saved", or a click that saves it there
 * (Travel features 11, part 29). An activity that is only a name is no place,
 * so it has no such line.
 */
function InPlacesLine({ activity }: { activity: Activity }) {
  const { page, readOnly } = useTrip()
  const actions = useBoardActions()
  if (page.savedIds.includes(activity.id)) return <PropertyFact icon={<BookmarkCheckIcon />} label="In Places" value="Saved" />
  if (readOnly) return null
  return (
    <PropertyButton
      icon={<BookmarkPlusIcon />}
      label="In Places"
      value={<span className="truncate underline decoration-muted-foreground/40 underline-offset-4">Save to Places</span>}
      busy={actions.busy}
      onClick={() => (actions.busy ? undefined : void actions.savePlaces([activity.id]))}
    />
  )
}

/** Shown while it has something, and until the panel is drawn again once it was emptied, so it never goes from under the cursor. */
function useStays(value: string | null) {
  const [had] = React.useState(value !== null)
  return had || value !== null
}

/**
 * Where an activity or a repeat is and how to reach it: its address, whose box
 * has all the rest, then its website, menu and phone when it has them (Travel
 * trips 4, part 18). `closed` keeps what is saved to read, and nothing to change.
 */
export function useContactLines(activity: DrawnCard, { place: shown, closed }: { place: boolean; closed: boolean }) {
  const [save] = useSaveActivity(activity.id)
  const { place, website, menuUrl, phone } = activity
  const stays = { website: useStays(website), menu: useStays(menuUrl), phone: useStays(phone) }
  if (!shown) return []
  const idBase = `line-${activity.id}`
  const address = place?.address || place?.name
  const link = (href: string, words: string) => (
    <a href={href} target={href.startsWith("tel:") ? undefined : "_blank"} rel="noreferrer" className={VALUE_LINK}>
      {words}
    </a>
  )
  const web = (key: "website" | "menu", icon: React.ReactNode, label: string, url: string | null, onSave: (next: string | null) => Promise<boolean>) =>
    closed ? (
      url ? <PropertyFact key={key} icon={icon} label={label} value={link(url, shortAddress(url))} /> : null
    ) : stays[key] ? (
      <BoxLine key={key} icon={icon} label={label} field={key === "menu" ? "menuUrl" : "website"} empty={!url} value={url ? shortAddress(url) : "None"}>
        <LinkField id={`${idBase}-${key}`} label={label} labelHidden value={url} onSave={onSave} />
      </BoxLine>
    ) : null
  return [
    <BoxLine
      key="address"
      icon={<MapPinIcon />}
      label="Address"
      field="place"
      empty={!address}
      value={address || "None"}
      // With nothing more saved there is nothing to open only to read.
      readOnly={closed && !hasPlaceToRead(activity)}
    >
      <PlaceBox activity={activity} closed={closed} />
    </BoxLine>,
    web("website", <GlobeIcon />, "Website", website, (next) => save({ website: next })),
    web("menu", <BookOpenIcon />, "Menu", menuUrl, (next) => save({ menuUrl: next })),
    closed ? (
      phone ? <PropertyFact key="phone" icon={<PhoneIcon />} label="Phone" value={link(phoneLink(phone), phone)} /> : null
    ) : stays.phone ? (
      <BoxLine key="phone" icon={<PhoneIcon />} label="Phone" field="phone" empty={!phone} value={phone ?? "None"}>
        <PhoneField id={`${idBase}-phone`} labelHidden value={phone} onSave={(next) => save({ phone: next })} />
      </BoxLine>
    ) : null,
  ]
}

/** Address's box: the fields, or only what is saved when it was opened with no signal. A signal lost while typing keeps the fields. */
function PlaceBox({ activity, closed }: { activity: DrawnCard; closed: boolean }) {
  const [reading] = React.useState(closed)
  return reading ? <ActivityPlaceReading activity={activity} /> : <ActivityPlaceFields activity={activity} />
}

export function RatingLine({ activity, readOnly }: { activity: DrawnCard; readOnly: boolean }) {
  return (
    <BoxLine icon={<StarIcon />} label="Rating" readOnly={readOnly} value={<RatingValue rating={activity.rating} />}>
      <ActivityRatingFields activity={activity} />
    </BoxLine>
  )
}

/** The photos, last in Details. With no signal and no photo there is nothing to show. */
export function PhotosLine({ activity }: { activity: DrawnCard }) {
  const { readOnly } = useTrip()
  const photos = useShownPhotos(activity)
  if (!photos.length && readOnly) return null
  return (
    <PropertyLong icon={<ImageIcon />} label="Photos" stacked>
      <ActivityPhotosRow activity={activity} />
    </PropertyLong>
  )
}

/** Nights, for a stay (task part 9), under its time. From the nights left on the trip, as adding a hotel offers them. */
function ActivityNights({ activity, save }: { activity: Activity; save: (patch: ActivityPatch) => Promise<boolean> }) {
  const { page, typesById } = useTrip()
  const nights = useShownValue(activity.nights, (next) => save({ nights: next }))
  const hotels = React.useMemo(
    () => hotelsByNight(page.trip.days, page.activities.filter((each) => each.id !== activity.id), typesById),
    [activity.id, page.activities, page.trip.days, typesById]
  )
  return (
    <NightsField
      id={`activity-${activity.id}-nights`}
      days={page.trip.days}
      day={activity.day ?? 1}
      value={nights.value}
      // In Ideas it is on no night yet.
      hotels={activity.day === null ? [] : hotels}
      onChange={nights.set}
      onNone={() => nights.set(null)}
    />
  )
}

/** The cost in the trip's one currency, which the trip's Money card adds up. */
export function CostField({ activity, labelled = false }: { activity: DrawnCard; /** In a table, where no row says Cost. */ labelled?: boolean }) {
  const { page } = useTrip()
  const currency = page.trip.currency
  const [save] = useSaveActivity(activity.id)
  const id = `activity-${activity.id}-cost`
  return (
    <div className="grid gap-2">
      {/* The row already says Cost (Tyler, 4 Nov 2026: "Remove all these duplicate labels"). */}
      <Label htmlFor={id} className={labelled ? undefined : "sr-only"}>
        Cost ({currency})
      </Label>
      <SavingInput
        id={id}
        inputMode="decimal"
        value={activity.costCents === null ? "" : formatMoney(activity.costCents, currency)}
        placeholder={formatMoney(0, currency)}
        putBack
        onSave={(next) => {
          if (!next.trim()) return save({ costCents: null })
          const cents = parseMoney(next)
          if (cents === null) {
            showErrorToast(TRAVEL_ERRORS.costNotNumber)
            return Promise.resolve(false)
          }
          return save({ costCents: cents })
        }}
      />
    </div>
  )
}

/**
 * Holds what a field shows until its save is read back, and sends each value
 * once: picking a time and then leaving its box is one save, not two. A refused
 * save goes back to what is saved, and is sent again the next time it is asked for.
 */
function useSentOnce<T>(saved: T, send: (next: T) => Promise<boolean>) {
  const [shown, setShown] = React.useState(saved)
  const [seen, setSeen] = React.useState(saved)
  if (saved !== seen) {
    setSeen(saved)
    setShown(saved)
  }
  const sent = React.useRef(saved)
  React.useEffect(() => {
    sent.current = saved
  }, [saved])
  return {
    shown,
    show: setShown,
    commit: async (next: T) => {
      if (next === sent.current) return
      sent.current = next
      if (await send(next)) return
      sent.current = saved
      setShown(saved)
    },
  }
}

/** Start time and length (task part 4), as New activity has them. */
export function TimeFields({ activity, save }: { activity: DrawnCard; save: (patch: ActivityPatch) => Promise<boolean> }) {
  const idBase = `activity-${activity.id}`
  const plan = useDayPlan()
  const time = useSentOnce(activity.startTime, (startTime) => save({ startTime }))
  const length = useSentOnce(activity.durationMinutes, (durationMinutes) => save({ durationMinutes }))
  const ends = endsLine(activity.startTime, activity.durationMinutes)
  return (
    <>
      <StartTimeField
        id={`${idBase}-time`}
        value={time.shown ?? ""}
        times={plan.times(activity.day, isRepeatCard(activity) ? activity.repeat.seriesId : activity.id)}
        hours={plan.hoursOn(activity.day ?? 1)}
        onChange={(next) => time.show(next || null)}
        onCommit={(next) => void time.commit(next || null)}
      />
      <div className="grid gap-2">
        <LengthField
          id={`${idBase}-length`}
          value={length.shown}
          onChange={(minutes) => length.show(minutes)}
          onCommit={(minutes) => void length.commit(minutes)}
        />
        {/* From the saved time and length, so it changes as each saves (Travel polish 6, part 26). */}
        {ends ? <p className="text-xs text-muted-foreground">{ends}</p> : null}
      </div>
    </>
  )
}
