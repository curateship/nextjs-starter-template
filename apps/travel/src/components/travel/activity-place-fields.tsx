import * as React from "react"
import { ClockIcon, MapIcon, Trash2Icon, TriangleAlertIcon } from "lucide-react"

import { useBoardActions } from "@/components/travel/board-actions"
import { useAskToCopy } from "@/components/travel/copy-question"
import { HoursList, PlaceLines } from "@/components/travel/place-lines"
import { LinkField, MapsLinkField, PhoneField } from "@/components/travel/place-link-fields"
import { PlaceSearchField } from "@/components/travel/place-search-field"
import { StartTimeField } from "@/components/travel/start-time-field"
import { useTrip } from "@/components/travel/trip-context"
import { useDayLabel } from "@/components/travel/use-day-label"
import { useDayPlan } from "@/components/travel/use-day-plan"
import { useCardSaving, useSaveActivity } from "@/components/travel/use-save-activity"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { InfoTip } from "@/components/ui/field-label"
import { Label } from "@/components/ui/label"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import type { Activity } from "@/lib/api/travel/trips"
import { dateOfDay, weekday } from "@/lib/travel/dates"
import { alreadyOnTripMessage } from "@/lib/travel/errors"
import { googleRatingLine } from "@/lib/travel/google-rating"
import type { DrawnCard } from "@/lib/travel/repeat-cards"
import { formatTime } from "@/lib/travel/board"
import { hoursWarning, nearestOpenDay, nextOpening } from "@/lib/travel/hours"
import type { ListedTime } from "@/lib/travel/day-plan"
import type { Span as DayStretch } from "@/lib/travel/day-times"
import { WEEK } from "@/lib/travel/repeat-words"
import { findSamePlace } from "@/lib/travel/same-place"
import { MAX_DAY_OPENINGS, type OpeningHours } from "@/lib/travel/rules"
import { showErrorToast } from "@/lib/toast/error-toast"

/** A Google Maps search for a place: its own page when Google named it, otherwise its name and address. */
export function mapsLink(place: NonNullable<Activity["place"]>) {
  const query = encodeURIComponent([place.name, place.address].filter(Boolean).join(", "))
  return place.placeId
    ? `https://www.google.com/maps/search/?api=1&query=${query}&query_place_id=${encodeURIComponent(place.placeId)}`
    : `https://www.google.com/maps/search/?api=1&query=${query}`
}

/** Whether Place holds anything its own line doesn't show, so it opens with no signal (Travel polish 8, part 11). */
export function hasPlaceToRead({ place, openingHours, phone, website, menuUrl }: DrawnCard) {
  return Boolean(place?.address || openingHours || phone || website || menuUrl)
}

function OpenInGoogleMaps({ place }: { place: NonNullable<Activity["place"]> }) {
  return (
    <div>
      <Button asChild type="button" variant="outline" size="sm">
        <a href={mapsLink(place)} target="_blank" rel="noopener noreferrer">
          <MapIcon className="size-4" />
          Google Maps
        </a>
      </Button>
    </div>
  )
}

/** Where the activity is with no signal: everything saved about the place, and nothing that changes it. */
export function ActivityPlaceReading({ activity }: { activity: DrawnCard }) {
  const { page } = useTrip()
  const date = activity.day === null ? null : dateOfDay(page.trip.startDate, activity.day)
  const onWeekday = date ? weekday(date) : null
  const warning = hoursWarning(activity.openingHours, onWeekday, activity.startTime)
  return (
    <div className="grid gap-3">
      <PlaceLines place={activity.place} website={activity.website} menuUrl={activity.menuUrl} phone={activity.phone} />
      {activity.place ? <OpenInGoogleMaps place={activity.place} /> : null}
      {warning ? <p className="text-xs text-destructive">{warning}</p> : null}
      {activity.openingHours ? <HoursList hours={activity.openingHours} onWeekday={onWeekday} /> : null}
    </div>
  )
}

/**
 * Where the activity is (task parts 20, 21 and 22). Typing shows Google's
 * places; picking one saves its name, address and position, and fills its
 * opening hours, website and phone when Google has them. A place typed by
 * hand keeps whatever hours, website and phone were already there. "Google
 * Maps" opens the place in a new tab.
 */
