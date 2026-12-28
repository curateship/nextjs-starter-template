import * as React from "react"

import { DAY_PART } from "@/components/travel/day-parts"

/** A trip up to this long draws every day at once; each day drawn costs a little on every drag and search. */
const DRAW_ALL_DAYS = 60
/** Drawn before anything is measured: more than a wide screen shows. */
const FIRST_DRAWN = 12

/**
 * Which of a long trip's days the board draws in full: the ones on screen, and
 * a screen's width either side. A 365-day board drawn whole froze for seconds
 * as a drag began (19 Dec 2026). A day out of reach gets the height it last
 * had, so the board doesn't jump as days come and go.
 */
export function useNearDays(
  area: React.RefObject<HTMLElement | null>,
  keys: readonly string[],
  days: number,
  phone: boolean
) {
  const on = !phone && days > DRAW_ALL_DAYS
  // True for a day within reach, or the height of one that has left it. A day not measured yet isn't here.
  const [seen, setSeen] = React.useState<ReadonlyMap<string, true | number>>(new Map())
  // Days met during a drag stay to its end, since the card or day held may have come from one.
  const dragging = React.useRef(false)
  const list = keys.join()

  React.useEffect(() => {
    const viewport = area.current?.querySelector("[data-radix-scroll-area-viewport]")
    if (!on || !viewport) return
    const observer = new IntersectionObserver(
      (entries) =>
        setSeen((was) => {
          const next = new Map(was)
          for (const { target, isIntersecting, boundingClientRect } of entries) {
            const key = target.getAttribute("data-day-slot")!
            if (isIntersecting) next.set(key, true)
            else if (!dragging.current && typeof was.get(key) !== "number" && !inUse(target)) next.set(key, boundingClientRect.height)
          }
          return next
        }),
      // Sideways only: a short day scrolled off the top is still in reach.
      { root: viewport, rootMargin: "100000px 100%" }
    )
    for (const slot of viewport.querySelectorAll("[data-day-slot]")) observer.observe(slot)
    return () => observer.disconnect()
  }, [area, on, list])

  return {
    /** Whether any day may be left undrawn, so each needs its slot to be watched by. */
    on,
    /** Null for a day to draw, or the height to hold open for one that isn't. */
    heldOpen(key: string): number | null {
      const was = seen.get(key)
      if (!on || was === true) return null
      return was ?? (keys.indexOf(key) < FIRST_DRAWN ? null : 0)
    },
    setDragging(next: boolean) {
      dragging.current = next
    },
  }
}

/** Being typed in, or with a menu open, so taking it away would lose something. An open part of the day is no menu. */
function inUse(slot: Element) {
  return slot.contains(document.activeElement) || slot.querySelector(`[aria-expanded="true"]:not([${DAY_PART}])`) !== null
}
