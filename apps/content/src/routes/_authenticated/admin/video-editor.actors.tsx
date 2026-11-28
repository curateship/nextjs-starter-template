import { createFileRoute, redirect } from "@tanstack/react-router"

import { readOneOf } from "@/lib/nav/list-search"
import { NAMED_ASSET_KINDS } from "@/lib/video/assets"

/**
 * The Actors page's old address. Actors is Assets now, a row of the Projects
 * dashboard and a tab of every project (`workspace/docs/assets.md`; Tyler,
 * 28 Nov 2026: "Merge actor to project. Change "Actor" to "Assets""), so a
 * bookmark lands there on the same kind it named.
 */
export const Route = createFileRoute("/_authenticated/admin/video-editor/actors")({
  validateSearch: (search: Record<string, unknown>) => ({
    tab: readOneOf(search.tab, NAMED_ASSET_KINDS),
  }),
  beforeLoad: ({ search }) => {
    throw redirect({ to: "/admin/projects", search: { section: "assets", asset: search.tab }, replace: true })
  },
})