export function ActivityPlaceFields({ activity }: { activity: DrawnCard }) {
  const dayLabel = useDayLabel()
  const { page, refresh } = useTrip()
  const [save] = useSaveActivity(activity.id)
  const { fillFromLink, fillPhoto } = useCardSaving(activity.id)
  const ask = useAskToCopy()
  const [editingHours, setEditingHours] = React.useState(false)
  // What it has is a line of its own in the panel, so the box has the rest. As it opened, so none goes from under the cursor.
  const [missing] = React.useState({ website: !activity.website, menu: !activity.menuUrl, phone: !activity.phone })
  const idBase = `activity-${activity.id}`
  const date = activity.day === null ? null : dateOfDay(page.trip.startDate, activity.day)
  const onWeekday = date ? weekday(date) : null
  const warning = hoursWarning(activity.openingHours, onWeekday, activity.startTime)
  // Shut all day: the nearest day it's open, as on the card (Travel features part 1). A repeat stays on its days.
  const movable = page.activities.find((each) => each.id === activity.id)
  const openDay = movable ? nearestOpenDay(activity.openingHours, page.trip, activity.day, (day) => !plan.isTaken(day, activity)) : null
  const plan = useDayPlan()
  const actions = useBoardActions()
  // A place typed by hand isn't refused the way a Google pick is, so another card at the same place only
  // gets a line under the address (Travel polish part 17). It warns and never blocks.
  const twin = activity.place
    ? findSamePlace(activity, page.activities.filter((other) => other.id !== activity.id))
    : undefined

  return (
      <div className="grid gap-3">
        <MapsLinkField
          id={`${idBase}-maps-link`}
          fill={async (link) => {
            const { missing, inPlaces } = await fillFromLink(link)
            ask(activity.id, inPlaces)
            await refresh()
            return missing
          }}
        />
        <div className="grid gap-2">
          <Label htmlFor={`${idBase}-place`}>Address</Label>
          <PlaceSearchField
            key={activity.id}
            id={`${idBase}-place`}
            defaultValue={activity.place?.name || activity.place?.address || ""}
            placeholder="Search for a place"
            onPick={(details) => {
              if (
                activity.place &&
                details.place.name === activity.place.name &&
                details.place.address === activity.place.address &&
                details.place.placeId === activity.place.placeId
              ) {
                return
              }
              // Only a Google pick brings hours, website and phone; a typed place keeps what was there.
              const fromGoogle = details.place.placeId !== null
              void save({
                place: details.place.name || details.place.address ? details.place : null,
                foundCity: details.city,
                ...(fromGoogle
                  ? {
                      openingHours: details.openingHours,
                      ...(details.website ? { website: details.website } : {}),
                      ...(details.phone ? { phone: details.phone } : {}),
                    }
                  : {}),
              }).then((saved) => {
                // The place's Google photo, only on a card with no picture (More Travel features part 2: "Only fill
                // if empty"). It lands a moment after the place; a photo that won't come leaves the card as it was.
                if (!saved || !details.photoName || activity.photoUrl) return
                void fillPhoto(details.photoName)
                  .then((result) => (result.photo ? refresh() : undefined))
                  .catch(() => undefined)
              })
            }}
          />
          {twin ? (
            <p className="flex min-w-0 items-start gap-1.5 text-xs text-muted-foreground">
              <TriangleAlertIcon className="mt-0.5 size-3 shrink-0" aria-hidden />
              {alreadyOnTripMessage(twin.place?.name || twin.title, twin.day !== null && twin.day <= page.trip.days ? twin.day : null)}
            </p>
          ) : null}
          {activity.place?.address && activity.place.address !== activity.place.name ? (
            <p className="text-xs break-words text-muted-foreground">{activity.place.address}</p>
          ) : null}
          {googleRatingLine(activity.place) ? (
            <p className="text-xs text-muted-foreground tabular-nums">{googleRatingLine(activity.place)}</p>
          ) : null}
          {activity.place ? <OpenInGoogleMaps place={activity.place} /> : null}
        </div>

        <div className="grid gap-2">
          <div className="flex items-center gap-2">
            <ClockIcon className="size-3.5 text-muted-foreground" aria-hidden />
            <span className="text-sm font-medium">Opening hours</span>
            <InfoTip about="Opening hours" tip="With a start date, an activity set outside them shows a warning." />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="ml-auto"
              onClick={() => setEditingHours((was) => !was)}
            >
              {editingHours ? "Done" : activity.openingHours ? "Edit" : "Add"}
            </Button>
          </div>
          {warning ? (
            // The button goes under the warning, since "Move to Day 4 · Fri 22 Jan" is too long to sit beside it.
            <div className="grid justify-items-start gap-1.5">
              <p className="flex min-w-0 items-start gap-1.5 text-xs text-destructive">
                <TriangleAlertIcon className="mt-0.5 size-3 shrink-0" aria-hidden />
                {warning}
              </p>
              {movable && openDay !== null ? (
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  disabled={actions.busy}
                  onClick={() => void actions.moveTo(movable, openDay)}
                >
                  Move to {dayLabel(openDay, page.trip.startDate)}
                  {plan.isTaken(openDay, movable) ? `, ${formatTime(movable.startTime!)} taken` : ""}
                </Button>
              ) : null}
            </div>
          ) : null}
          {editingHours ? (
            <HoursEditor
              idBase={idBase}
              hours={activity.openingHours}
              onSave={(openingHours) => save({ openingHours })}
            />
          ) : activity.openingHours ? (
            <HoursList hours={activity.openingHours} onWeekday={onWeekday} />
          ) : (
            <p className="text-xs text-muted-foreground">None</p>
          )}
        </div>

        {missing.website ? <LinkField id={`${idBase}-website`} label="Website" value={activity.website} onSave={(website) => save({ website })} /> : null}
        {missing.menu ? <LinkField id={`${idBase}-menu`} label="Menu" value={activity.menuUrl} onSave={(menuUrl) => save({ menuUrl })} /> : null}
        {missing.phone ? <PhoneField id={`${idBase}-phone`} value={activity.phone} onSave={(phone) => save({ phone })} /> : null}
      </div>
  )
}

