import * as React from "react"

import { Button } from "@/components/ui/button"
import { changeInPlaces, changeOnTrips } from "@/lib/api/travel/saved-places"
import { changedName, onTripsQuestion, type SavedCopy, type TripCopies } from "@/lib/travel/place-copies"

/**
 * The question after a detail of a place kept twice was changed (Travel
 * features 11, part 29): on a trip and in Places. It stands at the top of the
 * right panel until it is answered, another place opens, or a second change
 * asks its own.
 */
function CopyQuestion({ words, busy, onChange, onLeave }: { words: string; busy: boolean; onChange: () => void; onLeave: () => void }) {
  return (
    <div role="status" className="grid gap-2 rounded-lg border bg-muted/50 p-3 text-sm">
      <p>{words}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" disabled={busy} onClick={onChange}>
          Change it too
        </Button>
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={onLeave}>
          Only here
        </Button>
      </div>
    </div>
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
  return <AskedContext.Provider value={value}>{children}</AskedContext.Provider>
}

export const useAskToCopy = () => React.useContext(AskedContext).ask

/** On a trip's activity: "Phone changed on this trip. Change it in Places too?" */
export function InPlacesQuestion({ activityId, run, busy }: { activityId: string; run: (change: () => Promise<unknown>) => Promise<boolean>; busy: boolean }) {
  const { asked, done } = React.useContext(AskedContext)
  if (asked?.activityId !== activityId) return null
  return (
    <CopyQuestion
      words={`${changedName(asked.copy.fields)} changed on this trip. Change it in Places too?`}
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
      words={`${changedName(found.fields)} changed in Places. ${onTripsQuestion(found)}`}
      busy={busy}
      onLeave={() => onDone(false)}
      onChange={async () => {
        if (await run(() => changeOnTrips(savedPlaceId, found))) onDone(true)
      }}
    />
  )
}
