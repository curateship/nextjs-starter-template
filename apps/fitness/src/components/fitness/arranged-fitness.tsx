import type * as React from "react"
import { getRouteApi } from "@tanstack/react-router"

import { ArrangedHereProvider } from "@/components/shared/table-columns"

const authenticatedRoute = getRouteApi("/_authenticated")

/**
 * Fitness's tables and footers, arranged by each person for themselves.
 * Members train here too, and the site's own settings are saved by admins only.
 */
export function ArrangedFitness({ children }: { children: React.ReactNode }) {
  const { user, workspaces } = authenticatedRoute.useLoaderData()
  const site = workspaces.workspaces.find((workspace) => workspace.active) ?? workspaces.workspaces[0]
  // Saved in every browser under this name, so it is never changed.
  return <ArrangedHereProvider storageKey={`fitness-arranged:${user.id}:${site?.id ?? ""}`}>{children}</ArrangedHereProvider>
}
