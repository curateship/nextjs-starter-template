import * as React from "react"

import { StartTimeField } from "@/components/travel/start-time-field"
import { ActivityTypeSelect } from "@/components/travel/type-icon"
import { useTrip } from "@/components/travel/trip-context"
import { useTripAction } from "@/components/travel/use-trip-action"
import { NewRecordDropdown } from "@/components/shared/new-record-dropdown"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { makeActivityFromLink } from "@/lib/api/travel/maps-link"
import { makeActivity } from "@/lib/api/travel/trips"
import { dateOfDay, formatDayDate, todaysDay } from "@/lib/travel/dates"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { missingLine } from "@/lib/travel/maps-fill"
import { isMapsLink } from "@/lib/travel/maps-links"
import { showErrorToast } from "@/lib/toast/error-toast"

const IDEAS = "ideas"

/** The key of "+ Add"'s own New activity, which belongs to no one column. */
export const FROM_HEADER = "header"

/**
 * "Day 2 · Tue 4 Mar", or "Day 2" on a trip with no dates. A list of days to
 * pick from passes `today`, the trip's day that is today, and that day's row
 * ends "· Today" (Travel polish 4, part 5).
 */
export function dayLabel(day: number, startDate: string | null, today: number | null = null) {
  const date = dateOfDay(startDate, day)
  return `Day ${day}${date ? ` · ${formatDayDate(date)}` : ""}${day === today ? " · Today" : ""}`
}

/**
 * The "New activity" dropdown (UI standard: the New button opens a dropdown,
 * not a window). The header's button and each column's "+" open the same
 * one, the "+" already set to its day. The typed title is kept when it's
 * clicked away from, and the rest starts again from where it was opened.
 *
 * `onMade` hears where the new activity went, once it is open. `ownColumn` is
 * true when it stayed in the column whose "+" made it, which is already in view.
 */
