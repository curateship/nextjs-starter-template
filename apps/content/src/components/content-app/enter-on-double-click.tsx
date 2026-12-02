import * as React from "react"

/**
 * Content's lists whose rows have a dashboard of their own: one click shows
 * the row on the right, a double click goes in (Tyler, 28 Nov 2026: "Make it
 * so that clicking on content once opens up the right panel and double click
 * goes to the editor. Make this for all dashboards that has a right panel and
 * one level in", then "Content's lists only" and, of the cog, "Remove it";
 * `workspace/docs/one-click-two-clicks.md`).
 *
 * The rows are the shell's `CrmTableRow`, which knows one press only, so the
 * list is wrapped in this and each row marks its main cell with `rowMark(id)`.
 * A double click anywhere on a row, but on one of its own buttons or boxes,
 * goes in. The first click of it has already shown the row on the right; the
 * row's press waits for its bar to grow and then sees the page has moved on,
 * so it does nothing. Holding still for a second click never selects the
 * name's words, which would read as a row pressed.
 *
 * A single press on the row already open goes in too (Misc 3, 29 Nov 2026:
 * "If a row is already selected, clicking on the row again load its page").
 * The row is open when its press lands, so it says so (`aria-current`)
 * before its own press handler runs. While Select is on, a press ticks the
 * row instead, so it never goes in. A double click on the open row has gone
 * in on its first press, so its double click does not go in a second time,
 * and its second press never reaches the row: the row would pick itself on
 * the page just opened, and a project's page read the project's own id as
 * an Archive item ("That archive item is not there any more").
 *
 * A list that appears between the two presses never saw the first, so it
 * takes neither the second press nor the double click. Going into a project
 * on YT Channel Tracker's Projects table draws the project's channels under
 * the pointer, and the second press used to open the channel there.
 */

/** What owns its own clicks inside a row, as the shell's table row counts them. */
const OWN_CLICKS = "a, button, input, select, textarea, label, [role=checkbox], [role=menuitem], [contenteditable=true]"

/** The mark a row's main cell carries, naming the row a double click goes into. */
export function rowMark(id: string) {
  return { "data-enter-id": id }
}

/** The row id a double click landed on, or null when it landed on a control or outside a marked row. */
export function enteredRowId(target: EventTarget | null): string | null {
  if (!(target instanceof Element)) return null
  const row = target.closest("tr")
  if (!row) return null
  const owner = target.closest(OWN_CLICKS)
  if (owner && row.contains(owner)) return null
  return row.querySelector<HTMLElement>("[data-enter-id]")?.dataset.enterId ?? null
}

export function EnterOnDoubleClick({ onEnter, children }: { onEnter: (id: string) => void; children: React.ReactNode }) {
  const wentIn = React.useRef(false)
  // Whether this list heard the first press of the click under way.
  const sawFirst = React.useRef(false)
  return (
    <div
      className="contents"
      onMouseDown={(event) => {
        // The second press of a double click selects a word; the row reads a selection as text being copied.
        if (event.detail > 1 && enteredRowId(event.target)) event.preventDefault()
      }}
      onClickCapture={(event) => {
        // The second press of a double click is the double click's to go in by. When the first
        // press already went in, the row never hears the second: it would pick the row again on
        // the page just opened, putting its id in that page's address.
        if (event.detail > 1) {
          if (wentIn.current || !sawFirst.current) event.stopPropagation()
          return
        }
        sawFirst.current = true
        wentIn.current = false
        const id = enteredRowId(event.target)
        const row = event.target instanceof Element ? event.target.closest("tr") : null
        if (!id || row?.getAttribute("aria-current") !== "true" || row.querySelector("[role=checkbox]")) return
        event.stopPropagation()
        wentIn.current = true
        onEnter(id)
      }}
      onDoubleClick={(event) => {
        if (wentIn.current || !sawFirst.current) return
        const id = enteredRowId(event.target)
        if (id) onEnter(id)
      }}
    >
      {children}
    </div>
  )
}
