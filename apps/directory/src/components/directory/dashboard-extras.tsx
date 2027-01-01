import { Link } from "@tanstack/react-router"

import { loadPageOff, saveCoverEverywhere, type DashboardPagePath } from "@/lib/api/directory/dashboard-extras"
import { useLoad } from "@/lib/hooks/use-load"

/** What the eight content dashboards add to the shell's frame (`shared/three-panel/dashboard.tsx`), the same on each. */

/** "Use on every dashboard", under the pictures of Cover photo in the left ⋮. */
export const COVER_EVERYWHERE = {
  description:
    "Listings, Events, Jobs, Posts, Real estate, People, City tracker and Newsletters all get this cover, in place of the one each has now.",
  work: saveCoverEverywhere,
}

/**
 * The line above a list whose public page is switched off, with the way to its
 * switch. Read again whenever the list is.
 */
export function usePageOffNotice(path: DashboardPagePath, name: string, loaded: unknown) {
  const off = useLoad(() => loadPageOff(path), String, { keys: [path, loaded] })
  if (!off.data) return null
  return (
    <p className="shrink-0 border-b bg-amber-500/10 px-4 py-2 text-sm">
      The {name} page is switched off, so visitors can't see it.{" "}
      <Link
        to="/admin/dashboard"
        search={{ tab: "pages", group: "system", open: path }}
        className="font-medium underline underline-offset-2"
      >
        Open its switch
      </Link>
    </p>
  )
}
