import * as React from "react"
import type { PanelImperativeHandle } from "react-resizable-panels"

/**
 * Spread on what shows a row's record on the right though it doesn't look it:
 * a table's cog or a name drawn as a button, inside the row, and a row whose
 * click is its own handler rather than a button's. Every other button inside
 * a row does a job of its own.
 */
export const SHOWS_RECORD = { "data-shows-record": "" } as const

/** Spread on a row while a click ticks it, with Mass select on, rather than showing it. */
export const TICKS_ROW = { "data-ticks-row": "" } as const

/** The open item of a list, table, board or calendar. Every one marks it for a screen reader. */
const OPEN_ITEM = '[aria-current="true"]'

/** An item that takes a click itself; a table's row carries `tabindex`. */
const TAKES_CLICKS = "a, button, [role=button], [tabindex]"

/** What does a job of its own inside an item, and the two columns that hold nothing else. */
const OWN_JOB = [
  TAKES_CLICKS,
  "input",
  "select",
  "textarea",
  "label",
  "[role=checkbox]",
  "[role=menuitem]",
  "[contenteditable=true]",
  "[data-column=select]",
  "[data-column=actions]",
].join(", ")

/** True for a click that asks for the record already open: on its own row or card, or on a button that shows it. */
export function asksForOpenRecord(target: EventTarget | null, middle: Element): boolean {
  // A menu or window opened from the middle is drawn elsewhere on the page.
  if (!(target instanceof Element) || !middle.contains(target)) return false
  const item = target.closest(OPEN_ITEM)
  if (!item || !middle.contains(item)) return false
  if (item.hasAttribute("data-ticks-row")) return false
  const control = target.closest(OWN_JOB)
  if (control && control !== item && item.contains(control)) return control.hasAttribute("data-shows-record")
  return item.matches(`${TAKES_CLICKS}, [data-shows-record]`)
}

/**
 * A record clicked in the middle panel always shows (Tyler, 27 Dec 2026: "if
 * the right panel is collapsed and I click on the middle table item then the
 * right panel should open up and not stay hidden"). A shut right panel opens
 * for a record newly asked for, and for a click on the one already open,
 * which changes nothing else on the page.
 *
 * It stays shut for a record nobody asked for: the one in the address on a
 * reload, and the first row a dashboard opens by itself. It is only ever
 * opened here, never shut.
 *
 * Give the frame's middle panel the `onClickCapture` it returns.
 */
export function useRightPanelOpens({
  panelRef,
  fold,
  wide,
  showNarrow,
  recordId,
  quiet = false,
  ready = true,
}: {
  /** The right panel. With none drawn, nothing opens. */
  panelRef: React.RefObject<PanelImperativeHandle | null>
  /** `usePanelFold`'s, so it slides open. */
  fold: (change: () => void) => void
  wide: boolean
  /** On a narrow screen, switches to the right panel; left out where there is none. */
  showNarrow?: () => void
  /** The record open on the right. */
  recordId: string | null | undefined
  /** True as a record the dashboard opened by itself arrives. */
  quiet?: boolean
  /** False until a dashboard of sections has said what it shows; the record it says first was open already. */
  ready?: boolean
}) {
  const [shownId, setShownId] = React.useState(recordId)
  const [arrived, setArrived] = React.useState(ready)
  const [asks, setAsks] = React.useState(0)
  if (recordId !== shownId) {
    setShownId(recordId)
    if (recordId && arrived && !quiet) setAsks(asks + 1)
  }
  if (ready && !arrived) setArrived(true)

  const open = React.useEffectEvent(() => {
    const panel = panelRef.current
    if (wide && panel?.isCollapsed()) fold(() => panel.expand())
  })
  React.useEffect(() => {
    if (!asks) return
    // The next frame: a right panel drawn by this same click has no width yet.
    const frame = requestAnimationFrame(() => open())
    return () => cancelAnimationFrame(frame)
  }, [asks])

  return (event: React.MouseEvent<HTMLElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    if (!asksForOpenRecord(event.target, event.currentTarget)) return
    // Some rows go to a page of their own on this click. Once the address has moved, there is nothing to show here.
    const from = window.location.href
    window.setTimeout(() => {
      if (window.location.href !== from) return
      if (!wide) {
        showNarrow?.()
        return
      }
      const panel = panelRef.current
      if (panel?.isCollapsed()) fold(() => panel.expand())
    })
  }
}
