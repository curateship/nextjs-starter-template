import * as React from "react"

const ROW = "tr[data-list-row]"
/** Where the arrow keys already mean something. */
const TYPES = "input, textarea, select, [contenteditable=true], [role=combobox], [role=slider]"

/**
 * The keyboard in Trade's own tables, as the shell's lists have it: Tab stops
 * once, on the row last used, or else the open one, or the first. Up and down
 * move between rows, and Tab goes on through that row's own buttons.
 *
 * `rows` is the drawn list. The stops are set again only when it changes,
 * because the Journal can hold thousands of rows and is redrawn on every price.
 */
export function useRowKeys(rows: readonly unknown[]) {
  const bodyRef = React.useRef<HTMLTableSectionElement>(null)
  const used = React.useRef<Element | null>(null)
  const settle = React.useCallback(() => {
    const drawn = [...(bodyRef.current?.querySelectorAll<HTMLElement>(ROW) ?? [])]
    const stop = drawn.find((row) => row === used.current) ?? drawn.find((row) => row.ariaCurrent === "true") ?? drawn[0]
    for (const row of drawn) {
      row.tabIndex = row === stop ? 0 : -1
      row.querySelectorAll<HTMLElement>("a, button").forEach((control) => {
        if (row === stop) control.removeAttribute("tabindex")
        else control.tabIndex = -1
      })
    }
  }, [])
  React.useEffect(settle, [rows, settle])
  return {
    ref: bodyRef,
    onFocus: (event: React.FocusEvent) => {
      const row = event.target.closest(ROW)
      if (!row || row === used.current) return
      used.current = row
      settle()
    },
    onKeyDown: (event: React.KeyboardEvent<HTMLTableSectionElement>) => {
      const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0
      if (!step || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return
      const { target, currentTarget } = event
      // In a cell's own dropdown, which is drawn elsewhere on the page.
      if (!(target instanceof Element) || !currentTarget.contains(target) || target.closest(TYPES)) return
      const drawn = [...currentTarget.querySelectorAll<HTMLElement>(ROW)]
      event.preventDefault()
      drawn[drawn.findIndex((row) => row.contains(target)) + step]?.focus()
    },
  }
}
