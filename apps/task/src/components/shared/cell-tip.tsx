import * as React from "react"
import { createPortal } from "react-dom"

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

/** Long enough that a pointer on its way somewhere else opens nothing. */
const WAIT_MS = 350

/** Words cut off at the right edge, or after their last allowed line. */
function isCut(element: Element) {
  const sideways = element.scrollWidth > element.clientWidth + 1
  if (!sideways && element.scrollHeight <= element.clientHeight + 1) return false
  const style = window.getComputedStyle(element)
  if (style.overflowX === "visible") return false
  return sideways || (style.webkitLineClamp !== "none" && style.webkitLineClamp !== "")
}

/** An element's words without the ones only a screen reader gets. */
function seenWords(element: Element) {
  const copy = element.cloneNode(true) as Element
  copy.querySelectorAll(".sr-only").forEach((each) => each.remove())
  // A line that follows a value starts with the dot between the two.
  return copy.textContent?.trim().replace(/^· /, "")
}

/** What a cell doesn't say by itself: the whole of a value that is cut, or else why it can't be changed. */
function wordsFor(cell: HTMLElement): string | undefined {
  // What opens a tip of its own, such as a chip, is left to it.
  const cut = [cell, ...cell.querySelectorAll("*")].filter((each) => !each.closest("[data-slot=tooltip-trigger], .sr-only") && isCut(each))
  const outermost = cut.filter((each) => !cut.some((other) => other !== each && other.contains(each)))
  const words = [...new Set(outermost.map(seenWords).filter(Boolean))].join(", ")
  return words || cell.querySelector<HTMLElement>("[data-why]")?.dataset.why
}

/**
 * The one tip of a whole table, so no cell needs its own (Tyler's polish
 * picks, 1 Jan 2027: "Cut-off values say the rest" and "Say why a value can't
 * change"). A cut value shows in full. One that looks as if it could be
 * changed and can't be says why, from a `FixedValue` round it. Spread
 * `tipProps` on the table's body and draw `tip` beside it.
 */
export function useCellTip() {
  const [tip, setTip] = React.useState<{ words: string; spot: DOMRect } | null>(null)
  const about = React.useRef<Element | null>(null)
  const timer = React.useRef<number>(undefined)
  const hide = () => {
    window.clearTimeout(timer.current)
    about.current = null
    setTip(null)
  }
  React.useEffect(() => () => window.clearTimeout(timer.current), [])

  const show = (target: EventTarget, body: Element) => {
    const cell = target instanceof Element && body.contains(target) ? target.closest("td") : null
    if (cell === about.current) return
    hide()
    if (!cell) return
    about.current = cell
    timer.current = window.setTimeout(() => {
      // A cell whose own dropdown is open has said what it had to.
      if (!cell.isConnected || cell.querySelector("[aria-expanded=true]")) return
      const words = wordsFor(cell)
      if (words) setTip({ words, spot: cell.getBoundingClientRect() })
    }, WAIT_MS)
  }

  return {
    tipProps: {
      onPointerOver: (event: React.PointerEvent) => {
        if (event.pointerType !== "touch") show(event.target, event.currentTarget)
      },
      onPointerLeave: hide,
      onPointerDown: hide,
      onWheel: hide,
      onFocusCapture: (event: React.FocusEvent) => {
        if (event.target.matches(":focus-visible")) show(event.target, event.currentTarget)
      },
      onBlurCapture: hide,
    },
    tip: tip
      ? createPortal(
          <Tooltip open>
            <TooltipTrigger asChild>
              <span
                aria-hidden
                className="pointer-events-none fixed"
                style={{ left: tip.spot.left, top: tip.spot.top, width: tip.spot.width, height: tip.spot.height }}
              />
            </TooltipTrigger>
            <TooltipContent className="pointer-events-none wrap-anywhere">{tip.words}</TooltipContent>
          </Tooltip>,
          document.body
        )
      : null,
  }
}

/** A value that looks as if it could be changed here and can't be. Pointing at it says why, and a screen reader reads it. */
export function FixedValue({ why, children }: { why: string; children: React.ReactNode }) {
  return (
    <span data-why={why}>
      {children}
      <span className="sr-only">. {why}</span>
    </span>
  )
}
