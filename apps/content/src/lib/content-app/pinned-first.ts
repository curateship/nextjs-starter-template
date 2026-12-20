/** The pinned rows on top, then the rest, each in the order they came in: the table's own sort still runs within both. */
export function pinnedFirst<Row>(rows: readonly Row[], isPinned: (row: Row) => boolean): Row[] {
  return [...rows.filter((row) => isPinned(row)), ...rows.filter((row) => !isPinned(row))]
}
