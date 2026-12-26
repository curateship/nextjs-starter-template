import * as React from "react"

import type { BroadcastDeliveriesPage, BroadcastDeliveryItem } from "@/lib/api/email/broadcasts"
import { appendOlderPage, mergeNewestPage } from "@/lib/broadcasts/delivery-list"

const DELIVERY_PAGE_SIZE = 25

/**
 * The addresses an email went to, newest first, a page at a time. The first
 * page is read again whenever `refreshKey` moves, which is the signal that
 * more went out; its rows go on top and every row Load more already brought
 * in stays where it was.
 */
export function useRecentSends(
  load: (options: { limit: number; offset?: number }) => Promise<BroadcastDeliveriesPage>,
  describeError: (error: unknown) => string,
  refreshKey: unknown
) {
  // The rows shown and whether older ones are left, kept together so a fresh
  // first page can be laid over what Load more already brought in.
  const [list, setList] = React.useState<{ rows: BroadcastDeliveryItem[]; hasMore: boolean }>({
    rows: [],
    hasMore: false,
  })
  const [loadingMore, setLoadingMore] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  // The latest loader, so a new function each render does not read the list again.
  const loadRef = React.useRef(load)
  const describeRef = React.useRef(describeError)
  React.useEffect(() => {
    loadRef.current = load
    describeRef.current = describeError
  })

  React.useEffect(() => {
    let cancelled = false
    loadRef
      .current({ limit: DELIVERY_PAGE_SIZE })
      .then((page) => {
        if (cancelled) return
        setList((current) => mergeNewestPage(current, page))
        setError(null)
      })
      .catch((loadError) => {
        if (!cancelled) setError(describeRef.current(loadError))
      })
    return () => {
      cancelled = true
    }
  }, [refreshKey])

  const loadMore = async () => {
    if (loadingMore || !list.hasMore) return
    setLoadingMore(true)
    try {
      const page = await loadRef.current({ limit: DELIVERY_PAGE_SIZE, offset: list.rows.length })
      setList((current) => appendOlderPage(current, page))
      setError(null)
    } catch (loadError) {
      setError(describeRef.current(loadError))
    } finally {
      setLoadingMore(false)
    }
  }

  return { deliveries: list.rows, hasMore: list.hasMore, loadingMore, loadMore, error }
}
