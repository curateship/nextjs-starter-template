/** What a row's name keeps before any other column gets room. */
const NAME_ROOM = 220
/** Under this a table is its names alone, with one fact under each. */
const NAMES_ALONE = 448

/**
 * Which of a table's columns have room beside the name, taken in their order,
 * so the last ones step aside first (Tyler's polish picks, 1 Jan 2027). It goes
 * by the table's width and each column's own, never by the words in them, so
 * nothing comes or goes as the rows change. `taken` is the tick boxes and the
 * end column.
 *
 * `sorted` is the column the list is sorted by. It gets its room first and
 * keeps its place, or the rows would look to be in no order at all.
 */
export function columnsThatFit(widths: readonly number[], tableWidth: number, taken: number, sorted = -1): number[] {
  if (tableWidth < NAMES_ALONE) return []
  let left = tableWidth - taken - NAME_ROOM
  const fits = new Set<number>()
  if (sorted in widths && widths[sorted] <= left) {
    left -= widths[sorted]
    fits.add(sorted)
  }
  for (const [index, width] of widths.entries()) {
    if (fits.has(index)) continue
    left -= width
    if (left < 0) break
    fits.add(index)
  }
  return [...fits].sort((one, other) => one - other)
}
