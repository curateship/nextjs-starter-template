import type { BroadcastDeliveryItem } from "@/lib/api/email/broadcasts"

type DeliveryList = { rows: BroadcastDeliveryItem[]; hasMore: boolean }

/**
 * The newest page laid over the rows already shown. Rows the page holds are
 * taken from it (a status may have changed); the older rows below it stay.
 * With only one page shown, the page says whether more are left; past that,
 * the rows further down already answered.
 *
 * A page that shares no row with what is shown means more went out since the
 * last read than one page holds. Keeping the old rows under it would hide the
 * ones in between, so the list starts again from the page.
 */
export function mergeNewestPage(current: DeliveryList, page: { deliveries: BroadcastDeliveryItem[]; hasMore: boolean }) {
  const onPage = new Set(page.deliveries.map((row) => row.id))
  const joins = current.rows.some((row) => onPage.has(row.id))
  if (!joins) return { rows: page.deliveries, hasMore: page.hasMore }
  const older = current.rows.filter((row) => !onPage.has(row.id))
  const rows = [...page.deliveries, ...older]
  return { rows, hasMore: rows.length > page.deliveries.length ? current.hasMore : page.hasMore }
}

/**
 * Load more's page added under the rows shown. While a newsletter is sending,
 * new rows push the older ones down, so the page can start with rows already
 * on screen; those are left out rather than shown twice.
 */
export function appendOlderPage(current: DeliveryList, page: { deliveries: BroadcastDeliveryItem[]; hasMore: boolean }) {
  const shown = new Set(current.rows.map((row) => row.id))
  return { rows: [...current.rows, ...page.deliveries.filter((row) => !shown.has(row.id))], hasMore: page.hasMore }
}
