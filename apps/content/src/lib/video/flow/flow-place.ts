import type { FlowSearch } from "./flow-search"

/**
 * Where a Flow address leads (workspace/docs/flow.md, "Where it is"). Flow has
 * no dashboard of its own since 28 Nov 2026 (Tyler: "I want to merge flow to
 * projects"):
 *
 * - **The Projects dashboard's Flow row**, `/admin/projects?section=flow`,
 *   with Flows and Runs as tabs and the builder and a run's steps in place.
 * - **A project's Flow tab**, `/admin/projects/<id>?pane=flow`: that
 *   project's runs and a run's steps. A flow's canvas is the Flow row's, so
 *   an address naming one from a project goes there.
 *
 * `projectId` is the project page the address opens on, or null for the
 * Projects dashboard.
 */
export type FlowTarget =
  | { projectId: null; search: FlowSearch & { section: "flow" } }
  | { projectId: string; search: FlowProjectSearch }

/** What a project's Flow tab keeps in its address. */
export type FlowProjectSearch = { pane: "flow"; run?: string; step?: string; open?: string; q?: string }

/** The Flow row's address on the Projects dashboard. */
export function flowRowTarget(search: FlowSearch): FlowTarget {
  return { projectId: null, search: { section: "flow", ...search } }
}

/**
 * The address inside a project: its runs and a run's steps on its Flow tab,
 * anything about flows themselves on the Flow row.
 */
export function flowProjectTarget(projectId: string, search: FlowSearch): FlowTarget {
  if (search.tab !== "runs") return flowRowTarget(search)
  const kept: FlowProjectSearch = { pane: "flow" }
  if (search.run) kept.run = search.run
  if (search.step) kept.step = search.step
  if (search.open) kept.open = search.open
  if (search.q) kept.q = search.q
  return { projectId, search: kept }
}

/** A project's Flow tab address read back as Flow's own, always Runs. */
export function flowSearchOfProject(search: { run?: string; step?: string; open?: string; q?: string }): FlowSearch {
  return {
    tab: "runs",
    ...(search.run ? { run: search.run } : {}),
    ...(search.step ? { step: search.step } : {}),
    ...(search.open ? { open: search.open } : {}),
    ...(search.q ? { q: search.q } : {}),
  }
}
