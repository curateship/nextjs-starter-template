import * as React from "react"
import { CalendarPlusIcon, CopyIcon, RotateCcwIcon } from "lucide-react"

import { ViewDropdown, WIDE_DROPDOWN } from "@/components/shared/clicked-dropdown"
import { DropdownView, QuestionView } from "@/components/shared/dropdown-view"
import { DateBox } from "@/components/travel/date-box"
import { useSaveTrip } from "@/components/travel/trip-budget-card"
import { useTrip } from "@/components/travel/trip-context"
import { ActivityTypeIcon } from "@/components/travel/type-icon"
import { useShownValue } from "@/components/travel/use-shown-value"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { ErrorRow } from "@/components/ui/error-row"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
import { getCalendarLink, replaceCalendarLink, type CalendarLink } from "@/lib/api/travel/calendar"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import type { ActivityType } from "@/lib/travel/activity-types"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { calendarCount, calendarCountLine, NO_TYPE_ON_PHONE } from "@/lib/travel/phone-calendar"
import { repeatsOf } from "@/lib/travel/repeat-cards"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * The types left out of the phone calendar, as last ticked. Each tick shows at
 * once and saves after the one before it, so several in a row all hold; a
 * refused one goes back to what the trip has.
 */
function usePhoneTypes() {
  const { page } = useTrip()
  const saveTrip = useSaveTrip()
  const [shown, setShown] = React.useState<readonly string[] | null>(null)
  const latest = React.useRef<readonly string[] | null>(null)
  const saving = React.useRef<Promise<unknown>>(Promise.resolve())
  const off = shown ?? page.trip.phoneTypesOff
  function set(type: ActivityType, on: boolean) {
    const ids = type.builtin === "other" ? [type.id, NO_TYPE_ON_PHONE] : [type.id]
    // A type that was removed goes from the list with the next tick.
    const known = new Set([NO_TYPE_ON_PHONE, ...page.types.map((each) => each.id)])
    const rest = (latest.current ?? page.trip.phoneTypesOff).filter((id) => known.has(id) && !ids.includes(id))
    const next = on ? rest : [...rest, ...ids]
    latest.current = next
    setShown(next)
    saving.current = saving.current.then(async () => {
      // A later tick has this one in it.
      if (latest.current !== next) return
      await saveTrip({ phoneTypesOff: next })
      if (latest.current !== next) return
      latest.current = null
      React.startTransition(() => setShown(null))
    })
  }
  return { off, set }
}

/** How many activities the calendar will show, with a tick for each type and one for the trip's repeats. */
function WhatShows() {
  const { page, repeats } = useTrip()
  const { trip } = page
  const saveTrip = useSaveTrip()
  const onPhone = useShownValue(trip.repeatsOnPhone, (repeatsOnPhone) => saveTrip({ repeatsOnPhone }))
  const types = usePhoneTypes()
  const counted = { ...trip, repeatsOnPhone: onPhone.value, phoneTypesOff: types.off }
  const count = calendarCount(counted, page.activities, repeats.cards)
  const typesLeftOut = count === 0 && calendarCount({ ...counted, phoneTypesOff: [] }, page.activities, repeats.cards) > 0
  return (
    <>
      <p className="text-sm">{calendarCountLine(count, typesLeftOut)}</p>
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium">Types</legend>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-x-4 gap-y-2">
          {page.types.map((type) => {
            const id = `trip-calendar-type-${type.id}`
            return (
              <div key={type.id} className="flex min-w-0 items-center gap-2">
                <Checkbox
                  id={id}
                  checked={!types.off.includes(type.id)}
                  onCheckedChange={(checked) => types.set(type, checked === true)}
                />
                <Label htmlFor={id} className="min-w-0 font-normal">
                  <ActivityTypeIcon type={type} />
                  <span className="min-w-0 truncate">{type.builtin === "other" ? `${type.name} or no type` : type.name}</span>
                </Label>
              </div>
            )
          })}
        </div>
      </fieldset>
      {repeatsOf(page).length ? (
        <div className="flex items-center gap-2">
          <Checkbox
            id="trip-calendar-repeats"
            checked={onPhone.value}
            onCheckedChange={(checked) => onPhone.set(checked === true)}
          />
          <Label htmlFor="trip-calendar-repeats">Repeats</Label>
        </div>
      ) : null}
    </>
  )
}

type LinkState = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; link: CalendarLink }