export function useNewActivity(onMade?: (day: number | null, ownColumn: boolean) => void) {
  const { page, refresh, openActivity } = useTrip()
  const today = todaysDay(page.trip)
  const [anchor, setAnchor] = React.useState<string | null>(null)
  // The day of the column whose "+" opened it; undefined from "+ Add".
  const [columnDay, setColumnDay] = React.useState<number | null | undefined>(undefined)
  const [title, setTitle] = React.useState("")
  const [day, setDay] = React.useState<string>("1")
  const [typeId, setTypeId] = React.useState<string | null>(null)
  const [startTime, setStartTime] = React.useState("")
  const [link, setLink] = React.useState("")
  const [invalid, setInvalid] = React.useState(false)
  const [run, busy] = useTripAction(getTravelErrorMessage)

  /**
   * A Maps link that is all there is in Name goes to the link box, and Name is left empty (Travel polish 6, part
   * 22). A pasted one moves at once; a typed one when Name is left, since its first letters already read as a link.
   */
  function moveLink(text: string) {
    if (!isMapsLink(text)) return false
    setLink(text.trim())
    setTitle("")
    setInvalid(false)
    return true
  }

  async function create() {
    // Enter in Name, with the link still there.
    const inName = moveLink(title)
    const name = inName ? "" : title.trim()
    const from = inName ? title.trim() : link.trim()
    // With a Maps link the name comes from Google, so it may be left empty.
    if (!name && !from) {
      setInvalid(true)
      showErrorToast("Give the activity a name, or paste a Google Maps link.")
      return
    }
    let id = ""
    let filled: { missing: string[]; failed?: string } | null = null
    const dayPicked = day === IDEAS ? null : Number(day)
    await run(async () => {
      if (from) {
        // Filled from the link on the server. One already on the trip makes no card and says where it is.
        const result = await makeActivityFromLink({
          tripId: page.trip.id,
          link: from,
          day: dayPicked,
          title: name,
          typeId,
          startTime: dayPicked === null ? null : startTime || null,
        })
        filled = result
        id = result.id
      } else {
        id = (
          await makeActivity({
            tripId: page.trip.id,
            day: dayPicked,
            title: name,
            typeId,
            startTime: dayPicked === null ? null : startTime || null,
          })
        ).id
      }
      await refresh()
    })
    // Made, even when the link couldn't be read: it closes and opens, and the error toast says why.
    if (!id) return
    const made = filled as { missing: string[]; failed?: string } | null
    setAnchor(null)
    setTitle("")
    // Said once the activity is open: a change of address clears an error toast.
    await openActivity(id)
    onMade?.(dayPicked, dayPicked === columnDay)
    const line = made?.failed ? getTravelErrorMessage(new Error(made.failed)) : missingLine(made?.missing ?? [], name !== "")
    if (line) showErrorToast(line)
  }

  /** Opens one trigger's dropdown, set to the column it was opened from, with only the typed name kept; null is Ideas. */
  function openFor(key: string, startDay: number | null) {
    setAnchor(key)
    setColumnDay(key === FROM_HEADER ? undefined : startDay)
    setDay(startDay === null ? IDEAS : String(startDay))
    setStartTime("")
    setTypeId(null)
    setLink("")
    setInvalid(false)
  }

  /** One trigger's dropdown. `startDay` is the column it was opened from; null is Ideas. */
  function render(key: string, startDay: number | null, trigger: React.ReactNode) {
    const idBase = `new-activity-${key}`
    return (
      <NewRecordDropdown
        label="New activity"
        open={anchor === key}
        onOpenChange={(open) => (open ? openFor(key, startDay) : setAnchor(null))}
        submitLabel="Create activity"
        busy={busy}
        onSubmit={() => void create()}
        trigger={trigger}
      >
        <div className="grid gap-2">
          <Label htmlFor={`${idBase}-title`}>Name</Label>
          <Input
            id={`${idBase}-title`}
            autoFocus
            value={title}
            maxLength={200}
            placeholder="Senso-ji temple"
            aria-invalid={invalid || undefined}
            onChange={(event) => {
              setTitle(event.target.value)
              setInvalid(false)
            }}
            // Read off the clipboard, since Name cuts at 200 letters and Google's long links run past that.
            onPaste={(event) => {
              const { value, selectionStart, selectionEnd } = event.currentTarget
              const pasted = event.clipboardData.getData("text")
              const whole = value.slice(0, selectionStart ?? value.length) + pasted + value.slice(selectionEnd ?? value.length)
              if (moveLink(whole)) event.preventDefault()
            }}
            onBlur={() => moveLink(title)}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${idBase}-link`}>Google Maps link</Label>
          <Input
            id={`${idBase}-link`}
            type="url"
            inputMode="url"
            value={link}
            maxLength={2000}
            placeholder="Paste to fill everything in"
            onChange={(event) => setLink(event.target.value)}
          />
          {busy && link.trim() ? (
            <p role="status" className="text-xs text-muted-foreground">
              Reading the Maps link. This takes a few seconds.
            </p>
          ) : null}
        </div>
        {/* A line each: side by side, a date such as "Day 2 · Sat 19 Dec" ran into the time (Tyler, 19 Dec 2026). */}
        <div className="grid gap-2">
          <Label htmlFor={`${idBase}-day`}>Day</Label>
          <Select value={day} onValueChange={setDay}>
            <SelectTrigger id={`${idBase}-day`} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={IDEAS}>Ideas</SelectItem>
              {Array.from({ length: page.trip.days }, (_, index) => (
                <SelectItem key={index} value={String(index + 1)}>
                  {dayLabel(index + 1, page.trip.startDate, today)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <StartTimeField id={`${idBase}-time`} value={startTime} inIdeas={day === IDEAS} onChange={setStartTime} />
        <div className="grid gap-2">
          <Label htmlFor={`${idBase}-type`}>Type</Label>
          <ActivityTypeSelect id={`${idBase}-type`} types={page.types} value={typeId} onChange={setTypeId} />
        </div>
      </NewRecordDropdown>
    )
  }

  // `open` opens a dropdown from somewhere other than its own trigger, such as "+ Add" → New activity.
  return Object.assign(render, { open: openFor })
}
