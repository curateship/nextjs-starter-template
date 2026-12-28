import * as React from "react"

import { LengthField } from "@/components/travel/length-field"
import { ClashChoices, clashLine, useFindClash, type Clash } from "@/components/travel/repeat-clash"
import { EVERY_DAY, RepeatFields, type RepeatDays } from "@/components/travel/repeat-fields"
import { StartTimeField } from "@/components/travel/start-time-field"
import { UsedWords } from "@/components/travel/used-words"
import { ActivityTypeSelect } from "@/components/travel/type-icon"
import { useTrip } from "@/components/travel/trip-context"
import { useDayLabel } from "@/components/travel/use-day-label"
import { useDayPlan } from "@/components/travel/use-day-plan"
import { useTripAction } from "@/components/travel/use-trip-action"
import { NewRecordDropdown } from "@/components/shared/new-record-dropdown"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { makeActivityFromLink, makeRepeatFromLink } from "@/lib/api/travel/maps-link"
import { makeRepeat } from "@/lib/api/travel/repeats"
import { makeActivity } from "@/lib/api/travel/trips"
import { formatTime, minutesOf } from "@/lib/travel/board"
import { todaysDay } from "@/lib/travel/dates"
import { timeOfMinutes } from "@/lib/travel/day-hours"
import { nextAfter, nextOrFirst, overlapLine } from "@/lib/travel/day-plan"
import { takenSpan } from "@/lib/travel/day-times"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { missingLine } from "@/lib/travel/maps-fill"
import { isMapsLink } from "@/lib/travel/maps-links"
import { runId } from "@/lib/travel/repeat-cards"
import { newRule } from "@/lib/travel/repeat-rules"
import type { ClashDays } from "@/lib/travel/repeat-schemas"
import { REPEAT_STARTS, startPattern, startWithin, type RepeatStart } from "@/lib/travel/repeat-starts"
import { NEW_REPEAT, planRepeats, type Repeat } from "@/lib/travel/repeats"
import { readName, type KeptWords, type RepeatPattern } from "@/lib/travel/typed-times"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

const IDEAS = "ideas"

/** A free time as the form keeps it, or "" with none. */
const clockOf = (minutes: number | null) => (minutes === null ? "" : timeOfMinutes(minutes))

/** The key of "+ Add"'s own New activity, which belongs to no one column. */
export const FROM_HEADER = "header"
/** The key of the one New activity every time on the Board opens (Travel features 9, part 1). */
export const FROM_TIME = "time"

/**
 * What New activity hangs from where a menu's button opens it: a see-through cover over that button, which lets clicks
 * through to it, and hands it the keyboard when the form closes.
 */
export function MenuButtonCover(props: React.ComponentProps<"span">) {
  return (
    <span
      {...props}
      aria-hidden
      tabIndex={-1}
      className="pointer-events-none absolute inset-0"
      onFocus={(event) => event.currentTarget.parentElement?.querySelector("button")?.focus()}
    />
  )
}

/** What a form opened from elsewhere starts with. */
export type OpenWith = {
  /** Words already typed, on a time of the Board (part 42). */
  title?: string
  /** How long it is, from the times pulled down over (part 53). */
  durationMinutes?: number
  /** Every day picked, from a time's New repeat (part 46). */
  repeat?: boolean
  /** Which boxes it has. A column's "+" offers the Google Maps link by itself, so its form is without one. */
  boxes?: Boxes
}

type Boxes = "all" | "no link" | "link"

/** The New activity dropdown: called to draw one trigger's, and `open` opens one from elsewhere, at a start time or none. */
export type NewActivity = ((key: string, startDay: number | null, trigger: React.ReactNode) => React.ReactNode) & {
  open: (key: string, startDay: number | null, at?: string, more?: OpenWith) => void
  /** Makes one from a name typed on a time, without opening it, so the next can be typed. "form" when it needs the whole form: a repeat, or a Maps link. */
  quick: (day: number, at: string, text: string) => Promise<"made" | "form" | "refused">
}

const asRepeat = (pattern: RepeatPattern): RepeatDays => ({ ...EVERY_DAY, ...pattern })

