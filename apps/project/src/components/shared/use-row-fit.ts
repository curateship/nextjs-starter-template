import * as React from "react"

import { useEffectBeforePaint } from "@/lib/hooks/use-effect-before-paint"

/**
 * Which way of drawing a row has room for itself, so a footer never becomes
 * two rows (Tyler, 30 Dec 2026: "dont make the footer have more than one
 * row"). The caller draws an unseen copy of the row each way inside
 * `rulersRef`, roomiest first, and gets the number of the first that fits, or
 * how many there are when none does. Measured on copies, since the words
 * change with the record and the site's font can be changed.
 */
export function useRowFit(
  /** Changes whenever the row holds something else. */
  contents: string
) {
  const rowRef = React.useRef<HTMLDivElement>(null)
  const rulersRef = React.useRef<HTMLDivElement>(null)
  const [fit, setFit] = React.useState(0)
  useEffectBeforePaint(() => {
    const row = rowRef.current
    const rulers = rulersRef.current
    if (!row || !rulers || typeof ResizeObserver === "undefined") return
    const copies = [...rulers.children] as HTMLElement[]
    const measure = () => {
      const room = row.clientWidth
      // Shut away, such as the other tab on a phone.
      if (room === 0) return
      const first = copies.findIndex((copy) => copy.offsetWidth <= room)
      setFit(first === -1 ? copies.length : first)
    }
    measure()
    const watch = new ResizeObserver(measure)
    for (const box of [row, ...copies]) watch.observe(box)
    return () => watch.disconnect()
  }, [contents])
  return { rowRef, rulersRef, fit }
}

/** The unseen copies' own classes: only they are cut off, since cutting the row would cut a focus ring. */
export const RULERS = "absolute inset-x-0 top-0 h-0 overflow-hidden"
export const RULER = "invisible absolute top-0 left-0 flex w-max"
