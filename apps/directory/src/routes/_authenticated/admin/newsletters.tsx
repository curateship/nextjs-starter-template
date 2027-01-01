import { createFileRoute, getRouteApi, redirect } from "@tanstack/react-router"

import { SiteSettingsProvider } from "@/components/directory/dashboard-settings/site-settings"
import { loadNewsletterSection } from "@/components/newsletters/dashboard/load-section"
import { NewslettersDashboard } from "@/components/newsletters/dashboard/newsletters-dashboard"
import { routeErrorComponent } from "@/components/shell/route-error"
import { dashboardTitle } from "@/lib/api/directory/page-title"
import { getNewsletterErrorMessage } from "@/lib/api/newsletters/errors"
import { restoreDashboardPlace } from "@/lib/layout/dashboard-place"
import { NEWSLETTER_PLACE_KEY } from "@/lib/newsletters/dashboard-page"
import {
  newsletterListLabel,
  readNewsletterSearch,
  withoutUnknownNewsletterSection,
} from "@/lib/newsletters/dashboard-search"

/**
 * The Newsletters dashboard (task newsletters/01, Part 4). `?open=<id>` opens one
 * newsletter, template or subscriber, and `?at=<block>` goes to a block of it.
 * `src/lib/newsletters/dashboard-search.ts` says what the address holds.
 */
export const Route = createFileRoute("/_authenticated/admin/newsletters")({
  // Drawn in the browser only, as every three-panel dashboard here is.
  ssr: false,
  beforeLoad: ({ search, location, matches, cause }): void => {
    const cleaned = withoutUnknownNewsletterSection(search as Record<string, unknown>)
    if (cleaned) throw redirect({ to: "/admin/newsletters", search: cleaned, replace: true })
    restoreDashboardPlace(NEWSLETTER_PLACE_KEY, { search, location, matches, cause })
  },
  validateSearch: readNewsletterSearch,
  // Everything except the open record: it loads itself, so opening one never reads the list underneath again.
  // The address is read again, because the router keeps words `validateSearch` dropped, like `?tab=nothing`.
  loaderDeps: ({ search }) => {
    const { open: _open, setting: _setting, at: _at, ...rest } = readNewsletterSearch(search)
    return rest
  },
  loader: ({ deps }) => loadNewsletterSection(deps),
  head: async ({ match, matches }) => ({ meta: [await dashboardTitle("Newsletters", newsletterListLabel(match.search), matches)] }),
  component: AdminNewslettersRoute,
  errorComponent: routeErrorComponent(getNewsletterErrorMessage),
})

const authenticatedRoute = getRouteApi("/_authenticated")

function AdminNewslettersRoute() {
  const { user } = authenticatedRoute.useLoaderData()
  return (
    <SiteSettingsProvider>
      <NewslettersDashboard loaded={Route.useLoaderData()} search={readNewsletterSearch(Route.useSearch())} myAddress={user.email} />
    </SiteSettingsProvider>
  )
}
