import { createFileRoute, getRouteApi, Navigate, redirect } from "@tanstack/react-router"

import { tradePageTitle, useTradePageTitle } from "@/app/page-title"
import { CopyTradeDashboard, type CopyTradeLoaded } from "@/components/copy-trade/copy-trade-dashboard"
import { routeErrorComponent } from "@/components/shell/route-error"
import {
  countMyCopies,
  countTraders,
  getCopyTradeErrorMessage,
  loadCopyTradeLayout,
  loadMyCopies,
  loadTraders,
} from "@/lib/api/trade/copy-trade"
import {
  copyTradeViewOf,
  readCopyTradeSearch,
  traderFiltersOf,
  type CopyTradeSearch,
} from "@/lib/copy-trade/copy-trade-search"
import { traderListOf } from "@/lib/copy-trade/filters"
import { shortAddress, traderName } from "@/lib/copy-trade/trader-names"

const authenticatedRoute = getRouteApi("/_authenticated")

/**
 * The Copy trade dashboard: the Hyperliquid traders worth copying, and the
 * copies running (Tyler, 30 Dec 2026). `src/lib/copy-trade/copy-trade-search.ts`
 * says what each address key means. Admins only: "Admins only for now".
 */
export const Route = createFileRoute("/_authenticated/copy-trade")({
  validateSearch: readCopyTradeSearch,
  // The section and its filters. What is open reads nothing here, so Back to
  // the table is instant. Nor does sorting Winners, which is all in the browser.
  loaderDeps: ({ search }) => {
    const filters = traderFiltersOf(search)
    return {
      view: copyTradeViewOf(search),
      filters,
      order: traderListOf(filters) === "winners" ? {} : { sort: search.sort, dir: search.dir, page: search.page },
    }
  },
  // Kept for no time once the dashboard is left, so coming back reads fresh.
  gcTime: 0,
  loader: async ({ deps, parentMatchPromise }) => {
    const parent = await parentMatchPromise
    if (parent.loaderData?.user.role !== "admin") throw redirect({ to: "/home", replace: true })
    return loadCopyTrade(deps)
  },
  head: ({ matches }) => ({ meta: [{ title: tradePageTitle(matches, "Copy trade") }] }),
  component: CopyTradeRoute,
  errorComponent: routeErrorComponent(getCopyTradeErrorMessage),
})

async function loadCopyTrade({
  view,
  filters,
  order,
}: {
  view: ReturnType<typeof copyTradeViewOf>
  filters: ReturnType<typeof traderFiltersOf>
  order: Parameters<typeof loadTraders>[1]
}): Promise<CopyTradeLoaded> {
  if (view === "traders") {
    const [list, copying] = await Promise.all([loadTraders(filters, order), countMyCopies()])
    return { view, ranked: list.state.ranked, copying, list }
  }
  if (view === "copying") {
    const [{ rows, hearing }, ranked] = await Promise.all([loadMyCopies(), countTraders()])
    const copying = rows.filter((copy) => copy.status !== "stopped").length
    return { view, ranked, copying, copies: rows, hearing }
  }
  const [layout, ranked, copying] = await Promise.all([loadCopyTradeLayout(), countTraders(), countMyCopies()])
  return { view, ranked, copying, layout }
}

/** "0x85ec…2052 · Copy trade" while a trader or a copy fills the middle, "Copy trade" otherwise. */
function titleOf(search: CopyTradeSearch, loaded: CopyTradeLoaded): string {
  if (loaded.view === "overview" || !search.full || !search.open) return "Copy trade"
  if (loaded.view === "copying") {
    const copy = loaded.copies.find((one) => one.id === search.open)
    return copy ? `Copy of ${traderName(copy)} · Copy trade` : "Copy trade"
  }
  const row = loaded.list.rows.find((one) => one.address === search.open)
  return `${row ? traderName(row) : shortAddress(search.open)} · Copy trade`
}

function CopyTradeRoute() {
  const { user } = authenticatedRoute.useLoaderData()
  const search = Route.useSearch()
  const loaded = Route.useLoaderData()
  useTradePageTitle(titleOf(search, loaded))
  if (user.role !== "admin") return <Navigate to="/home" replace />
  return <CopyTradeDashboard loaded={loaded} search={search} />
}
