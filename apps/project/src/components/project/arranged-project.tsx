import * as React from "react"
import { getRouteApi } from "@tanstack/react-router"

import { ArrangedHereProvider } from "@/components/shared/table-columns"

const authenticatedRoute = getRouteApi("/_authenticated")

/** The columns a table starts without (Shell look, part 64). The ⋮ at the end of its headings shows them. */
const STARTS_HIDDEN = { "project-projects": { order: [], hidden: ["category", "due"] } }

/** Writes them down before the tables first read them. A table somebody has arranged is left as it is. */
function startHidden(storageKey: string) {
  if (typeof window === "undefined") return
  try {
    const kept = (JSON.parse(window.localStorage.getItem(storageKey) ?? "null") ?? {}) as { columns?: object }
    const columns = { ...STARTS_HIDDEN, ...kept.columns }
    if (Object.keys(columns).length === Object.keys(kept.columns ?? {}).length) return
    window.localStorage.setItem(storageKey, JSON.stringify({ ...kept, columns }))
  } catch {
    // A browser that won't store it shows every column.
  }
}

/**
 * Project's tables and footers, arranged by each person for themselves, in
 * their own browser. Employees use these dashboards too, and the site's own
 * settings are saved by admins only.
 */
export function ArrangedProject({ children }: { children: React.ReactNode }) {
  const { user, workspaces } = authenticatedRoute.useLoaderData()
  const site = workspaces.workspaces.find((workspace) => workspace.active) ?? workspaces.workspaces[0]
  // Saved in every browser under this name, so it is never changed.
  const storageKey = `project-arranged:${user.id}:${site?.id ?? ""}`
  return <Arranged key={storageKey} storageKey={storageKey}>{children}</Arranged>
}

function Arranged({ storageKey, children }: { storageKey: string; children: React.ReactNode }) {
  React.useState(() => startHidden(storageKey))
  return <ArrangedHereProvider storageKey={storageKey}>{children}</ArrangedHereProvider>
}