type Span = NonNullable<OpeningHours[number]>[number]

/** What a day starts with when it's ticked open. */
const USUAL_HOURS: Span = { open: "09:00", close: "17:00" }

/** Every half hour of a day, to pick an opening or a closing time from. */
const CLOCK_TIMES: readonly ListedTime[] = Array.from({ length: 48 }, (_, index) => ({ minutes: index * 30, taken: false }))
/** What tells a typed "9" is 9 AM for opening and 9 PM for closing. */
const OPENS: DayStretch = { start: 5 * 60, end: 17 * 60 }
const CLOSES: DayStretch = { start: 12 * 60, end: 24 * 60 }

/** A week nobody has set a day of. */
const UNSET_WEEK: OpeningHours = Array.from({ length: 7 }, () => null)

const sameHours = (a: OpeningHours, b: OpeningHours) =>
  a.every((spans, day) => {
    const other = b[day]
    if (!spans || !other) return spans === other
    return (
      spans.length === other.length &&
      spans.every((span, index) => span.open === other[index].open && span.close === other[index].close)
    )
  })

/**
 * Opening hours typed by hand, for a place Google doesn't have (task part 21):
 * one row per weekday, Monday first, with a line for each time it opens, Closed, or Not set
 * for a day nobody has set. A change saves when its field is left, and a field
 * left as it was saves nothing (Travel polish 3, part 2). A closing time
 * before the opening time runs past midnight. A time left empty goes back to
 * the last one saved and says why (Travel polish 5, part 25), and Copy to every
 * day gives the whole week one day's hours in one save (part 26). Add hours
 * gives a day one more opening, up to four, and its bin takes one away (Travel
 * polish 6, part 14).
 */
