import * as React from "react"

import { tripSaving } from "@/components/travel/use-trip-action"
import { loadYourPlaces } from "@/lib/api/travel/saved-places"
import { loadTrip, type TripPage } from "@/lib/api/travel/trips"
import { todayIn } from "@/lib/travel/dates"
import type { YourPlaces } from "@/lib/travel/trip-places"

/** The trip with his places beside it, which are null when they could not be read. */
export type OpenTrip = { page: TripPage; yours: YourPlaces | null }

/**
 * His places as the open trip last read them, kept in the browser. They are
 * most of what a trip reads, and a change to a card, a day or a note can't
 * change them, so the read after one takes the trip alone and puts these
 * beside it. Never set on the server, where every account would share them.
 */
let kept: { tripId: string; yours: YourPlaces; asked: number } | null = null
/**
 * How many saved changes may have changed his places. Places asked for before
 * the last of them are out of date, so the next read takes them too. Counted
 * and not a yes or no, so a change saved while they are being read isn't
 * taken as read.
 */
let changes = 0

function keepPlaces(tripId: string, yours: YourPlaces | null, asked = changes) {
  if (typeof window !== "undefined") kept = yours ? { tripId, yours, asked } : null
}

/** Called before the trip is read again after a change that may have changed his places. */
export function placesMayHaveChanged() {
  changes += 1
}

/**
 * Reads both at once. A trip still opens when his places can't be read (Travel features 11, part 5).
 *
 * `tripOnly` is the read after a change made on the open trip: the trip alone,
 * with the places kept from the last read. It still reads both when a change
 * may have changed his places, or when none are kept for this trip.
 */
export async function readOpenTrip(tripId: string, { tripOnly = false }: { tripOnly?: boolean } = {}): Promise<OpenTrip> {
  const had = tripOnly && kept?.tripId === tripId && kept.asked === changes ? kept.yours : null
  if (had) {
    const page = await loadTrip(tripId)
    // Coming back to the page may have read them again meanwhile, and those are the newer ones.
    return { page, yours: kept?.tripId === tripId ? kept.yours : had }
  }
  const asked = changes
  const [page, yours] = await Promise.all([loadTrip(tripId), loadYourPlaces(tripId).catch(() => null)])
  keepPlaces(tripId, yours, asked)
  return { page, yours }
}

/** A trip read this recently is new enough, so going back and forth between two tabs reads it once. */
const RECENT_MS = 60_000
/** How often a trip due to be read looks for a quiet moment. */
const LOOK_AGAIN_MS = 1_000
/** A note saves itself 700ms after its last letter, and counts as being saved from then on. */
const NOTE_PAUSE_MS = 2_000

const OPEN_WINDOW = '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]'

/**
 * The trip as it is now, for a page left open (Travel polish 8, part 17).
 * Coming back to the page or getting the signal back reads the trip again,
 * which shows what another device changed and moves Today to the right day.
 *
 * It waits while the pointer is down (a card, a day or a panel's edge being
 * dragged), a field is being typed in, a change is being saved or a window is
 * open. One that fails says nothing and leaves the page as it is, which is why
 * it doesn't go through the router: a loader that fails puts an error in place
 * of the page.
 */
export function useCaughtUp(loaded: OpenTrip): OpenTrip {
  // Shown until the router reads the trip itself, which it does after every change made here.
  const [caught, setCaught] = React.useState<{ over: OpenTrip; now: OpenTrip } | null>(null)
  const now = caught?.over === loaded ? caught.now : loaded
  const latest = React.useRef({ loaded, now, at: 0, day: "" })
  React.useEffect(() => {
    latest.current = { loaded, now, at: Date.now(), day: todayIn(now.page.trip.timeZone) }
  }, [loaded, now])
  // A page the server drew read his places there, so the browser keeps them from here.
  React.useEffect(() => {
    if (kept?.tripId !== loaded.page.trip.id) keepPlaces(loaded.page.trip.id, loaded.yours)
  }, [loaded])

  React.useEffect(() => {
    let due = 0
    let reading = false
    let stopped = false
    let looking = 0
    let pointerDown = false
    let typedIn: EventTarget | null = null
    let typedAt = 0

    const quiet = () => {
      const typing =
        (typedIn instanceof HTMLInputElement && typedIn.type !== "checkbox") || typedIn instanceof HTMLTextAreaElement
          ? // It saves as it is left.
            document.activeElement === typedIn
          : Date.now() - typedAt < NOTE_PAUSE_MS
      return !document.hidden && !pointerDown && !typing && !tripSaving() && !document.querySelector(OPEN_WINDOW)
    }

    async function look() {
      // A change made here has read it since.
      if (latest.current.at > due) due = 0
      if (!due) {
        window.clearInterval(looking)
        looking = 0
        return
      }
      if (reading || !quiet()) return
      const before = latest.current
      reading = true
      const read = await readOpenTrip(before.now.page.trip.id).catch(() => null)
      reading = false
      // Something was changed or begun meanwhile, so what was read may be out of date. It is read again.
      if (stopped || latest.current !== before || !quiet()) return
      due = 0
      // With nothing read, a new day still moves Today.
      const { page, yours } = before.now
      const next = read ? { page: read.page, yours: read.yours ?? yours } : before.day === todayIn(page.trip.timeZone) ? null : { page: { ...page, trip: { ...page.trip } }, yours }
      if (next) setCaught({ over: before.loaded, now: next })
    }

    function ask(event: Event) {
      // The signal coming back always counts: what was read before it went may be a kept copy.
      if (event.type !== "online" && (document.hidden || Date.now() - latest.current.at < RECENT_MS)) return
      due = Date.now()
      if (!looking) looking = window.setInterval(() => void look(), LOOK_AGAIN_MS)
      void look()
    }

    const onPointer = (event: Event) => {
      pointerDown = event.type === "pointerdown"
    }
    const onInput = (event: Event) => {
      typedIn = event.target
      typedAt = Date.now()
    }

    document.addEventListener("visibilitychange", ask)
    window.addEventListener("focus", ask)
    window.addEventListener("online", ask)
    for (const type of ["pointerdown", "pointerup", "pointercancel"]) window.addEventListener(type, onPointer, true)
    window.addEventListener("input", onInput, true)
    return () => {
      stopped = true
      window.clearInterval(looking)
      document.removeEventListener("visibilitychange", ask)
      window.removeEventListener("focus", ask)
      window.removeEventListener("online", ask)
      for (const type of ["pointerdown", "pointerup", "pointercancel"]) window.removeEventListener(type, onPointer, true)
      window.removeEventListener("input", onInput, true)
    }
  }, [])

  return now
}
