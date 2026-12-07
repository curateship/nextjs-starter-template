import * as React from "react"
import { useSearch } from "@tanstack/react-router"

import type { ProjectTab } from "@/components/content-app/project-top"
import { keptKey, useKept, useKeptOwner } from "@/lib/content-app/kept-in-browser"
import type { Network } from "@/lib/social/networks"
import type { ProjectRouteSearch } from "@/lib/social/project-address"

/**
 * Each of a project's tabs keeps its own place while you move between them
 * (`workspace/docs/coming-back.md`; polish batch 2): Promote comes back on the
 * network, list and post it showed, and each network on its own; Accounts,
 * Assets and Flow on their own search and open row. A project opened from its
 * row still opens on Content (Tyler, 27 Nov 2026), and pressing a tab already
 * showing does nothing, as before.
 *
 * Kept in this browser per person and per project. The route's search reader
 * checks every value of a kept address.
 */

type Places = Record<string, ProjectRouteSearch>

const isPlaces = (value: unknown): value is Places =>
  Boolean(value) &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  Object.values(value as object).every((each) => Boolean(each) && typeof each === "object" && !Array.isArray(each))

/** Never kept: New post with a failed post's words is a one-time move. */
function placeOf(search: Record<string, unknown>): ProjectRouteSearch {
  return Object.fromEntries(
    Object.entries(search).filter(([key, value]) => value !== undefined && key !== "newPost" && key !== "account")
  ) as ProjectRouteSearch
}

export function useProjectTabPlaces(projectId: string, tab: ProjectTab, network: Network | null) {
  const owner = useKeptOwner()
  const search = useSearch({ strict: false }) as Record<string, unknown>
  const [places, setPlaces] = useKept<Places>(keptKey("project-tab-places", owner, projectId), {}, isPlaces)
  const json = JSON.stringify(placeOf(search))
  React.useEffect(() => {
    const place = JSON.parse(json) as ProjectRouteSearch
    // Promote's place is kept twice: as the tab's, and as its network's own.
    const keys = tab === "promote" ? ["promote", ...(network ? [`promote:${network}`] : [])] : [tab]
    setPlaces((previous) => ({ ...previous, ...Object.fromEntries(keys.map((key) => [key, place])) }))
  }, [json, tab, network, setPlaces])
  return React.useCallback((key: string): ProjectRouteSearch | null => places[key] ?? null, [places])
}
