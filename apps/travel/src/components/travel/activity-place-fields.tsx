import * as React from "react"
import { ClockIcon, ExternalLinkIcon, Loader2Icon, MapIcon, PhoneIcon, TriangleAlertIcon } from "lucide-react"

import { useBoardActions } from "@/components/travel/board-actions"
import { dayLabel } from "@/components/travel/new-activity"
import { PlaceSearchField } from "@/components/travel/place-search-field"
import { SavingInput } from "@/components/travel/saving-fields"
import { useTrip } from "@/components/travel/trip-context"
import { useSaveActivity } from "@/components/travel/use-save-activity"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { fillActivityFromMapsLink } from "@/lib/api/travel/maps-link"
import { fillPlacePhoto } from "@/lib/api/travel/services"
import type { Activity } from "@/lib/api/travel/trips"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { dateOfDay, weekday } from "@/lib/travel/dates"
import { alreadyOnTripMessage, getTravelErrorMessage } from "@/lib/travel/errors"
import { googleRatingLine } from "@/lib/travel/google-rating"
import { hoursLines, hoursWarning, nearestOpenDay, nextOpening } from "@/lib/travel/hours"
import { findSamePlace } from "@/lib/travel/same-place"
import { MAX_DAY_OPENINGS, type OpeningHours } from "@/lib/travel/rules"
import { missingLine } from "@/lib/travel/maps-fill"
import { webAddress } from "@/lib/travel/schemas"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

/** A Google Maps search for a place: its own page when Google named it, otherwise its name and address. */
export function mapsLink(place: NonNullable<Activity["place"]>) {
  const query = encodeURIComponent([place.name, place.address].filter(Boolean).join(", "))
  return place.placeId
    ? `https://www.google.com/maps/search/?api=1&query=${query}&query_place_id=${encodeURIComponent(place.placeId)}`
    : `https://www.google.com/maps/search/?api=1&query=${query}`
}

/**
 * Where the activity is (task parts 20, 21 and 22). Typing shows Google's
 * places; picking one saves its name, address and position, and fills its
 * opening hours, website and phone when Google has them. A place typed by
 * hand keeps whatever hours, website and phone were already there. "Open in
 * Google Maps" opens the place in a new tab.
 */