/**
 * The "New activity" dropdown (UI standard: the New button opens a dropdown,
 * not a window). The header's button and each column's "+" open the same
 * one, the "+" already set to its day and its next free time. A column's "+" on
 * the Board can open the Google Maps link box alone, for that same day and time
 * (Tyler, 27 Dec 2026: "two is the google link only"). The typed title
 * is kept when it's clicked away from, and the rest starts again from where it
 * was opened. A time or a repeat typed in the name fills the boxes under it.
 *
 * `onMade` hears where the new activity went, once it is open. `ownColumn` is
 * true when it stayed in the column whose "+" made it, which is already in view.
 */
export function useNewActivity(onMade?: (day: number | null, ownColumn: boolean) => void): NewActivity {
  const dayLabel = useDayLabel()
  const { page, repeats, refresh, openActivity } = useTrip()
  const plan = useDayPlan()
  const dated = page.trip.startDate !== null
  const today = todaysDay(page.trip)
  const [anchor, setAnchor] = React.useState<string | null>(null)
  // The day of the column whose "+" opened it; undefined from "+ Add".
  const [columnDay, setColumnDay] = React.useState<number | null | undefined>(undefined)
  const [title, setTitle] = React.useState("")
  // The words of the name that aren't to be read as a time or a repeat.
  const [kept, setKept] = React.useState<KeptWords>({})
  const [day, setDay] = React.useState<string>("1")
  const [typeId, setTypeId] = React.useState<string | null>(null)
  const [startTime, setStartTime] = React.useState("")
  const [length, setLength] = React.useState<number | null>(null)
  const [untilNext, setUntilNext] = React.useState(false)
  const [repeat, setRepeat] = React.useState<RepeatDays | null>(null)
  // The days a repeat about to be made would clash on. While it is set the dropdown asks about them.
  const [clash, setClash] = React.useState<(Clash & { stay: boolean }) | null>(null)
  const findClash = useFindClash()
  const [link, setLink] = React.useState("")
  const [boxes, setBoxes] = React.useState<Boxes>("all")
  const [invalid, setInvalid] = React.useState(false)
  const [run, busy] = useTripAction(getTravelErrorMessage)
  const nameBox = React.useRef<HTMLInputElement>(null)

  const onDay = day === IDEAS ? null : Number(day)
  // A repeat is looked at on the day it is added from.
  const plannedDay = onDay ?? 1
  const hours = plan.hoursOn(plannedDay)
  const next = onDay === null || !startTime ? null : nextAfter(minutesOf(startTime), plan.taken(onDay))
  const durationMinutes = untilNext && next ? next.start - minutesOf(startTime) : untilNext ? null : length
  const reading = (text: string, keep: KeptWords, on = plannedDay) => readName(text, { hours: plan.hoursOn(on), dated, kept: keep })
  const read = reading(title, kept)

  // What the boxes held before words in the name filled them, to go back to when those words go.
  const [before, setBefore] = React.useState<{ startTime: string; length: number | null; untilNext: boolean; repeat: RepeatDays | null }>({
    startTime: "",
    length: null,
    untilNext: false,
    repeat: null,
  })
  /** The name changed, or some of its words are to stay in it: the boxes follow what it says now. */
  function rename(text: string, keep: KeptWords = text.trim() ? kept : {}) {
    const now = reading(text, keep)
    setTitle(text)
    setKept(keep)
    setInvalid(false)
    if (now.time?.words !== read.time?.words) {
      if (!read.time) setBefore((was) => ({ ...was, startTime, length, untilNext }))
      setStartTime(now.time?.startTime ?? before.startTime)
      setLength(now.time?.durationMinutes ?? before.length)
      setUntilNext(now.time ? false : before.untilNext)
    }
    if (now.repeat?.words !== read.repeat?.words) {
      if (!read.repeat) setBefore((was) => ({ ...was, repeat }))
      setRepeat(now.repeat ? asRepeat(now.repeat.days) : before.repeat)
    }
  }

  /**
   * A Maps link that is all there is in Name goes to the link box, and Name is left empty (Travel polish 6, part
   * 22). A pasted one moves at once; a typed one when Name is left, since its first letters already read as a link.
   * A form without that box turns into the box.
   */
  function moveLink(text: string) {
    if (!isMapsLink(text)) return false
    if (boxes === "no link") setBoxes("link")
    setLink(text.trim())
    setTitle("")
    setInvalid(false)
    return true
  }

  /** The form empty again on the same day, on the next free time after the one just made (part 43). */
  function another() {
    const made = onDay === null ? null : takenSpan({ startTime: startTime || null, durationMinutes })
    const free = onDay === null ? null : made ? nextOrFirst([...plan.taken(onDay), made], hours, made.end) : plan.nextFree(onDay)
    setTitle("")
    setKept({})
    setLink("")
    setTypeId(null)
    setStartTime(clockOf(free))
    setLength(null)
    setUntilNext(false)
    setRepeat(null)
    nameBox.current?.focus()
  }

  /**
   * Makes a repeat (Travel features 9, part 11). One that clashes is asked about first, and `answer` is what was
   * picked. It opens on the day it was added from, or on the next day it is on.
   */
  async function createRepeat(name: string, from: string, picked: RepeatDays, stay: boolean, answer?: ClashDays) {
    const rule = newRule({ startTime: startTime || null, durationMinutes }, picked)
    const draft: Repeat = { ...NEW_REPEAT, id: "new", seriesId: "new", title: name || "New place", typeId, rule, photos: [], days: [] }
    const found = answer ? null : findClash(draft)
    if (found) {
      setClash({ ...found, stay })
      return
    }
    let made: { id: string; missing?: string[]; failed?: string } | null = null
    await run(async () => {
      const input = { tripId: page.trip.id, title: name, typeId, rule, days: answer }
      made = await (from ? makeRepeatFromLink({ ...input, link: from }) : makeRepeat(input))
      await refresh()
    })
    const done = made as { id: string; missing?: string[]; failed?: string } | null
    if (!done) return
    setClash(null)
    if (stay) another()
    else {
      setAnchor(null)
      setTitle("")
      const skipped = new Set(answer?.filter((each) => each.skip).map((each) => each.day))
      const on = planRepeats([draft], repeats.facts).get("new")!.runs.filter((each) => !skipped.has(each.day))
      const wanted = typeof columnDay === "number" ? columnDay : (today ?? 1)
      const first = on.find((each) => each.day >= wanted) ?? on[0]
      await openActivity(first ? runId(done.id, first.day, first.slot) : done.id)
      if (first) onMade?.(first.day, first.day === columnDay)
      // So many times a week is on no day yet: it waits in Ideas to be put on one.
      else if (rule.kind === "weekly") onMade?.(null, columnDay === null)
    }
    const line = done.failed ?? missingLine(done.missing ?? [], name !== "")
    if (line) showErrorToast(line)
  }

  async function create(stay = false) {
    const linkOnly = boxes === "link"
    // Enter in Name, with the link still there.
    const inName = !linkOnly && moveLink(title)
    // The box alone has no name to see, so one typed before in the form isn't used.
    const name = inName || linkOnly ? "" : read.title
    const from = inName ? title.trim() : link.trim()
    // With a Maps link the name comes from Google, so it may be left empty.
    if (!name && !from) {
      setInvalid(true)
      showErrorToast(linkOnly ? "Paste a Google Maps link." : boxes === "all" ? "Give the activity a name, or paste a Google Maps link." : "Give the activity a name.")
      return
    }
    if (repeat) {
      await createRepeat(name, from, repeat, stay)
      return
    }
    let id = ""
    let filled: { missing: string[]; failed?: string } | null = null
    const input = { tripId: page.trip.id, day: onDay, title: name, typeId, startTime: startTime || null, durationMinutes }
    await run(async () => {
      if (from) {
        // Filled from the link on the server. One already on the trip makes no card and says where it is.
        const result = await makeActivityFromLink({ ...input, link: from })
        filled = result
        id = result.id
      } else id = (await makeActivity(input)).id
      await refresh()
    })
    // Made, even when the link couldn't be read: it closes and opens, and the error toast says why.
    if (!id) return
    const made = filled as { missing: string[]; failed?: string } | null
    if (stay) another()
    else {
      setAnchor(null)
      setTitle("")
      // The error is said once the activity is open: a change of address clears an error toast.
      await openActivity(id)
      onMade?.(onDay, onDay === columnDay)
    }
    const line = made?.failed ? getTravelErrorMessage(new Error(made.failed)) : missingLine(made?.missing ?? [], name !== "")
    if (line) showErrorToast(line)
  }

  async function quick(on: number, at: string, text: string): Promise<"made" | "form" | "refused"> {
    const { title: name, time, repeat: repeats } = reading(text, {}, on)
    if (repeats || isMapsLink(text)) return "form"
    if (!name) {
      showErrorToast("Give the activity a name.")
      return "refused"
    }
    let id = ""
    await run(async () => {
      id = (
        await makeActivity({ tripId: page.trip.id, day: on, title: name, typeId: null, startTime: time?.startTime ?? at, durationMinutes: time?.durationMinutes ?? null })
      ).id
      await refresh()
    })
    return id ? "made" : "refused"
  }

  /**
   * Opens one trigger's dropdown, set to the column it was opened from, with only the typed name kept; null is
   * Ideas. `at` is the start time of the time that was clicked. A column's "+" starts on the day's next free time.
   */
  function openFor(key: string, startDay: number | null, at?: string, more: OpenWith = {}) {
    const text = more.title ?? (more.boxes === "link" ? "" : title)
    const now = reading(text, {}, startDay ?? 1)
    const free = at === undefined && startDay !== null && key !== FROM_HEADER ? clockOf(plan.nextFree(startDay)) : (at ?? "")
    const picked = more.repeat ? EVERY_DAY : null
    const long = more.durationMinutes ?? null
    setBefore({ startTime: free, length: long, untilNext: false, repeat: picked })
    setAnchor(key)
    setColumnDay(key === FROM_HEADER ? undefined : startDay)
    setDay(startDay === null ? IDEAS : String(startDay))
    setTitle(text)
    setKept({})
    setStartTime(now.time?.startTime ?? free)
    setLength(now.time?.durationMinutes ?? long)
    setUntilNext(false)
    setRepeat(now.repeat ? asRepeat(now.repeat.days) : picked)
    setClash(null)
    setTypeId(null)
    setLink("")
    setBoxes(more.boxes ?? "all")
    setInvalid(false)
  }

  /** A ready-made repeat fills the form (part 48). A name already typed stays. */
  function startFrom(start: RepeatStart) {
    const type = page.types.find((each) => each.builtin === start.builtin && start.builtin)
    if (!title.trim()) setTitle(start.name)
    setStartTime(startWithin(start, plan.taken(plannedDay), hours) ?? "")
    setLength(start.durationMinutes)
    setUntilNext(false)
    setRepeat(asRepeat(startPattern(start, dated)))
    if (type) setTypeId(type.id)
  }

  /** One trigger's dropdown. `startDay` is the column it was opened from; null is Ideas. */
  function render(key: string, startDay: number | null, trigger: React.ReactNode) {
    const idBase = `new-activity-${key}`
    const overlap = onDay === null || !startTime ? null : overlapLine(takenSpan({ startTime, durationMinutes }), plan.taken(onDay))
    const linkBox = (
      <div className="grid gap-2">
        <Label htmlFor={`${idBase}-link`}>Google Maps link</Label>
        <Input
          id={`${idBase}-link`}
          type="url"
          inputMode="url"
          autoFocus={boxes === "link"}
          value={link}
          maxLength={2000}
          placeholder="Paste to fill everything in"
          aria-invalid={(boxes === "link" && invalid) || undefined}
          onChange={(event) => {
            setLink(event.target.value)
            setInvalid(false)
          }}
        />
        {busy && link.trim() ? (
          <p role="status" className="text-xs text-muted-foreground">
            Reading the Maps link. This takes a few seconds.
          </p>
        ) : null}
      </div>
    )
    return (
      <NewRecordDropdown
        label={boxes === "link" ? "New activity from a Google Maps link" : "New activity"}
        open={anchor === key}
        onOpenChange={(open) => (open ? openFor(key, startDay) : setAnchor(null))}
        submitLabel="Create activity"
        choices={
          clash && repeat ? (
            <div className="grid gap-3 p-1.5 text-sm">
              <div className="grid gap-1">
                <p className="font-medium break-words">{clash.title}</p>
                <p role="status" className="text-muted-foreground">{clashLine(clash)}</p>
              </div>
              <ClashChoices clash={clash} busy={busy} onPick={(days) => void createRepeat(read.title, link.trim(), repeat, clash.stay, days)} />
              <Button type="button" variant="ghost" disabled={busy} onClick={() => setClash(null)}>
                Back
              </Button>
            </div>
          ) : undefined
        }
        busy={busy}
        onSubmit={() => void create()}
        trigger={trigger}
      >
        {boxes === "link" ? (
          linkBox
        ) : (
          <>
            {/* On a short screen the fields scroll, and Create activity stays in view. The 5rem is that button, its gap and the padding. */}
            <ScrollArea className="-mx-1" viewportClassName="max-h-[max(10rem,calc(var(--radix-popover-content-available-height)-5rem))]">
              <div className="grid grid-cols-[minmax(0,1fr)] gap-4 p-1">
                <div className="grid gap-2">
                  <Label htmlFor={`${idBase}-title`}>Name</Label>
                  <Input
                    id={`${idBase}-title`}
                    ref={nameBox}
                    autoFocus
                    value={title}
                    maxLength={200}
                    placeholder="Senso-ji temple"
                    aria-invalid={invalid || undefined}
                    onChange={(event) => rename(event.target.value)}
                    // Read off the clipboard, since Name cuts at 200 letters and Google's long links run past that.
                    onPaste={(event) => {
                      const { value, selectionStart, selectionEnd } = event.currentTarget
                      const pasted = event.clipboardData.getData("text")
                      const whole = value.slice(0, selectionStart ?? value.length) + pasted + value.slice(selectionEnd ?? value.length)
                      if (moveLink(whole)) event.preventDefault()
                    }}
                    // Not where the form would change shape under a click on its button, which reads the link in Name itself.
                    onBlur={() => (boxes === "all" ? moveLink(title) : undefined)}
                  />
                  <UsedWords
                    words={[
                      read.time ? { key: "time", text: read.time.words } : null,
                      read.repeat ? { key: "repeat", text: read.repeat.words } : null,
                    ]}
                    onKeep={(key) => {
                      rename(title, { ...kept, [key]: true })
                      nameBox.current?.focus()
                    }}
                  />
                </div>
                {boxes === "all" ? linkBox : null}
                {/* A line each: side by side, a date such as "Day 2 · Sat 19 Dec" ran into the time (Tyler, 19 Dec 2026). */}
                {/* A repeat has a first and last day in its place. */}
                {repeat ? null : (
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
                )}
                <div className="grid gap-2">
                  <StartTimeField
                    id={`${idBase}-time`}
                    value={startTime}
                    times={plan.times(repeat ? plannedDay : onDay)}
                    hours={hours}
                    onChange={setStartTime}
                  />
                  {/* A repeat that clashes is asked about, day by day, as it is made. */}
                  {overlap && !repeat ? (
                    <p role="status" className="text-xs text-destructive">
                      {overlap}
                    </p>
                  ) : null}
                </div>
                <div className="grid grid-cols-2 gap-3 *:min-w-0">
                  <LengthField
                    id={`${idBase}-length`}
                    value={durationMinutes}
                    until={next ? formatTime(timeOfMinutes(next.start)) : null}
                    untilNext={untilNext}
                    onChange={(minutes, toNext) => {
                      setLength(minutes)
                      setUntilNext(toNext)
                    }}
                  />
                  <div className="grid content-start gap-2">
                    <Label htmlFor={`${idBase}-type`}>Type</Label>
                    <ActivityTypeSelect id={`${idBase}-type`} types={page.types} value={typeId} onChange={setTypeId} />
                  </div>
                </div>
                <RepeatFields
                  id={idBase}
                  optional
                  value={repeat}
                  onChange={setRepeat}
                  trip={page.trip}
                  startDay={day === IDEAS ? 1 : Number(day)}
                />
                {repeat ? null : (
                  <div role="group" aria-label="Ready-made repeats" className="-mt-2 flex flex-wrap gap-1">
                    {REPEAT_STARTS.map((start) => (
                      <Button key={start.name} type="button" variant="outline" size="xs" onClick={() => startFrom(start)}>
                        {start.name}
                      </Button>
                    ))}
                  </div>
                )}
              </div>
            </ScrollArea>
            {/* A line with no height: the frame draws its own Create activity on the next one, 1rem down, and this is beside it. */}
            <div className="relative z-10 h-0">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className={cn("absolute top-4 -left-2 h-8 px-2", busy && "invisible")}
                onClick={() => void create(true)}
              >
                Create and add another
              </Button>
            </div>
          </>
        )}
      </NewRecordDropdown>
    )
  }

  // `open` opens a dropdown from somewhere other than its own trigger, such as "+ Add" → New activity.
  return Object.assign(render, { open: openFor, quick })
}
