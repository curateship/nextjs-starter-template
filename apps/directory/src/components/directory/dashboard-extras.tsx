import { SettingLink } from "@/components/directory/setting-link"
import { useSiteSettings } from "@/components/directory/dashboard-settings/site-settings"
import { saveCoverEverywhere } from "@/lib/api/directory/dashboard-extras"
import type { DashboardPagePath } from "@/lib/directory/page-words"

/** What the eight content dashboards add to the shell's frame (`shared/three-panel/dashboard.tsx`), the same on each. */

/** "Use on every dashboard", under the pictures of Cover photo in the left ⋮. */
export const COVER_EVERYWHERE = {
  description:
    "Listings, Events, Jobs, Posts, Real estate, People, City tracker and Newsletters all get this cover, in place of the one each has now.",
  work: saveCoverEverywhere,
}

/** The line above a list whose public page is switched off. Its link opens the Page row of this dashboard's ⋮. */
export function usePageOffNotice(path: DashboardPagePath, name: string) {
  const { data } = useSiteSettings()
  if (data?.pages[path] !== "off") return null
  return (
    <p className="shrink-0 border-b bg-amber-500/10 px-4 py-2 text-sm">
      The {name} page is switched off, so visitors can&apos;t see it. <SettingLink setting="page">Open its switch</SettingLink>
    </p>
  )
}
