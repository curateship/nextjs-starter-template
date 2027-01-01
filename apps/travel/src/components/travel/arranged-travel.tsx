import type * as React from "react"
import { getRouteApi } from "@tanstack/react-router"

import { ArrangedHereProvider } from "@/components/shared/table-columns"

const authenticatedRoute = getRouteApi("/_authenticated")

/**
 * Travel's tables and footers, arranged by each person for themselves. Members
 * use Trips too, and the site's own settings are saved by admins only.
 */
export function ArrangedTravel({ children }: { children: React.ReactNode }) {
  const { user, workspaces } = authenticatedRoute.useLoaderData()
  const site = workspaces.workspaces.find((workspace) => workspace.active) ?? workspaces.workspaces[0]
  // Saved in every browser under this name, so it is never changed.
  return <ArrangedHereProvider storageKey={`travel-arranged:${user.id}:${site?.id ?? ""}`}>{children}</ArrangedHereProvider>
}
