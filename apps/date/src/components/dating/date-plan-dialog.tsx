import * as React from "react"
import { Loader2Icon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { DatePicker } from "@/components/ui/date-picker"
import { DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { FieldLabel } from "@/components/ui/field-label"
import { FormDialog } from "@/components/ui/form-dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { mapLink, placeParts } from "@/lib/dating/chat-words"
import type { DatePick } from "@/lib/dating/date-slots"
import { showErrorToast } from "@/lib/toast/error-toast"

import { dateTimeWords, dayKey, passedDateWords, planDateWords } from "./words"

export type DatePlanTarget = {
  matchId: string
  theirName: string
  /** The line they said yes with, or empty. */
  saidYes: string
  /** What they wrote when they want another day than the one set, or empty. */
  otherDay: string
  /** The time they picked, which the window opens with. */
  pick: DatePick | null
  /** The days the member marked as not free. */
  daysOff: string[]
  dateAt: Date | null
  datePlace: string
  /** The map link typed for the place. Empty, Date makes one from the place. */
  dateMap: string
  sample: boolean
  /** Whether Google Calendar is connected, which names the button that saves a new time. */
  calendarConnected: boolean
  /** The date is in their Google Calendar now, so clearing the time takes it out. */
  inGoogleCalendar: boolean
  /** Typed under You, offered as picks under Place. */
  usualPlaces: string[]
}

/** A day as the calendar here has it. `new Date("2099-01-08")` is midnight in London, still the 7th in Toronto. */
function localDay(day: string): Date {
  const [year, month, date] = day.split("-").map(Number)
  return new Date(year, month - 1, date)
}

/** What the window opens with: the time they picked, or else the one that is set. */
function openingPlan({ pick, dateAt, datePlace, dateMap }: DatePlanTarget): { day: Date | undefined; time: string; place: string; map: string } {
  if (!pick) return { day: dateAt ?? undefined, time: timeOf(dateAt), place: datePlace, map: dateMap }
  const place = pick.place || datePlace
  return { day: localDay(pick.day), time: pick.time, place, map: place === datePlace ? dateMap : "" }
}

function timeOf(at: Date | null): string {
  if (!at) return "19:00"
  return `${String(at.getHours()).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")}`
}

/**
 * The date's day, time and place. The AI never sets these (Tyler's rule, 17
 * Oct 2026: a firm time and place wait for him), so the line they said yes
 * with stands at the top. When they picked a time, that line is the one that
 * says so, and the window opens with their day, the time and the place filled
 * in (Tyler, 25 Dec 2026: "Answer fills the date"). Nothing is set until the
 * member saves it, and closing it as it opened changes nothing. The usual places typed under You are picks under Place. The map link
 * shows under it, to open and check first: the draft that confirms the date
 * in a chat app ends with it (part 51 of "features/12"). Saving also writes
 * it to Google Calendar when that is connected, and only then does the
 * button say "Add to calendar"; until then it is "Set the time and place".
 * A day or time that has passed says so and still saves, since writing down
 * an old date is allowed. Clear the time asks first.
 */
export function DatePlanDialog({
  target,
  busy,
  onClose,
  onSave,
}: {
  target: DatePlanTarget | null
  busy: boolean
  onClose: () => void
  /** Resolves true once saved, so the window closes. */
  onSave: (plan: { dateAt: Date | null; place: string; map: string }) => Promise<boolean>
}) {
  return target ? <PlanWindow key={target.matchId} target={target} busy={busy} onClose={onClose} onSave={onSave} /> : null
}

function PlanWindow({
  target,
  busy,
  onClose,
  onSave,
}: {
  target: DatePlanTarget
  busy: boolean
  onClose: () => void
  onSave: (plan: { dateAt: Date | null; place: string; map: string }) => Promise<boolean>
}) {
  const [opened] = React.useState(() => openingPlan(target))
  const [day, setDay] = React.useState(opened.day)
  const [time, setTime] = React.useState(opened.time)
  const [place, setPlace] = React.useState(opened.place)
  const [map, setMap] = React.useState(opened.map)
  const [dayInvalid, setDayInvalid] = React.useState(false)
  const [clearing, setClearing] = React.useState(false)
  const dayId = React.useId()
  const timeId = React.useId()
  const placeId = React.useId()
  const mapId = React.useId()
  const link = map.trim() || (place.trim() ? mapLink(place) : "")
  const dirty = day?.toDateString() !== opened.day?.toDateString() || time !== opened.time || place !== opened.place || map !== opened.map

  /** Another place has another spot on the map, so a link typed for the last one goes. */
  function pickPlace(next: string) {
    setPlace(next)
    if (next !== place) setMap("")
  }

  /** The day and time as typed, or null with no day. */
  function typedAt(): Date | null {
    if (!day) return null
    const [hours, minutes] = time.split(":").map(Number)
    const at = new Date(day)
    at.setHours(Number.isFinite(hours) ? hours : 19, Number.isFinite(minutes) ? minutes : 0, 0, 0)
    return at
  }
  const passed = passedDateWords(typedAt(), new Date())
  const notFree = day && target.daysOff.includes(dayKey(day)) ? "You marked this day not free." : ""

  function save() {
    const at = typedAt()
    if (!at) {
      setDayInvalid(true)
      showErrorToast("Pick the day of the date first.")
      return
    }
    if (map.trim() && !/^https:\/\/\S+$/.test(map.trim())) {
      showErrorToast("The map link has to start with https://. Leave it empty and Date makes one from the place.")
      return
    }
    void onSave({ dateAt: at, place, map: map.trim() }).then((ok) => ok && onClose())
  }

  return (
    <>
      <FormDialog open dirty={dirty} busy={busy} onClose={onClose}>
        {(requestClose) => (
          <DialogContent variant="admin" className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Your date with {target.theirName}</DialogTitle>
              <DialogDescription>
                {target.sample ? "This is a sample, so saving changes nothing." : "Only you set the day, time and place. Date never agrees them for you."}
              </DialogDescription>
            </DialogHeader>
            <DialogBody className="grid gap-6">
              {target.pick ? (
                <div className="grid gap-1 text-sm leading-relaxed">
                  <p className="wrap-anywhere">
                    {target.theirName} picked a time: &ldquo;{target.pick.line}&rdquo;
                  </p>
                  <p className="text-muted-foreground">It is filled in below. Nothing is set until you save it.</p>
                </div>
              ) : target.saidYes || target.otherDay ? (
                // Their own words, to read the evening off.
                <p className="text-sm leading-relaxed wrap-anywhere">
                  {target.theirName} {target.otherDay ? "wants another day" : "said yes"}: &ldquo;{target.otherDay || target.saidYes}&rdquo;
                </p>
              ) : null}
              <Card size="sm">
                <CardHeader>
                  <CardTitle>When and where</CardTitle>
                  <CardDescription>It shows on the month under Dates, and in Google Calendar when that is connected in the Dating settings.</CardDescription>
                </CardHeader>
                <CardContent className="grid gap-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="grid gap-2">
                      <Label htmlFor={dayId}>Day</Label>
                      <DatePicker
                        id={dayId}
                        value={day}
                        aria-invalid={dayInvalid || undefined}
                        onChange={(next) => {
                          setDay(next)
                          setDayInvalid(false)
                        }}
                      />
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor={timeId}>Time</Label>
                      <Input id={timeId} type="time" value={time} onChange={(event) => setTime(event.target.value)} />
                    </div>
                    <p className="-mt-2 text-sm text-muted-foreground empty:hidden sm:col-span-2" aria-live="polite">
                      {[passed, notFree].filter(Boolean).join(" ")}
                    </p>
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor={placeId}>Place</Label>
                    <Input id={placeId} value={place} maxLength={300} placeholder="Bar Raval, College St" onChange={(event) => pickPlace(event.target.value)} />
                    {target.usualPlaces.length ? (
                      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Your usual places">
                        {target.usualPlaces.map((typed) => placeParts(typed).name).map((usual) => (
                          <Button
                            key={usual}
                            type="button"
                            variant={usual === place ? "secondary" : "outline"}
                            size="xs"
                            aria-pressed={usual === place}
                            // A long address wraps in its button rather than pushing the window sideways.
                            className="h-auto min-h-6 max-w-full py-0.5 text-left whitespace-normal"
                            onClick={() => pickPlace(usual)}
                          >
                            {usual}
                          </Button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                  <div className="grid gap-2">
                    <FieldLabel htmlFor={mapId} hint="The message that confirms the date in a chat app ends with this link. Never on a dating app, where a link can look like spam.">
                      Map link
                    </FieldLabel>
                    <Input id={mapId} type="url" value={map} maxLength={500} placeholder="Made from the place when empty" onChange={(event) => setMap(event.target.value)} />
                    {link ? (
                      <a href={link} target="_blank" rel="noreferrer" className="justify-self-start text-sm underline underline-offset-4">
                        Open the map to check the spot
                      </a>
                    ) : null}
                  </div>
                </CardContent>
              </Card>
            </DialogBody>
            <DialogFooter>
              {target.dateAt ? (
                <Button
                  type="button"
                  variant="destructive"
                  className="sm:mr-auto"
                  disabled={busy}
                  onClick={() => setClearing(true)}
                >
                  Clear the time
                </Button>
              ) : null}
              <Button type="button" variant="outline" onClick={requestClose}>
                Cancel
              </Button>
              <Button type="button" disabled={busy} onClick={save}>
                {busy ? <Loader2Icon className="animate-spin" /> : null}
                {target.dateAt ? "Save changes" : planDateWords(target.calendarConnected)}
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </FormDialog>
      <ConfirmDialog
        open={clearing}
        onOpenChange={setClearing}
        title="Clear the time?"
        description={
          target.sample
            ? "This is a sample, so nothing changes."
            : `${target.dateAt ? dateTimeWords(target.dateAt) : "The time"}${target.datePlace ? ` at ${target.datePlace}` : ""} is taken off your date with ${target.theirName}.${target.inGoogleCalendar ? " Its event in your Google Calendar is deleted too." : ""}`
        }
        confirmLabel="Clear the time"
        loading={busy}
        onConfirm={() => void onSave({ dateAt: null, place: "", map: "" }).then((ok) => (ok ? onClose() : setClearing(false)))}
      />
    </>
  )
}
