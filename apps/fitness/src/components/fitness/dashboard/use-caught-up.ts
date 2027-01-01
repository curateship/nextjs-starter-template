import * as React from "react"

import { calendarChanged } from "@/components/fitness/program/calendar-version"
import { programSaving } from "@/components/fitness/program/use-program-action"

/** Read this recently is new enough, so going back and forth between two tabs reads it once. */
const RECENT_MS = 60_000
/** How often a page due to be read looks for a quiet moment. */
const LOOK_AGAIN_MS = 1_000
/** A page saves itself 700ms after its last letter, and counts as being saved from then on. */
const TYPING_PAUSE_MS = 2_000

const OPEN_BOX = '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]'

/**
 * A page as it is now, when it was left open and is come back to (Tyler,
 * 1 Jan 2027, pick 24). It shows what another device changed. Copied from
 * Travel's `use-caught-up.ts`.
 *
 * It waits while the pointer is down (a card or a panel's edge being dragged),
 * a field is being typed in, a change is being saved or a box is open, and for
 * as long as `hold` is on: a workout being logged keeps its own changes. A read
 * that fails says nothing and leaves the page as it is, which is why it doesn't
 * go through the router: a loader that fails puts an error in place of the page.
 */
export function useCaughtUp<Page>(loaded: Page, read: () => Promise<Page>, hold = false): Page {
  // Shown until the router reads the page itself, which it does after every change made here.
  const [caught, setCaught] = React.useState<{ over: Page; now: Page } | null>(null)
  const now = caught?.over === loaded ? caught.now : loaded
  const latest = React.useRef({ loaded, now, at: 0 })
  React.useEffect(() => {
    latest.current = { loaded, now, at: Date.now() }
  }, [loaded, now])
  const asked = React.useRef({ read, hold })
  React.useEffect(() => {
    asked.current = { read, hold }
  })

  React.useEffect(() => {
    let due = 0
    let reading = false
    let stopped = false
    let looking = 0
    let pointerDown = false
    let typedAt = 0

    const quiet = () => {
      const at = document.activeElement
      const typing =
        (at instanceof HTMLInputElement && at.type !== "checkbox") ||
        at instanceof HTMLTextAreaElement ||
        Date.now() - typedAt < TYPING_PAUSE_MS
      return !asked.current.hold && !document.hidden && !pointerDown && !typing && !programSaving() && !document.querySelector(OPEN_BOX)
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
      const next = await asked.current.read().catch(() => null)
      reading = false
      // Something was changed or begun meanwhile, so what was read may be out of date. It is read again.
      if (stopped || latest.current !== before || !quiet()) return
      due = 0
      if (!next) return
      setCaught({ over: before.loaded, now: next })
      calendarChanged()
    }

    function ask(event: Event) {
      if (event.type !== "online" && (document.hidden || Date.now() - latest.current.at < RECENT_MS)) return
      due = Date.now()
      if (!looking) looking = window.setInterval(() => void look(), LOOK_AGAIN_MS)
      void look()
    }
    const onPointer = (event: Event) => {
      pointerDown = event.type === "pointerdown"
    }
    const onInput = () => {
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
