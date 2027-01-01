import * as React from "react"

import { DropdownAt, QuestionView } from "@/components/shared/dropdown-view"
import type { DropdownSpot, ShownView } from "@/components/shared/use-dropdown-at"
import { changeInPlaces, changeOnTrips } from "@/lib/api/travel/saved-places"
import { useEffectBeforePaint } from "@/lib/hooks/use-effect-before-paint"
import { lastClickSpot } from "@/lib/last-click"
import { changedName, onTripsQuestion, type CopiedField, type SavedCopy, type TripCopies } from "@/lib/travel/place-copies"

/** What the open question is about, so a line's own box gives way to it. */
const AskedFields = React.createContext<readonly CopiedField[] | null>(null)
export const AskedFieldsProvider = AskedFields.Provider
export const useAskedFields = () => React.useContext(AskedFields)

/** Stands after the name in a record's header, for a question about the name to hang from. */
export const NameSpot = () => <span aria-hidden data-copied-field="title" className="h-5 w-0" />

/** The line that was changed. One that isn't drawn, such as on a phone's Board, leaves it to hang from the last click. */
function spotOf(fields: readonly CopiedField[]): DropdownSpot {
  const line = fields
    .flatMap((field) => [...document.querySelectorAll(`[data-copied-field="${field}"]`)])
    .find((each) => each.getBoundingClientRect().height > 0)
  return line ?? lastClickSpot()
}

/**
 * The question after a detail of a place kept twice was changed (Travel
 * features 11, part 29): on a trip and in Places. It drops from the line that
 * was changed (Travel trips 4, part 5), and a click anywhere else answers
 * "Only here".
 */
function CopyQuestion({
  fields,
  question,
  where,
  busy,
  rowId,
  onChange,
  onLeave,
}: {
  fields: readonly CopiedField[]
  question: string
  where: string
  /** The place's row in a table, when the change was made there and not in its panel. */
  rowId?: string
  busy: boolean
  onChange: () => void
  onLeave: () => void
}) {
  const viewRef = React.useRef<ShownView | null>(null)
  const [spot, setSpot] = React.useState<DropdownSpot | null>(null)
  const [opensAt] = React.useState(fields)
  useEffectBeforePaint(
    () => setSpot(rowId === undefined ? spotOf(opensAt) : (document.querySelector(`[data-hold="${CSS.escape(rowId)}"]`)?.closest("tr") ?? lastClickSpot())),
    [opensAt, rowId]
  )
  if (!spot) return null
  return (
    <DropdownAt spot={spot} viewRef={viewRef} label={question} onClose={onLeave}>
      <QuestionView
        back={false}
        title={question}
        description={`${changedName(fields)} changed ${where}.`}
        confirmLabel="Change it too"
        cancelLabel="Only here"
        destructive={false}
        busy={busy}
        onLeave={onLeave}
        onConfirm={onChange}
      />
    </DropdownAt>
  )
}

type AskedOf = { activityId: string; copy: SavedCopy }
type Asking = {
  asked: AskedOf | null
  /** What a save answered with. Null, or nothing, changes no question. */
  ask: (activityId: string, copy: SavedCopy | null | undefined) => void
  done: () => void
}

const AskedContext = React.createContext<Asking>({ asked: null, ask: () => {}, done: () => {} })

/** Holds the trip page's question: a name changed on the Board asks in the panel, as one changed there does. */
export function CopyQuestions({ openId, children }: { openId: string | undefined; children: React.ReactNode }) {
  const [asked, setAsked] = React.useState<AskedOf | null>(null)
  const [wasOpen, setWasOpen] = React.useState(openId)
  if (wasOpen !== openId) {
    setWasOpen(openId)
    if (asked && asked.activityId !== openId) setAsked(null)
  }
  // The same function from one question to the next, since every save holds it.
  const ask = React.useCallback<Asking["ask"]>((activityId, copy) => {
    if (copy) setAsked(copy.fields.length ? { activityId, copy } : null)
  }, [])
  const done = React.useCallback(() => setAsked(null), [])
  const value = React.useMemo<Asking>(() => ({ asked, ask, done }), [ask, asked, done])
  return (
    <AskedContext.Provider value={value}>
      <AskedFieldsProvider value={asked?.copy.fields ?? null}>{children}</AskedFieldsProvider>
    </AskedContext.Provider>
  )
}

export const useAskToCopy = () => React.useContext(AskedContext).ask

/** On a trip's activity: "Phone changed on this trip. Change it in Places too?" */
export function InPlacesQuestion({ activityId, run, busy }: { activityId: string; run: (change: () => Promise<unknown>) => Promise<boolean>; busy: boolean }) {
  const { asked, done } = React.useContext(AskedContext)
  if (asked?.activityId !== activityId) return null
  return (
    <CopyQuestion
      key={asked.copy.fields.join()}
      fields={asked.copy.fields}
      question="Change it in Places too?"
      where="on this trip"
      busy={busy}
      onLeave={done}
      onChange={async () => {
        if (await run(() => changeInPlaces(activityId, asked.copy))) done()
      }}
    />
  )
}

/** On a saved place: "Change it on Japan, 6 days too?" */
export function OnTripsQuestion({
  savedPlaceId,
  found,
  run,
  busy,
  onDone,
}: {
  savedPlaceId: string
  found: TripCopies
  run: (change: () => Promise<unknown>) => Promise<boolean>
  busy: boolean
  /** `changed` once the trips have it. */
  onDone: (changed: boolean) => void
}) {
  return (
    <CopyQuestion
      key={found.fields.join()}
      fields={found.fields}
      question={onTripsQuestion(found)}
      where="in Places"
      busy={busy}
      onLeave={() => onDone(false)}
      onChange={async () => {
        if (await run(() => changeOnTrips(savedPlaceId, found))) onDone(true)
      }}
    />
  )
}

/** A question about a place changed in its row: on his trips, or in Places. */
export type AskedInRow = { rowId: string } & ({ found: TripCopies } | { activityId: string; copy: SavedCopy })

/** Either question, dropped from the row that was changed (Travel trips 4, part 9). */
export function RowCopyQuestion({
  asked,
  run,
  busy,
  onDone,
}: {
  asked: AskedInRow
  run: (change: () => Promise<unknown>) => Promise<boolean>
  busy: boolean
  /** `changed` once the other side has it. */
  onDone: (changed: boolean) => void
}) {
  const onTrips = "found" in asked
  const fields = onTrips ? asked.found.fields : asked.copy.fields
  return (
    <CopyQuestion
      key={`${asked.rowId} ${fields.join()}`}
      rowId={asked.rowId}
      fields={fields}
      question={onTrips ? onTripsQuestion(asked.found) : "Change it in Places too?"}
      where={onTrips ? "in Places" : "on the trip"}
      busy={busy}
      onLeave={() => onDone(false)}
      onChange={async () => {
        if (await run(() => (onTrips ? changeOnTrips(asked.rowId, asked.found) : changeInPlaces(asked.activityId, asked.copy)))) onDone(true)
      }}
    />
  )
}
