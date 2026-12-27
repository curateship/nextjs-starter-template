import { drawnScale } from "@/lib/travel/landing"

/**
 * Opens a long list on its ticked row (Travel polish 4, part 23): the ref for
 * that row. As the row is drawn, the list's own scroll box moves to put it in
 * the middle. `scrollIntoView` is not used, because it also moves the page
 * behind the list. `box` is the selector of the list's scroll box.
 */
export function tickedRowRef(box: string) {
  return (row: HTMLElement | null) => {
    const list = row?.closest<HTMLElement>(box)
    if (!row || !list) return
    const above = (row.getBoundingClientRect().top - list.getBoundingClientRect().top) / drawnScale(list)
    list.scrollTop += above - (list.clientHeight - row.offsetHeight) / 2
  }
}
