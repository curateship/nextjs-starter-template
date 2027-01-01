import * as React from "react"
import { useRouter } from "@tanstack/react-router"

import type { CoverEverywhere } from "@/components/shared/notes/page-rows"
import { loadCoverReach, saveCoverEverywhere } from "@/lib/api/project/admin-dashboard"
import { plural } from "@/lib/format/plural"
import { getProjectErrorMessage } from "@/lib/project/errors"

/**
 * "Use on every dashboard" under a cover's tiles (Shell look, part 27): every
 * project, every team and the site admin's own My dashboard get this cover. An
 * employee's own page keeps the one they picked. Its question says how many
 * change, read as the settings open.
 */
export function useCoverEverywhere(): CoverEverywhere {
  const router = useRouter()
  const [reach, setReach] = React.useState<{ projects: number; teams: number } | null>(null)
  React.useEffect(() => {
    let live = true
    loadCoverReach().then(
      (next) => live && setReach(next),
      // The question still asks, without the numbers.
      () => undefined
    )
    return () => {
      live = false
    }
  }, [])
  const which = reach
    ? `${reach.projects} ${plural(reach.projects, "project")} and ${reach.teams} ${plural(reach.teams, "team")}`
    : "every project and every team"
  return {
    description: `It replaces the cover of ${which}, and of your own My dashboard. Employees' own pages keep theirs.`,
    describeError: getProjectErrorMessage,
    work: async ({ coverUrl, coverImages }) => {
      await saveCoverEverywhere({ coverUrl: coverUrl ?? "", coverImages })
      await router.invalidate()
    },
  }
}
