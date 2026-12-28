import * as React from "react"

import type { Activity, TripPage } from "@/lib/api/travel/trips"
import { readTypeColor, type ActivityType } from "@/lib/travel/activity-types"
import type { LandOn } from "@/lib/travel/landing"
import { openOnDay, planTrip, type TripRepeats } from "@/lib/travel/repeat-cards"
import type { Repeat } from "@/lib/travel/repeats"
import type { TripWeather } from "@/lib/travel/weather"

/**
 * The trip page's data and the few things every panel does with it: reload
 * after a change, and open an activity in the right panel. One context, so
 * each card and field doesn't need them handed down through every layer.
 */
export type TripContextValue = {
  page: TripPage
  typesById: ReadonlyMap<string, ActivityType>
  /** Reloads the trip after a change was saved. */
  refresh: () => Promise<void>
  /** Settles once it is open. Takes an activity's id, a repeat's, or a repeat's on one day (`runId`). */
  openActivity: (activityId: string) => void | Promise<void>
  /** The open activity, or the open repeat on its day. */
  openActivityId: string | undefined
  /** What Board, List and Calendar open on. Only the trip page has them, so the Trips dashboard leaves it out. */
  landOn?: LandOn
  /** No signal: the page is the kept copy, and every change is off (Travel features part 10). */
  readOnly: boolean
  /** Each day's forecast, what far-off days are usually like, and holidays, loaded once for both panels. */
  weather: TripWeather
  /** Shows a trip note in the left panel, or the description when null (from the Photos tab, Travel features 3 part 6, and the Notes block). */
  openTripNote: (noteId: string | null, options?: { fresh?: boolean }) => void
  /** The last note asked for, and when, so asking again for the same one still opens it. `fresh` is one just made. */
  noteRequest: { noteId: string | null; at: number; fresh?: boolean } | null
  /**
   * The Budget block's lines pressed (Travel features 6, part 14): the cards
   * a type's amount adds up, or a day on the board. Only the trip page has a
   * board to show them on, so the Trips dashboard leaves it out.
   */
  showCosts?: ShowCosts
}

export type ShowCosts = {
  /** A type's id, or null for Other, which holds the cards with no type too. */
  type: (typeId: string | null) => void
  day: (day: number) => void
}

/** What the trip's repeats put on each day (Travel features 9, stage 2). */
type WithRepeats = TripContextValue & { repeats: TripRepeats }

const TripContext = React.createContext<WithRepeats | null>(null)

/**
 * Works out what the repeats put on each day once, for every panel. A repeat opened from somewhere that isn't one of its
 * days, such as Trip settings, opens on the nearest day it runs.
 */
export function TripProvider({ value, children }: { value: TripContextValue; children: React.ReactNode }) {
  const { page, weather, openActivity: open } = value
  const repeats = React.useMemo(() => planTrip(page, weather), [page, weather])
  const latest = React.useRef(repeats)
  React.useEffect(() => {
    latest.current = repeats
  }, [repeats])
  const openActivity = React.useCallback((id: string) => open(openOnDay(latest.current, id)), [open])
  const whole = React.useMemo<WithRepeats>(() => ({ ...value, openActivity, repeats }), [openActivity, repeats, value])
  return <TripContext.Provider value={whole}>{children}</TripContext.Provider>
}

export function useTrip() {
  const value = React.useContext(TripContext)
  if (!value) throw new Error("useTrip is used outside the trip page.")
  return value
}

/** The type a card is drawn with: its own, in the repeat's colour when that was given one (Travel features 9, part 132). */
export function typeOf(activity: Pick<Activity, "typeId"> & { repeat?: Pick<Repeat, "color"> }, typesById: ReadonlyMap<string, ActivityType>) {
  const type = activity.typeId ? (typesById.get(activity.typeId) ?? null) : null
  const color = activity.repeat?.color
  return color ? { ...(type ?? UNTYPED), color: readTypeColor(color) } : type
}

const UNTYPED: ActivityType = { id: "", name: "No type", icon: "map-pin", color: "slate", builtin: null, position: 0 }

// The activity a person just clicked open, so its notes take the cursor
// (task "Misc": "Have the label write something and flashing bar on card
// open"). One opened by itself on arrival leaves the cursor where it was.
let clickedOpen: string | null = null

export function markClickedOpen(activityId: string) {
  clickedOpen = activityId
}

/** True once for the activity just clicked open. */
export function takeClickedOpen(activityId: string) {
  const was = clickedOpen === activityId
  if (was) clickedOpen = null
  return was
}

// The notes already brought forward, so a panel drawn again, as a window made narrow does, isn't moved twice.
const broughtForward = new WeakSet<object>()

/** True once for each note asked for. */
export function takeNoteRequest(request: NonNullable<TripContextValue["noteRequest"]>) {
  if (broughtForward.has(request)) return false
  broughtForward.add(request)
  return true
}
