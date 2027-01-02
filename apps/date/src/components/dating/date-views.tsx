import * as React from "react"
import { Loader2Icon } from "lucide-react"

import { BoxProblem } from "@/components/shared/box-problem"
import { CharacterCount, isNearlyFull } from "@/components/shared/character-count"
import { DropdownView, QuestionView } from "@/components/shared/dropdown-view"
import { FormButtons } from "@/components/shared/clicked-dropdown"
import type { ActionView } from "@/components/shared/record-footer"
import { Button } from "@/components/ui/button"
import { DatePicker } from "@/components/ui/date-picker"
import { ErrorRow } from "@/components/ui/error-row"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
import { Textarea } from "@/components/ui/textarea"
import { saveDateOutcome, saveDatePlan } from "@/lib/api/dating/chats"
import { loadDatingMatch, type MatchDetail } from "@/lib/api/dating/dashboard"
import { mapLink, placeParts } from "@/lib/dating/chat-words"
import { datingErrorMessage } from "@/lib/dating/errors"
import { DATE_OUTCOME_WORDS, DATE_OUTCOMES, type DateOutcome } from "@/lib/dating/options"
import { useLoad } from "@/lib/hooks/use-load"
import { useNeededBoxes } from "@/lib/hooks/use-needed-boxes"
import { showErrorToast } from "@/lib/toast/error-toast"

import { OutLink } from "./out-link"
import { TimePick } from "./time-pick"
import { useDating } from "./use-dating"
import { useKeptWords } from "./use-kept-words"
import { dateTimeWords, dayKey, passedDateWords, planDateWords, SAMPLE_LINE } from "./words"

/**
 * The two things a lead's date asks, each a view in the dropdown of whatever
 * was clicked: the day, time and place, and how it went. From the list their
 * chat is read first.
 */

const PLACE_MAX = 300
const MAP_MAX = 500
const NOTE_MAX = 1_000

type DateView = ActionView & {
  /** What the member calls them. */
  name: string
  matchId: string
  /** Their chat, where it is open already. */
  match?: MatchDetail
}

/** Reads their chat first, where it isn't at hand. */
function WithMatch({ match: open, children, title, ...dropdown }: DateView & { title: string; children: (match: MatchDetail) => React.ReactNode }) {
  const { data, error, retry } = useLoad(async () => open ?? (await loadDatingMatch(dropdown.matchId)), datingErrorMessage, { seed: open })
  if (data) return children(data)
  return (
    <DropdownView title={title} back={dropdown.back} onLeave={dropdown.onLeave}>
      {error ? <ErrorRow message={error} onRetry={retry} /> : <LoadingRow label={`Reading ${dropdown.name}'s chat`} />}
    </DropdownView>
  )
}

/** A day as the calendar here has it. `new Date("2099-01-08")` is midnight in London, still the 7th in Toronto. */
function localDay(day: string): Date {
  const [year, month, date] = day.split("-").map(Number)
  return new Date(year, month - 1, date)
}

function timeOf(at: Date | null): string {
  if (!at) return "19:00"
  return `${String(at.getHours()).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")}`
}

/** What the form opens with: the time they picked, or else the one that is set. A day that came and went is no answer any more, and after a date the next one starts empty. */
function openingPlan({ datePick, dateAt, datePlace, dateMap, dateOutcome }: MatchDetail): { day: Date | undefined; time: string; place: string; map: string } {
  if (dateOutcome) return { day: undefined, time: timeOf(null), place: "", map: "" }
  if (!datePick || datePick.day < dayKey(new Date())) return { day: dateAt ?? undefined, time: timeOf(dateAt), place: datePlace, map: dateMap }
  const place = datePick.place || datePlace
  return { day: localDay(datePick.day), time: datePick.time, place, map: place === datePlace ? dateMap : "" }
}

/**
 * The date's day, time and place. The AI never sets these (Tyler's rule, 17
 * Oct 2026: a firm time and place wait for him), so the line they said yes
 * with stands at the top. When they picked a time, that line is the one that
 * says so, and the form opens with their day, the time and the place filled in
 * (Tyler, 25 Dec 2026: "Answer fills the date"). Nothing is set until it is
 * saved. Opened from the lead's Status with no yes in the chat, saving it is
 * the member's word that they said yes.
 */
export function DatePlanView({ onSaved, ...props }: DateView & { /** The day that was set, which the month turns to. */ onSaved?: (day: Date) => void }) {
  return (
    <WithMatch {...props} title={`Your date with ${props.name}`}>
      {(match) => <PlanForm {...props} match={match} onSaved={onSaved} />}
    </WithMatch>
  )
}

