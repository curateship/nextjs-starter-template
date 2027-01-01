import * as React from "react"

import { DashboardTablePagination } from "@/components/shared/dashboard-table"
import { Button } from "@/components/ui/button"
import { useListSearchNavigate } from "@/lib/nav/list-search"

/** A list with nothing to show for its words or filters: what was asked, and Clear filters. */
export function NoMatches({ words, noun, onClear }: { words: string; noun: string; onClear: () => void }) {
  return (
    <span className="grid justify-items-center gap-2">
      {words.trim() ? `No ${noun} match "${words.trim()}".` : `No ${noun} match those filters.`}
      <Button type="button" variant="outline" size="sm" onClick={onClear}>
        Clear filters
      </Button>
    </span>
  )
}

/**
 * The right panel's line when a search or filter left the list with nothing,
 * so the panel never says the site has none of something it only hid.
 */
export const NO_MATCH_LINE = "No match. Clear the search to see them here."

/** Every page size holds this many, so there is nothing to choose and nowhere to go. */
const SHORT_LIST = 10

/** The pager under a list that pages on the server, with the line above it. Nothing under a list too short to need one. */
export function ListPager({
  page,
  pageSize,
  total,
}: {
  page: number
  pageSize: number
  total: number
}) {
  const setListSearch = useListSearchNavigate()
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  if (total <= SHORT_LIST && page <= 1) return null
  return (
    <div className="border-t">
      <DashboardTablePagination
        page={page}
        pageSize={pageSize}
        total={total}
        totalPages={totalPages}
        onPageChange={(next) => {
          const clamped = Math.max(1, Math.min(next, totalPages))
          setListSearch({ page: clamped > 1 ? clamped : undefined })
        }}
        onPageSizeChange={(size) => setListSearch({ size, page: undefined })}
      />
    </div>
  )
}

/**
 * The right panel is never left empty (Tyler, 23 Oct 2026: "The first load
 * always show the first task"): with nothing open, the list's first row
 * opens.
 *
 * - **A row that draws its record from the list** (the queues) opens its
 *   first row whenever the open record is not in the list, since it has
 *   nothing else to draw.
 * - **A row whose record reads itself by its id** (Listings) passes
 *   `listKey`, its search, filters, sort and page. It keeps the open record
 *   when the record is not on the page in view: one opened from a link
 *   elsewhere, one past the first page or under a folded heading, and one an
 *   edit has just moved out of the list. Only a new search, filter, sort or
 *   page that leaves it out opens the first row. A link that changes those
 *   and the open record together keeps the record it named, past the first
 *   page or not. Deleting the open record lets it go, which opens the first
 *   row.
 */
export function useOpenFirstRow(ids: string[], openId: string | undefined, listKey?: string) {
  const setListSearch = useListSearchNavigate()
  const firstId = ids[0]
  const openInList = Boolean(openId && ids.includes(openId))
  const shownKey = React.useRef(listKey)
  const shownOpen = React.useRef(openId)
  React.useEffect(() => {
    const listChanged = shownKey.current !== listKey && shownOpen.current === openId
    shownKey.current = listKey
    shownOpen.current = openId
    if (!firstId || openInList) return
    if (!openId || listKey === undefined || listChanged) setListSearch({ open: firstId })
  }, [firstId, openId, openInList, listKey, setListSearch])
}

/**
 * Fetches a row's record while the pointer is still on its way to it (Tyler's
 * polish pick, 18 Nov 2026: "Every section fetches a record while the pointer
 * heads for it, as Listings does today"), so the right panel opens with
 * nothing to wait for. Spread on the box around the table; each row marks
 * itself with `PrefetchMark`.
 */
export function prefetchHandlers(prefetch: (id: string) => void) {
  const fire = (target: EventTarget | null) => {
    if (!(target instanceof Element)) return
    const id = target.closest("tr")?.querySelector<HTMLElement>("[data-prefetch]")?.dataset.prefetch
    if (id) prefetch(id)
  }
  return {
    onPointerOver: (event: React.PointerEvent) => fire(event.target),
    onFocus: (event: React.FocusEvent) => fire(event.target),
  }
}

/** A row's mark for `prefetchHandlers`, inside its main cell. */
export function PrefetchMark({ id }: { id: string }) {
  return <span hidden data-prefetch={id} />
}

/** Reads a record once, keeping the promise, so a hover and the open share one request. */
export function makeRecordCache<Value>(read: (id: string) => Promise<Value>) {
  const kept = new Map<string, Promise<Value>>()
  return {
    get(id: string) {
      let promise = kept.get(id)
      if (!promise) {
        promise = read(id)
        // A failed read is not kept, so the next open asks again.
        promise.catch(() => kept.delete(id))
        kept.set(id, promise)
      }
      return promise
    },
    prefetch(id: string) {
      void this.get(id).catch(() => undefined)
    },
    forget(id?: string) {
      if (id) kept.delete(id)
      else kept.clear()
    },
  }
}
