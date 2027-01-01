import { readPageSize } from "@/lib/content-app/page-size"
import { readPage } from "@/lib/nav/list-search"

/**
 * What Flow keeps in the address (workspace/docs/flow.md), on the Projects
 * dashboard's Flow row and on a project's Flow tab (`flow-place.ts`).
 *
 * - `tab`: Flows (left out) or Runs, the Flow row's two tabs.
 * - `open`: the flow or run picked in the table, shown on the right.
 * - `edit`: the flow open in the builder, which takes the middle.
 * - `node`: the node picked on the builder's canvas.
 * - `run`: the run open on its steps page, which takes the middle.
 * - `step`: the step picked on the steps page.
 * - `project`: Runs' Filter, one project's runs.
 * - `q`: the table's search.
 * - `page` and `size`: the table's page, and how many rows it has.
 */
export const FLOW_TABS = ["flows", "runs"] as const
export type FlowTab = (typeof FLOW_TABS)[number]

export const FLOW_TAB_LABELS: Record<FlowTab, string> = { flows: "Flows", runs: "Runs" }

export type FlowSearch = {
  tab?: "runs"
  open?: string
  edit?: string
  node?: string
  run?: string
  step?: string
  project?: string
  q?: string
  page?: number
  size?: number
}

function text(value: unknown, max: number) {
  return typeof value === "string" && value.trim() ? value.trim().slice(0, max) : undefined
}

export function readFlowSearch(search: Record<string, unknown>): FlowSearch {
  const tab = search.tab === "runs" ? "runs" : undefined
  const read: FlowSearch = {
    tab,
    open: text(search.open, 36),
    edit: tab ? undefined : text(search.edit, 36),
    node: tab ? undefined : text(search.node, 64),
    run: tab ? text(search.run, 36) : undefined,
    step: tab ? text(search.step, 36) : undefined,
    project: tab ? text(search.project, 36) : undefined,
    q: text(search.q, 120),
    page: readPage(search.page),
    size: readPageSize(search.size),
  }
  return Object.fromEntries(Object.entries(read).filter(([, value]) => value !== undefined)) as FlowSearch
}

export function flowTabOf(search: FlowSearch): FlowTab {
  return search.tab === "runs" ? "runs" : "flows"
}
