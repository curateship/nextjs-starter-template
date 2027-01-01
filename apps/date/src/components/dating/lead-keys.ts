import * as React from "react"

/** A key clicked while typing, or with a dropdown, a form or a cell open, belongs there and not to the list. */
function busyElsewhere(target: EventTarget | null): boolean {
  if (document.querySelector("[role='dialog'],[role='alertdialog'],[role='menu'],[role='listbox']")) return true
  return target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
}

/**
 * Scrolls the list just enough to show a lead's row after an arrow key, clear
 * of the column headings, which stay at the top. The first row brings its
 * status heading with it. A click never moves the list.
 */
function showRow(leadId: string, first: boolean) {
  const row = document.querySelector(`[data-prefetch="${CSS.escape(leadId)}"]`)?.closest("tr")
  const list = row?.closest<HTMLElement>("[data-slot=scroll-area-viewport]")
  if (!row || !list) return
  if (first) {
    list.scrollTop = 0
    return
  }
  const at = row.getBoundingClientRect()
  const box = list.getBoundingClientRect()
  const top = box.top + (list.querySelector("thead")?.getBoundingClientRect().height ?? 0)
  if (at.top < top) list.scrollTop -= top - at.top
  else if (at.bottom > box.bottom) list.scrollTop += at.bottom - box.bottom
}

/**
 * The list's keys from anywhere on the dashboard: up and down open the next
 * lead as the list shows them, and L or P likes or passes the open one while
 * it can be (`onSwipe`). With the keyboard inside the table, the table's own
 * arrows move from row to row, and these do nothing.
 */
export function useLeadKeys(keys: { ids: string[]; openId: string | undefined; onOpen: (id: string) => void; onSwipe: ((decision: "like" | "pass") => void) | null }) {
  const onKey = React.useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || busyElsewhere(event.target)) return
    const { ids, openId, onOpen, onSwipe } = keys
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (!ids.length) return
      const at = ids.indexOf(openId ?? "")
      const next = event.key === "ArrowDown" ? Math.min(at + 1, ids.length - 1) : Math.max(at - 1, 0)
      const target = ids[at < 0 ? 0 : next]
      if (!target || target === openId) return
      event.preventDefault()
      onOpen(target)
      showRow(target, ids[0] === target)
    } else if ((event.key === "l" || event.key === "p") && onSwipe) {
      event.preventDefault()
      onSwipe(event.key === "l" ? "like" : "pass")
    }
  })
  React.useEffect(() => {
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])
}