function PlanForm({ name, match, back, onLeave, onClose, onSaved }: DateView & { match: MatchDetail; onSaved?: (day: Date) => void }) {
  const { data, busy, fetchIt, reload } = useDating()
  const [opened] = React.useState(() => openingPlan(match))
  const [day, setDay] = React.useState(opened.day)
  const [time, setTime] = React.useState(opened.time)
  const [place, setPlace] = React.useState(opened.place)
  const [map, setMap] = React.useState(opened.map)
  const [clearing, setClearing] = React.useState(false)
  const id = React.useId()
  const working = busy === "plan"
  /** A yes stands: the chat has one, and it is not for a date that is over. */
  const saidYes = Boolean(match.dateAcceptedAt) && !match.dateOutcome
  const set = saidYes ? match.dateAt : null
  const pick = saidYes && match.datePick && match.datePick.day >= dayKey(new Date()) ? match.datePick : null
  const link = map.trim() || (place.trim() ? mapLink(place) : "")
  const dirty = day?.toDateString() !== opened.day?.toDateString() || time !== opened.time || place !== opened.place || map !== opened.map
  const dayId = `${id}-day`
  const mapId = `${id}-map`
  const needed = useNeededBoxes({
    [dayId]: day ? undefined : "Pick the day of the date.",
    [mapId]: map.trim() && !/^https:\/\/\S+$/.test(map.trim()) ? "The map link has to start with https://. Leave it empty and Date makes one from the place." : undefined,
  })

  /** Another place has another spot on the map, so a link typed for the last one goes. */
  const pickPlace = (next: string) => {
    setPlace(next)
    if (next !== place) setMap("")
  }
  /** The day and time as picked, or null with no day. */
  const pickedAt = (): Date | null => {
    if (!day) return null
    const [hours, minutes] = time.split(":").map(Number)
    const at = new Date(day)
    at.setHours(hours, minutes, 0, 0)
    return at
  }
  const passed = passedDateWords(pickedAt(), new Date())
  const notFree = day && data.daysOff.includes(dayKey(day)) ? "You marked this day not free." : ""

  const save = async (at: Date | null) => {
    if (match.sample) return onClose()
    const saved = await fetchIt("plan", () => saveDatePlan(match.id, at, at ? place : "", at ? map.trim() : "", !saidYes))
    if (!saved) return setClearing(false)
    if (saved.googleWords.startsWith("Saved in Date, but")) showErrorToast(saved.googleWords)
    await reload().catch(() => {})
    if (at) onSaved?.(at)
    onClose()
  }

  if (clearing) {
    return (
      <QuestionView
        title="Delete the time?"
        description={
          match.sample
            ? SAMPLE_LINE
            : `${set ? dateTimeWords(set) : "The time"}${match.datePlace ? ` at ${match.datePlace}` : ""} is taken off your date with ${name}.${match.inGoogleCalendar ? " Its event in your Google Calendar is deleted too." : ""}`
        }
        confirmLabel="Delete the time"
        busy={working}
        onLeave={() => setClearing(false)}
        onConfirm={() => void save(null)}
      />
    )
  }

  const theirLine = match.otherDay ?? (match.dateAcceptedLine || "")
  return (
    <DropdownView
      title={`Your date with ${name}`}
      tip="Only you set the day, time and place. Date never agrees them for you. It shows on the month under Dates, and in Google Calendar when that is connected."
      back={back}
      dirty={dirty}
      busy={working}
      onLeave={onLeave}
      onSubmit={() => !needed.refused() && void save(pickedAt())}
      footer={
        <>
          {set ? (
            <Button type="button" variant="destructive" size="sm" className="mr-auto" disabled={working} onClick={() => setClearing(true)}>
              Delete the time
            </Button>
          ) : null}
          <FormButtons submitLabel={set ? "Save changes" : planDateWords(data.calendarConnected)} busy={working} onCancel={onLeave} />
        </>
      }
    >
      {match.sample ? <p className="text-sm text-muted-foreground">{SAMPLE_LINE}</p> : null}
      {pick ? (
        <p className="text-sm leading-relaxed wrap-anywhere">
          {name} picked a time: &ldquo;{pick.line}&rdquo; <span className="text-muted-foreground">It is filled in below.</span>
        </p>
      ) : saidYes && theirLine ? (
        // Their own words, to read the evening off.
        <p className="text-sm leading-relaxed wrap-anywhere">
          {name} {match.otherDay ? "wants another day" : "said yes"}: &ldquo;{theirLine}&rdquo;
        </p>
      ) : saidYes ? null : (
        <p className="text-sm text-muted-foreground">{match.askedOut ? `${name} asked you out. Saving this says yes.` : `Saving this says ${name} said yes to a date.`}</p>
      )}
      <div className="grid grid-cols-2 gap-3">
        <div className="grid content-start gap-2">
          <Label htmlFor={dayId}>Day</Label>
          <DatePicker id={dayId} value={day} {...needed.mark(dayId)} onChange={setDay} />
          <BoxProblem id={dayId} words={needed.words(dayId)} />
        </div>
        <div className="grid content-start gap-2">
          <Label htmlFor={`${id}-time`}>Time</Label>
          <TimePick id={`${id}-time`} value={time} onPick={setTime} />
        </div>
        <p className="col-span-2 text-sm text-muted-foreground empty:hidden" aria-live="polite">
          {[passed, notFree].filter(Boolean).join(" ")}
        </p>
      </div>
      <div className="grid gap-2">
        <span className="flex items-center justify-between gap-2">
          <Label htmlFor={`${id}-place`}>Place</Label>
          {isNearlyFull(place, PLACE_MAX) ? <CharacterCount value={place} max={PLACE_MAX} /> : null}
        </span>
        <Input id={`${id}-place`} value={place} maxLength={PLACE_MAX} placeholder="Bar Raval, College St" onChange={(event) => pickPlace(event.target.value)} />
        {data.usualPlaces.length ? (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Your usual places">
            {data.usualPlaces
              .map((typed) => placeParts(typed).name)
              .map((usual) => (
                <Button
                  key={usual}
                  type="button"
                  variant={usual === place ? "secondary" : "outline"}
                  size="xs"
                  aria-pressed={usual === place}
                  // A long address wraps in its button rather than pushing the box sideways.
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
        <Input id={mapId} type="url" value={map} maxLength={MAP_MAX} placeholder="Made from the place when empty" {...needed.mark(mapId)} onChange={(event) => setMap(event.target.value)} />
        <BoxProblem id={mapId} words={needed.words(mapId)} />
        {link ? (
          <OutLink href={link} className="justify-self-start text-sm">
            Open the map to check the spot
          </OutLink>
        ) : null}
      </div>
    </DropdownView>
  )
}

/** "How did it go?": the note to remember, and a button for each answer. Kept half typed until it is answered. */
function useOutcome(match: MatchDetail, onSaved?: () => void) {
  const { busy, fetchIt, reload } = useDating()
  const noteId = React.useId()
  const [note, setNote] = useKeptWords(`date-unsent-note:${match.id}`, match.dateNote)
  const answer = async (outcome: DateOutcome) => {
    const saved = await fetchIt(`outcome:${outcome}`, () => saveDateOutcome(match.id, outcome, note))
    if (!saved) return
    setNote(null)
    if (saved.googleWords) showErrorToast(saved.googleWords)
    await reload().catch(() => {})
    onSaved?.()
  }
  return {
    field: (
      <div className="grid gap-1.5">
        <span className="flex items-center justify-between gap-2">
          <Label htmlFor={noteId}>Anything to remember?</Label>
          {isNearlyFull(note, NOTE_MAX) ? <CharacterCount value={note} max={NOTE_MAX} /> : null}
        </span>
        <Textarea id={noteId} value={note} rows={1} maxLength={NOTE_MAX} placeholder="Sister is getting married in May." onChange={(event) => setNote(event.target.value)} />
      </div>
    ),
    answers: DATE_OUTCOMES.map((outcome) => (
      <Button
        key={outcome}
        type="button"
        variant={outcome === match.dateOutcome ? "secondary" : "outline"}
        size="sm"
        aria-pressed={outcome === match.dateOutcome}
        disabled={busy === `outcome:${outcome}`}
        onClick={() => void answer(outcome)}
      >
        {busy === `outcome:${outcome}` ? <Loader2Icon className="animate-spin" /> : null}
        {DATE_OUTCOME_WORDS[outcome]}
      </Button>
    )),
  }
}

/** "How did it go?" in the lead's own card, asked three hours after the date: what to remember, then the answers. */
export function OutcomeForm({ match, onSaved }: { match: MatchDetail; onSaved?: () => void }) {
  const { field, answers } = useOutcome(match, onSaved)
  return (
    <div className="grid gap-3">
      {field}
      <div className="flex flex-wrap gap-2" role="group" aria-label="How did it go?">
        {answers}
      </div>
    </div>
  )
}

/** The same in a dropdown, from Change or the lead's Status. The answers are its footer. */
function OutcomeAsked({ match, title, back, onLeave, onClose }: ActionView & { match: MatchDetail; title: string }) {
  const { field, answers } = useOutcome(match, onClose)
  return (
    <DropdownView
      title={title}
      back={back}
      onLeave={onLeave}
      footer={
        <div className="contents" role="group" aria-label="How did it go?">
          {answers}
        </div>
      }
    >
      {field}
    </DropdownView>
  )
}

export function OutcomeView(props: DateView) {
  const title = `How did it go with ${props.name}?`
  return (
    <WithMatch {...props} title={title}>
      {(match) => <OutcomeAsked match={match} title={title} back={props.back} onLeave={props.onLeave} onClose={props.onClose} />}
    </WithMatch>
  )
}
