import * as React from "react"

import type { AdminAttention } from "@/lib/api/project/admin-dashboard"
import { loadNeedsYou } from "@/lib/api/project/team-running"
import { useLoaded } from "@/lib/project/use-loaded"

const NOTHING: AdminAttention = { tasks: [], heading: {}, asks: {}, handTo: {}, howLong: {} }

/**
 * One team's Needs you tab, loaded beside the page because it reads every
 * task's history. Only the site admin has it, so for anyone else nothing is asked.
 */
export function useNeedsYou(teamId: string | undefined, enabled: boolean, reload: unknown) {
  const load = React.useCallback(async () => (enabled ? loadNeedsYou(teamId) : NOTHING), [enabled, teamId])
  return useLoaded(load, reload)
}
