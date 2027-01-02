/** A list's row, which Enter opens. */
export const ROW = "tr[data-list-row]"
/** A value in a row that can be clicked: changed, or followed to another record. */
export const CELL = "[data-cell]"

/** The value in the same column of the next row down that has one there, or up with -1. */
export function cellBelow(cell: Element, step: 1 | -1 = 1): HTMLElement | null {
  const column = cell.closest("td")?.cellIndex
  let row: Element | null | undefined = cell.closest(ROW)
  while (column !== undefined && row) {
    row = step === 1 ? row.nextElementSibling : row.previousElementSibling
    const found = row?.matches(ROW) ? (row as HTMLTableRowElement).cells[column]?.querySelector<HTMLElement>(CELL) : null
    if (found) return found
  }
  return null
}