function HoursEditor({
  idBase,
  hours,
  onSave,
}: {
  idBase: string
  hours: OpeningHours | null
  onSave: (hours: OpeningHours | null) => Promise<boolean>
}) {
  const [draft, setDraft] = React.useState<OpeningHours>(hours ?? UNSET_WEEK)
  // The hours last sent or read, so a field left as it was saves nothing. Hours that arrive from elsewhere,
  // such as Google's after a Maps link fills the card, take the place of what is drawn.
  const [kept, setKept] = React.useState(draft)
  const [seen, setSeen] = React.useState(hours)
  if (hours !== seen) {
    setSeen(hours)
    const arrived = hours ?? UNSET_WEEK
    if (!sameHours(arrived, kept)) {
      setKept(arrived)
      setDraft(arrived)
    }
  }

  async function commit(next: OpeningHours) {
    setDraft(next)
    if (sameHours(next, kept)) return
    setKept(next)
    if (await onSave(next)) return
    // Refused, it goes back to what is saved, unless something else was changed meanwhile.
    setKept(kept)
    setDraft((now) => (now === next ? kept : now))
  }

  const withDay = (weekdayIndex: number, spans: Span[]) => draft.map((day, index) => (index === weekdayIndex ? spans : day))

  return (
    <div className="grid gap-1.5">
      {WEEK.map(({ value: weekdayIndex, short, long: dayName }) => {
        const spans = draft[weekdayIndex]
        const setDay = (next: Span[]) => void commit(withDay(weekdayIndex, next))
        return (
          <div key={weekdayIndex} className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-2 text-xs">
            <span className="flex h-8 items-center text-muted-foreground">{short}</span>
            <div className="flex min-w-0 gap-1.5">
              <span className="flex h-8 items-center">
                <Checkbox
                  id={`${idBase}-closed-${weekdayIndex}`}
                  checked={Boolean(spans?.length)}
                  aria-label={`Open on ${dayName}`}
                  onCheckedChange={(on) => setDay(on ? [USUAL_HOURS] : [])}
                />
              </span>
              {!spans ? (
                <span className="flex h-8 items-center gap-1.5 text-muted-foreground">
                  Not set
                  <Button type="button" variant="ghost" size="xs" aria-label={`Closed on ${dayName}`} onClick={() => setDay([])}>
                    Closed
                  </Button>
                </span>
              ) : spans.length === 0 ? (
                <span className="flex h-8 items-center text-muted-foreground">Closed</span>
              ) : (
                <div className="grid min-w-0 gap-1.5">
                  {spans.map((span, at) => {
                    const setTime = (end: keyof Span, time: string) => {
                      if (time) void commit(withDay(weekdayIndex, spans.map((each, index) => (index === at ? { ...each, [end]: time } : each))))
                      // Emptied, it goes back to the time it had.
                      else showErrorToast("Type both times, or untick the day if it's closed.")
                    }
                    const name = at === 0 ? dayName : `${dayName}, opening ${at + 1},`
                    return (
                      <div key={at} className="flex flex-wrap items-center gap-1.5">
                        <div className="w-24">
                          <StartTimeField
                            id={`${idBase}-opens-${weekdayIndex}-${at}`}
                            label={`${name} opens`}
                            labelHidden
                            clears={false}
                            value={span.open}
                            times={CLOCK_TIMES}
                            hours={OPENS}
                            onCommit={(time) => setTime("open", time)}
                          />
                        </div>
                        <span className="text-muted-foreground">to</span>
                        <div className="w-24">
                          <StartTimeField
                            id={`${idBase}-closes-${weekdayIndex}-${at}`}
                            label={`${name} closes`}
                            labelHidden
                            clears={false}
                            value={span.close}
                            times={CLOCK_TIMES}
                            hours={CLOSES}
                            onCommit={(time) => setTime("close", time)}
                          />
                        </div>
                        {at > 0 ? (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                aria-label={`Delete ${dayName}'s opening ${at + 1}`}
                                onClick={() => setDay(spans.filter((_, index) => index !== at))}
                              >
                                <Trash2Icon className="size-4" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>Delete this opening</TooltipContent>
                          </Tooltip>
                        ) : null}
                      </div>
                    )
                  })}
                  <div className="flex flex-wrap gap-1.5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      aria-label={`Add hours to ${dayName}`}
                      onClick={() => {
                        if (spans.length >= MAX_DAY_OPENINGS) {
                          showErrorToast(`A day can have at most ${MAX_DAY_OPENINGS} openings. Delete one to add another.`)
                          return
                        }
                        setDay([...spans, nextOpening(spans[spans.length - 1].close)])
                      }}
                    >
                      Add hours
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      aria-label={`Copy ${dayName}'s hours to every day`}
                      onClick={() => void commit(draft.map(() => spans))}
                    >
                      Copy to every day
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )
      })}
      {hours ? (
        <div>
          <Button type="button" variant="ghost" size="sm" onClick={() => void onSave(null)}>
            Clear hours
          </Button>
        </div>
      ) : null}
    </div>
  )
}
