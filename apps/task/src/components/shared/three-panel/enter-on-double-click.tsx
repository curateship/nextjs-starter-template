import * as React from "react"

import { useShutRightPanel } from "@/components/shared/three-panels"

/**
 * For a list whose records have a page of their own: one click shows the
 * record on the right, a double click goes in (Tyler, 28 Nov 2026, of Content:
 * "Make it so that clicking on content once opens up the right panel and
 * double click goes to the editor"). `RecordsList` uses it when it is given
 * `onEnter`.
 *
 * - **The record already open** goes in on one click, and on Enter (Tyler,
 *   29 Nov 2026: "If a row is already selected, clicking on the row again load
 *   its page"). Its second click is then swallowed, so it can't pick a row on
 *   the page just opened.
 * - **With the right panel shut,** that one click shows the panel instead,
 *   which the frame does, and the next one goes in.
 * - **While Select is on** a click ticks, and never goes in.
 * - **The double click goes to what its first click landed on.** The panel
 *   opening narrows the list, and another row can be under the second click.
 * - **A list that appears between the two clicks** takes neither.
 */

/** What owns its own clicks inside a row, as the table's row counts them. */
const OWN_CLICKS = "a, button, input, select, textarea, label, [role=checkbox], [role=menuitem], [contenteditable=true]"

/** The mark a row's main cell carries, naming the record a double click goes into. */
export function rowMark(id: string) {
  return { "data-enter-id": id }
}

/** The record a click landed on, or null when it landed on a control or outside a marked row. */
export function enteredRowId(target: EventTarget | null): string | null {
  if (!(target instanceof Element)) return null
  const row = target.closest("tr")
  if (!row) return null
  const owner = target.closest(OWN_CLICKS)
  if (owner && row.contains(owner)) return null
  return row.querySelector<HTMLElement>("[data-enter-id]")?.dataset.enterId ?? null
}

/** Around a table whose rows carry `rowMark`. */
export function EnterOnDoubleClick({ onEnter, children }: { onEnter: (id: string) => void; children: React.ReactNode }) {
  const wentIn = React.useRef(false)
  // The row the first click landed on; null for a click this list never heard.
  const first = React.useRef<{ id: string | null } | null>(null)
  const rightShut = useShutRightPanel() !== null
  return (
    <div
      className="contents"
      onMouseDown={(event) => {
        // The second click selects a word, and the row reads a selection as text being copied.
        if (event.detail > 1 && enteredRowId(event.target)) event.preventDefault()
      }}
      onKeyDownCapture={(event) => {
        const row = event.target
        if (event.key !== "Enter" || rightShut || !(row instanceof HTMLTableRowElement)) return
        const id = row.querySelector<HTMLElement>("[data-enter-id]")?.dataset.enterId
        if (!id || row.getAttribute("aria-current") !== "true" || row.hasAttribute("data-ticks-row")) return
        event.preventDefault()
        event.stopPropagation()
        onEnter(id)
      }}
      onClickCapture={(event) => {
        if (event.detail > 1) {
          const id = first.current?.id
          if (wentIn.current || !first.current || (id && id !== enteredRowId(event.target))) event.stopPropagation()
          return
        }
        const id = enteredRowId(event.target)
        first.current = { id }
        wentIn.current = false
        if (rightShut) return
        const row = event.target instanceof Element ? event.target.closest("tr") : null
        if (!id || row?.getAttribute("aria-current") !== "true" || row.querySelector("[role=checkbox]")) return
        event.stopPropagation()
        wentIn.current = true
        onEnter(id)
      }}
      onDoubleClick={(event) => {
        const id = first.current?.id
        // With Select on both clicks ticked the row, and the double click has nothing left to do.
        const ticks = event.target instanceof Element && event.target.closest("tr")?.hasAttribute("data-ticks-row")
        if (!wentIn.current && id && !ticks) onEnter(id)
      }}
    >
      {children}
    </div>
  )
}

const CardDoubleClick = React.createContext<(enter: () => void) => void>(() => {})

/** For a card in `EnterCardsOnDoubleClick`: its first click says here what a double click goes into. */
export function useCardDoubleClick() {
  return React.useContext(CardDoubleClick)
}

/** The same for cards: a double click goes into the card its first click landed on. */
export function EnterCardsOnDoubleClick({ className, children }: { className?: string; children: React.ReactNode }) {
  const enter = React.useRef<(() => void) | null>(null)
  const remember = React.useCallback((next: () => void) => {
    enter.current = next
  }, [])
  return (
    <CardDoubleClick.Provider value={remember}>
      <div
        className={className}
        onClickCapture={(event) => {
          if (event.detail <= 1) enter.current = null
          else if (enter.current) event.stopPropagation()
        }}
        onDoubleClick={() => {
          const goIn = enter.current
          enter.current = null
          goIn?.()
        }}
      >
        {children}
      </div>
    </CardDoubleClick.Provider>
  )
}