export function ActivityPlaceFields({ activity }: { activity: Activity }) {
  const { page, refresh } = useTrip()
  const [save] = useSaveActivity(activity.id)
  const [editingHours, setEditingHours] = React.useState(false)
  const idBase = `activity-${activity.id}`
  const date = activity.day === null ? null : dateOfDay(page.trip.startDate, activity.day)
  const onWeekday = date ? weekday(date) : null
  const warning = hoursWarning(activity.openingHours, onWeekday, activity.startTime)
  // Shut all day: the nearest day it's open, as on the card (Travel features part 1).
  const openDay = nearestOpenDay(activity.openingHours, page.trip, activity.day)
  const actions = useBoardActions()
  // A place typed by hand isn't refused the way a Google pick is, so another card at the same place only
  // gets a line under the address (Travel polish part 17). It warns and never blocks.
  const twin = activity.place
    ? findSamePlace(activity, page.activities.filter((other) => other.id !== activity.id))
    : undefined

  return (
      <div className="grid gap-3">
        <MapsLinkField activityId={activity.id} />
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
                void fillPlacePhoto(activity.id, details.photoName)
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
          {activity.place ? (
            <div>
              <Button asChild type="button" variant="outline" size="sm">
                <a href={mapsLink(activity.place)} target="_blank" rel="noopener noreferrer">
                  <MapIcon className="size-4" />
                  Open in Google Maps
                </a>
              </Button>
            </div>
          ) : null}
        </div>

        <div className="grid gap-2">
          <div className="flex items-center gap-2">
            <ClockIcon className="size-3.5 text-muted-foreground" aria-hidden />
            <span className="text-sm font-medium">Opening hours</span>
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
              {openDay !== null ? (
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  disabled={actions.busy}
                  onClick={() => void actions.moveTo(activity, openDay)}
                >
                  Move to {dayLabel(openDay, page.trip.startDate)}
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
            <dl className="grid grid-cols-[6rem_minmax(0,1fr)] gap-x-2 gap-y-0.5 text-xs">
              {hoursLines(activity.openingHours).map((line) => {
                // The activity's own day stands out (Travel polish 6, part 7).
                const own = line.index === onWeekday
                return (
                  <React.Fragment key={line.weekday}>
                    <dt aria-current={own ? "date" : undefined} className={own ? "font-semibold" : "text-muted-foreground"}>
                      {line.weekday}
                    </dt>
                    <dd className={cn(own && "font-semibold")}>{line.text}</dd>
                  </React.Fragment>
                )
              })}
            </dl>
          ) : (
            <p className="text-xs text-muted-foreground">
              {date ? "No hours yet." : "No hours yet. With a start date, a card set outside them warns."}
            </p>
          )}
        </div>

        <LinkField
          id={`${idBase}-website`}
          label="Website"
          value={activity.website}
          onSave={(website) => save({ website })}
        />
        <LinkField id={`${idBase}-menu`} label="Menu" value={activity.menuUrl} onSave={(menuUrl) => save({ menuUrl })} />
        <div className="grid gap-2">
          <Label htmlFor={`${idBase}-phone`}>Phone</Label>
          <div className="flex gap-2">
            <SavingInput
              id={`${idBase}-phone`}
              type="tel"
              value={activity.phone ?? ""}
              maxLength={40}
              placeholder="+81 3-1234-5678"
              onSave={(next) => save({ phone: next.trim() || null })}
            />
            {activity.phone ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button asChild type="button" variant="outline" size="icon" aria-label={`Call ${activity.phone}`}>
                    <a href={`tel:${activity.phone.replace(/[^\d+]/g, "")}`}>
                      <PhoneIcon className="size-4" />
                    </a>
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Call {activity.phone}</TooltipContent>
              </Tooltip>
            ) : null}
          </div>
        </div>
      </div>
  )
}

/** A web address that saves itself, with a button to open it in a new tab. */
function LinkField({
  id,
  label,
  value,
  onSave,
}: {
  id: string
  label: string
  value: string | null
  onSave: (next: string | null) => Promise<boolean>
}) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex gap-2">
        <SavingInput
          id={id}
          type="url"
          inputMode="url"
          value={value ?? ""}
          maxLength={500}
          placeholder="https://"
          onSave={async (next) => {
            const text = next.trim()
            if (!text) return onSave(null)
            // A bare "example.com" is read as https://example.com.
            const full = /^https?:\/\//i.test(text) ? text : `https://${text}`
            if (!webAddress.safeParse(full).success) {
              showErrorToast("Type a web address, such as example.com.")
              return false
            }
            return onSave(full)
          }}
        />
        {value ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button asChild type="button" variant="outline" size="icon" aria-label={`Open ${label.toLowerCase()} in a new tab`}>
                <a href={value} target="_blank" rel="noopener noreferrer">
                  <ExternalLinkIcon className="size-4" />
                </a>
              </Button>
            </TooltipTrigger>
            <TooltipContent>Open {label.toLowerCase()} in a new tab</TooltipContent>
          </Tooltip>
        ) : null}
      </div>
    </div>
  )
}

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]

type Span = NonNullable<OpeningHours[number]>[number]

