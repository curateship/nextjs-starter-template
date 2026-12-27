import * as React from "react"

/**
 * Up and Down through the list under a search box, as the place search has
 * them (Travel polish 8, part 26): the cursor stays in the box, Enter takes the
 * marked row, and only the list's own scroll box moves to keep that row in
 * view. `start` is the row marked before anything is typed.
 */
export function useMarkedRow(count: number, start = 0) {
  const listId = React.useId()
  const list = React.useRef<HTMLDivElement>(null)
  // `show` brings the row into view. A row marked by pointing at it stays where it is.
  const [marked, setMarked] = React.useState({ index: start, show: false })

  React.useLayoutEffect(() => {
    const row = list.current?.children[marked.index]
    const box = row?.closest('[data-slot="scroll-area-viewport"]')
    if (!marked.show || !row || !box) return
    const [at, from] = [row.getBoundingClientRect(), box.getBoundingClientRect()]
    box.scrollTop += Math.min(0, at.top - from.top) + Math.max(0, at.bottom - from.bottom)
  }, [marked])

  const rowId = (index: number) => `${listId}-${index}`
  const step = (by: number) => setMarked((was) => ({ index: (was.index + by + count) % count, show: true }))
  return {
    marked: marked.index,
    /** The search changed, so the first match is marked again, or `start` once it is empty. */
    searched: (words: string) => setMarked({ index: words.trim() ? 0 : start, show: true }),
    /** For the search box. */
    boxProps: (onPick: (index: number) => void) => ({
      role: "combobox",
      "aria-autocomplete": "list" as const,
      "aria-expanded": count > 0,
      "aria-controls": count > 0 ? listId : undefined,
      "aria-activedescendant": count > 0 ? rowId(marked.index) : undefined,
      onKeyDown: (event: React.KeyboardEvent) => {
        if (count === 0) return
        if (event.key === "ArrowDown") step(1)
        else if (event.key === "ArrowUp") step(-1)
        else if (event.key === "Enter") onPick(marked.index)
        else return
        event.preventDefault()
      },
    }),
    listProps: { id: listId, ref: list, role: "listbox" },
    /** For each row. A list that scrolls under a still pointer sends no move, so the keys keep their row. */
    rowProps: (index: number) => ({
      id: rowId(index),
      role: "option",
      onPointerMove: () => (index === marked.index ? undefined : setMarked({ index, show: false })),
    }),
  }
}