/**
 * Add to phone calendar (task part 45). Shows the trip's calendar link, which
 * Apple and Google Calendar subscribe to so later edits reach the phone. Reset
 * link swaps the secret in the address, after asking, and the old link stops
 * working. A trip with no start date has no dates to put events on, so the
 * dropdown asks for one with a date picker, and the link shows once it is
 * picked (Travel polish 4, part 14). The link comes with how many activities
 * the calendar will show (Travel polish 3, part 30), and a Repeats tick for a
 * trip that has any (Travel features 9, part 25). Under Types each type has a
 * tick of its own (part 145), all on at first.
 */
export function CalendarLinkDropdown({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const { trip } = useTrip().page
  const tripId = trip.id
  const hasStartDate = trip.startDate !== null
  const [state, setState] = React.useState<LinkState>({ kind: "loading" })
  const [confirmReset, setConfirmReset] = React.useState(false)
  const [run, resetting] = useAsyncAction(getTravelErrorMessage)
  const saveTrip = useSaveTrip()

  const load = React.useCallback(async () => {
    setState({ kind: "loading" })
    try {
      setState({ kind: "ready", link: await getCalendarLink(tripId) })
    } catch (error) {
      setState({ kind: "error", message: getTravelErrorMessage(error) })
    }
  }, [tripId])

  // Asks for the link each time it opens, so a reset made elsewhere shows.
  React.useEffect(() => {
    if (!open || !hasStartDate) return
    let alive = true
    getCalendarLink(tripId).then(
      (link) => {
        if (alive) setState({ kind: "ready", link })
      },
      (error: unknown) => {
        if (alive) setState({ kind: "error", message: getTravelErrorMessage(error) })
      }
    )
    return () => {
      alive = false
    }
  }, [open, hasStartDate, tripId])

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url)
    } catch {
      showErrorToast("The link couldn't be copied. Select it and copy it instead.")
    }
  }

  async function reset() {
    await run(async () => {
      const link = await replaceCalendarLink(tripId)
      setState({ kind: "ready", link })
    })
    setConfirmReset(false)
  }

  const body = !hasStartDate ? (
    // The same picker the Calendar tab shows, so the date goes in right here (Travel polish 4, part 14).
    <div className="grid gap-2">
      <Label htmlFor="trip-calendar-start">Start date</Label>
      <DateBox id="trip-calendar-start" value={null} onPick={(startDate) => (startDate ? void saveTrip({ startDate }) : undefined)} />
      <p className="text-sm text-muted-foreground">The link shows here once the trip has a start date.</p>
    </div>
  ) : state.kind === "loading" ? (
    <LoadingRow label="Making the link…" className="py-0" />
  ) : state.kind === "error" ? (
    <ErrorRow message={state.message} onRetry={() => void load()} className="py-4" />
  ) : (
    <>
      <WhatShows />
      <div className="grid gap-2">
        <FieldLabel htmlFor="trip-calendar-link" hint="Anyone with this link can see the trip's timed activities. Reset it to stop an old copy working.">
          Link
        </FieldLabel>
        <div className="flex gap-2">
          <Input id="trip-calendar-link" readOnly value={state.link.url} onFocus={(event) => event.currentTarget.select()} />
          <Button type="button" variant="outline" onClick={() => void copy(state.link.url)}>
            <CopyIcon className="size-4" />
            Copy
          </Button>
        </div>
      </div>
    </>
  )

  if (!open) return null
  return (
    <ViewDropdown
      label="Add to phone calendar"
      width={WIDE_DROPDOWN}
      onClose={() => {
        setConfirmReset(false)
        onClose()
      }}
      view={({ back, onLeave }) =>
        confirmReset ? (
          <QuestionView
            title="Reset the calendar link?"
            description="The old link stops working. Any calendar subscribed to it stops getting changes until you subscribe again with the new link."
            confirmLabel="Reset link"
            busy={resetting}
            onLeave={() => setConfirmReset(false)}
            onConfirm={() => void reset()}
          />
        ) : (
          <DropdownView
            title="Add to phone calendar"
            tip="Subscribe to this link in Apple or Google Calendar. Each activity with a start time shows as an event, and changes reach your phone the next time its calendar checks."
            back={back}
            onLeave={onLeave}
            footer={
              hasStartDate && state.kind === "ready" ? (
                <>
                  <Button type="button" variant="outline" size="sm" onClick={() => setConfirmReset(true)}>
                    <RotateCcwIcon className="size-4" />
                    Reset link
                  </Button>
                  <Button asChild size="sm">
                    <a href={state.link.webcalUrl}>
                      <CalendarPlusIcon className="size-4" />
                      Open in calendar
                    </a>
                  </Button>
                </>
              ) : undefined
            }
          >
            {body}
          </DropdownView>
        )
      }
    />
  )
}