/** What a day starts with when it's ticked open. */
const USUAL_HOURS: Span = { open: "09:00", close: "17:00" }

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
 * one row per weekday with a line for each time it opens, Closed, or Not set
 * for a day nobody has set. A change saves when its field is left, and a field
 * left as it was saves nothing (Travel polish 3, part 2). A closing time
 * before the opening time runs past midnight. A time left empty goes back to
 * the last one saved and says why (Travel polish 5, part 25), and Copy to every
 * day gives the whole week one day's hours in one save (part 26). Add hours
 * gives a day one more opening, up to four, and Remove takes one away (Travel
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
    // A refused save keeps what was typed, and leaving the field again tries it again.
    if (!(await onSave(next))) setKept(kept)
  }

  /** Leaving a time saves the week, unless it was left empty: that goes back and nothing is sent. */
  function leave(weekdayIndex: number, at: number, end: keyof Span) {
    if (draft[weekdayIndex]?.[at]?.[end] !== "") {
      void commit(draft)
      return
    }
    // Never blank: a day just ticked, whose own save was refused, has no last time, so it gets the usual one.
    const was = kept[weekdayIndex]?.[at]?.[end] || USUAL_HOURS[end]
    setDraft(draft.map((spans, day) =>
      day === weekdayIndex && spans ? spans.map((span, index) => (index === at ? { ...span, [end]: was } : span)) : spans
    ))
    showErrorToast("Type both times, or untick the day if it's closed.")
  }

  const withDay = (weekdayIndex: number, spans: Span[]) => draft.map((day, index) => (index === weekdayIndex ? spans : day))

  return (
    <div className="grid gap-1.5">
      {draft.map((spans, weekdayIndex) => {
        const dayName = DAY_NAMES[weekdayIndex]
        const setDay = (next: Span[]) => void commit(withDay(weekdayIndex, next))
        return (
          <div key={weekdayIndex} className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-2 text-xs">
            <span className="flex h-8 items-center text-muted-foreground">{dayName.slice(0, 3)}</span>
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
                    const setSpan = (patch: Partial<Span>) =>
                      setDraft(withDay(weekdayIndex, spans.map((each, index) => (index === at ? { ...each, ...patch } : each))))
                    const name = at === 0 ? dayName : `${dayName}, opening ${at + 1},`
                    return (
                      <div key={at} className="flex flex-wrap items-center gap-1.5">
                        <Input
                          type="time"
                          aria-label={`${name} opens`}
                          className="w-32 md:w-28"
                          value={span.open}
                          onChange={(event) => setSpan({ open: event.target.value })}
                          onBlur={() => leave(weekdayIndex, at, "open")}
                        />
                        <span className="text-muted-foreground">to</span>
                        <Input
                          type="time"
                          aria-label={`${name} closes`}
                          className="w-32 md:w-28"
                          value={span.close}
                          onChange={(event) => setSpan({ close: event.target.value })}
                          onBlur={() => leave(weekdayIndex, at, "close")}
                        />
                        {at > 0 ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="xs"
                            aria-label={`Remove ${dayName}'s opening ${at + 1}`}
                            onClick={() => setDay(spans.filter((_, index) => index !== at))}
                          >
                            Remove
                          </Button>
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
                          showErrorToast(`A day can have at most ${MAX_DAY_OPENINGS} openings. Remove one to add another.`)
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

/**
 * Paste a Google Maps link and press Fill: the activity's name, type, place,
 * hours, website, phone and picture all come from Google (task "Misc").
 */
function MapsLinkField({ activityId }: { activityId: string }) {
  const { refresh } = useTrip()
  const [link, setLink] = React.useState("")
  const [run, busy] = useAsyncAction(getTravelErrorMessage)
  const id = `activity-${activityId}-maps-link`

  async function fill() {
    if (!link.trim()) {
      showErrorToast("Paste a Google Maps link first.")
      return
    }
    let result: Awaited<ReturnType<typeof fillActivityFromMapsLink>> | null = null
    const ok = await run(async () => {
      result = await fillActivityFromMapsLink(activityId, link)
      await refresh()
    })
    const filled = result as Awaited<ReturnType<typeof fillActivityFromMapsLink>> | null
    if (!ok || !filled) return
    setLink("")
    const line = missingLine(filled.missing)
    if (line) showErrorToast(line)
  }

  return (
    <form
      className="grid gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        void fill()
      }}
    >
      <Label htmlFor={id}>Google Maps link</Label>
      <div className="flex gap-2">
        <Input
          id={id}
          type="url"
          inputMode="url"
          value={link}
          maxLength={2000}
          placeholder="Paste to fill everything in"
          onChange={(event) => setLink(event.target.value)}
        />
        <Button type="submit" variant="outline" disabled={busy}>
          {busy ? <Loader2Icon className="size-4 animate-spin" /> : null}
          Fill
        </Button>
      </div>
    </form>
  )
}
