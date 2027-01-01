import { createFileRoute, redirect } from "@tanstack/react-router"

import { SiteSettingsProvider } from "@/components/directory/dashboard-settings/site-settings"
import { loadPostsSection } from "@/components/posts/posts-dashboard/load-section"
import { PostsDashboard } from "@/components/posts/posts-dashboard/posts-dashboard"
import { routeErrorComponent } from "@/components/shell/route-error"
import { dashboardTitle } from "@/lib/api/directory/page-title"
import { getPostErrorMessage } from "@/lib/api/posts/posts"
import { restoreDashboardPlace } from "@/lib/layout/dashboard-place"
import {
  POSTS_PLACE_KEY,
  POSTS_SECTION_LABELS,
  postsSectionOf,
  readPostsDashboardSearch,
  withoutOldPostsAddress,
} from "@/lib/posts/posts-dashboard-search"

/**
 * The Posts dashboard (task posts/01, Part 1): Admin → Posts as one
 * three-panel dashboard, as Events is. `?open=<id>` still opens one post, and
 * `?status=draft` lands on the Writing tab, so links made to the old Posts
 * page keep working. `src/lib/posts/posts-dashboard-search.ts` says what the
 * address holds.
 */
export const Route = createFileRoute("/_authenticated/admin/posts")({
  // Drawn in the browser only, as the Events and Listings dashboards are.
  ssr: false,
  beforeLoad: ({ search, location, matches, cause }): void => {
    const cleaned = withoutOldPostsAddress(search as Record<string, unknown>)
    if (cleaned) throw redirect({ to: "/admin/posts", search: cleaned, replace: true })
    restoreDashboardPlace(POSTS_PLACE_KEY, { search, location, matches, cause })
  },
  validateSearch: readPostsDashboardSearch,
  // Everything except `open`: a record loads itself, so opening one never
  // reads the list underneath again.
  loaderDeps: ({ search: { open: _open, setting: _setting, ...rest } }) => rest,
  loader: ({ deps }) => loadPostsSection(deps),
  head: async ({ match, matches }) => ({ meta: [await dashboardTitle("Posts", POSTS_SECTION_LABELS[postsSectionOf(match.search)], matches)] }),
  component: AdminPostsRoute,
  errorComponent: routeErrorComponent(getPostErrorMessage),
})

function AdminPostsRoute() {
  return (
    <SiteSettingsProvider>
      <PostsDashboard loaded={Route.useLoaderData()} search={Route.useSearch()} />
    </SiteSettingsProvider>
  )
}
