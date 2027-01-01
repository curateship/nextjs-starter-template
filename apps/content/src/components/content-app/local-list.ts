import { usePromoShell } from "@/components/social/guest/guest-mode"
import { type Noun, useRecordsList } from "@/components/shared/three-panel/records-list"
import type { RecordWork } from "@/components/shared/three-panel/record-actions"

/**
 * `useRecordsList` for a list whose every row is already in the browser, which
 * is most of Content's. It cuts the rows into pages (`?page=` and `?size=`, the
 * rows per page setting until a size is picked), and "select all" ticks the
 * rows on every page, which the list's questions then say.
 */
export function useLocalList<Row extends { id: string }>({
  noun,
  rows,
  nameOf,
  tickable,
  search,
  known,
  filterKey,
  sortKey,
  openFirst,
  work,
  describeError,
}: {
  noun: Noun
  /** Every row left by the search and the filters, in order. */
  rows: readonly Row[]
  nameOf: (row: Row) => string
  /** The ones Select can tick, where not every row can be changed. */
  tickable?: (row: Row) => boolean
  search: { open?: string; page?: number; size?: number }
  /** Whether the open record still exists. One that is gone lets the first row open. */
  known: boolean
  /** The tab, the search and the filters. Another one lets the ticks go. */
  filterKey: string
  /** The sort and its direction. */
  sortKey: string
  /** False where the right panel shows something of its own until a row is clicked, as Promote's accounts. */
  openFirst?: boolean
  work: RecordWork
  describeError: (error: unknown) => string
}) {
  const { rowsPerPage } = usePromoShell()
  const pageSize = search.size ?? rowsPerPage
  const page = Math.min(search.page ?? 1, Math.max(1, Math.ceil(rows.length / pageSize)))
  const shown = rows.slice((page - 1) * pageSize, page * pageSize)
  const list = useRecordsList({
    noun,
    rows: shown.map((row) => ({ id: row.id, name: nameOf(row) })),
    tickable: (tickable ? rows.filter(tickable) : rows).map((row) => row.id),
    openId: known ? search.open : undefined,
    filterKey,
    listKey: [filterKey, sortKey, page, pageSize].join("|"),
    openFirst,
    work,
    describeError,
  })
  return { list, shown, pager: { page, pageSize, total: rows.length } }
}
