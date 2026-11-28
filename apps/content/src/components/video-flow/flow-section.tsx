import * as React from "react"

import type { CrmFrame } from "@/components/crm/crm-frame"
import { ListHeader } from "@/components/content-app/list-header"
import { PanelReopenButton } from "@/components/shared/three-panels"
import { ErrorRow } from "@/components/ui/error-row"
import { WorkspacePanel } from "@/components/ui/resizable"
import { LoadingRow } from "@/components/ui/loading-row"
import { getFlow, getFlowErrorMessage, getFlowRun, listFlowRuns, listFlows, loadFlowKindPrices } from "@/lib/api/video/flow"
import { useLoad } from "@/lib/hooks/use-load"
import { useWideScreen } from "@/lib/layout/wide-screen"
import { flowProjectTarget } from "@/lib/video/flow/flow-place"
import { FLOW_NOT_FOUND_MESSAGE, FLOW_RUN_NOT_FOUND_MESSAGE, type FlowRunListItem } from "@/lib/video/flow/flows"
import { flowTabOf, type FlowSearch } from "@/lib/video/flow/flow-search"

import { FlowBuilder } from "./flow-builder"
import { FlowPlaceProvider, flowRowPlace, useFlowGo, type FlowPlace } from "./flow-place"
import { FlowsTab } from "./flows-tab"
import { RunStepsPage } from "./run-steps"
import { RunsTab } from "./runs-tab"

/**
 * The Projects dashboard's Flow row (workspace/docs/flow.md, "Where it is";
 * Tyler, 28 Nov 2026: "I want to merge flow to projects", then "One Flow row,
 * two tabs"). Its middle has Flows and Runs as tabs, first in each table's
 * header as Viral's lists are; Edit flow flips the middle to the builder and
 * a run to its steps page, in place, as Flow's own dashboard did.
 *
 * Each list is read when it shows, so the row carries no count. The builder
 * and a run's steps read their flow or run afresh each time they open, so a
 * canvas is never drawn from an older copy.
 */
export function FlowSection({ search, frame, tabs }: { search: FlowSearch; frame: CrmFrame; tabs: React.ReactNode }) {
  // Bumped after a flow or run is made, changed or deleted, so the list showing reads again.
  const [listRead, setListRead] = React.useState(0)
  const place = React.useMemo(
    () =>
      flowRowPlace(async () => {
        setListRead((read) => read + 1)
      }),
    []
  )
  const tab = flowTabOf(search)
  let content: React.ReactNode
  if (tab === "flows" && search.edit) {
    content = <FlowEditPage key={`builder:${search.edit}`} flowId={search.edit} search={search} frame={frame} tabs={tabs} />
  } else if (tab === "flows") {
    content = <FlowsList key="flows" listRead={listRead} search={search} frame={frame} tabs={tabs} />
  } else if (search.run) {
    content = <FlowRunPage key={`run:${search.run}`} runId={search.run} search={search} frame={frame} tabs={tabs} />
  } else {
    content = <RunsList key="runs" listRead={listRead} search={search} frame={frame} tabs={tabs} />
  }
  return <FlowPlaceProvider value={place}>{content}</FlowPlaceProvider>
}

/**
 * A project's Flow tab: the runs started from the project or saved into it,
 * newest first, with Run a flow in the header, and a run's steps in place of
 * the table (Tyler, 28 Nov 2026: "This project's runs", and of Run a flow,
 * "In the project's Flow tab"). A run's arrow comes back to this table.
 */
export function FlowProjectPane({
  projectId,
  search,
  lead,
  end,
  runFlow,
  frame,
}: {
  projectId: string
  search: FlowSearch
  /** What the one header starts with: the reopen button and the project's controls. */
  lead: React.ReactNode
  /** The project's ⋮, before the right panel's reopen button. */
  end: React.ReactNode
  /** Run a flow, the header's button. */
  runFlow: React.ReactNode
  frame: CrmFrame
}) {
  const [listRead, setListRead] = React.useState(0)
  const place = React.useMemo<FlowPlace>(
    () => projectPlace(projectId, async () => setListRead((read) => read + 1)),
    [projectId]
  )
  const content = search.run ? (
    <FlowRunPage key={`run:${search.run}`} runId={search.run} search={search} frame={frame} tabs={lead} />
  ) : (
    <RunsList key="runs" listRead={listRead} search={search} frame={frame} tabs={lead} end={end} primary={runFlow} projectId={projectId} />
  )
  return <FlowPlaceProvider value={place}>{content}</FlowPlaceProvider>
}

function projectPlace(projectId: string, refresh: () => Promise<void>): FlowPlace {
  return {
    ...flowRowPlace(refresh),
    projectId,
    target: (search) => flowProjectTarget(projectId, search),
    runBack: () => ({ search: { tab: "runs" }, label: "Back to the runs" }),
  }
}

/** The middle while a list, a flow or a run is read, or what went wrong, under the tabs. */
function Waiting({
  tabs,
  label,
  error,
  onRetry,
  frame,
  right,
  bare = false,
}: {
  tabs: React.ReactNode
  label: string
  error: string | null
  onRetry: () => void
  frame: CrmFrame
  right: { label: string; showLabel: string }
  /**
   * Drawn on its own card, as the builder's middle is on a wide screen. The
   * frame draws a bare middle in another box, so waiting in the same shape as
   * what comes next keeps the middle from being drawn afresh, and read again,
   * the moment it arrives.
   */
  bare?: boolean
}) {
  const content = (
    <div className="@container flex min-h-0 flex-1 flex-col">
      <ListHeader tabs={tabs} search={null} massSelect={null} menuLabel="More" end={<PanelReopenButton side="right" label={right.showLabel} />} />
      {error ? <ErrorRow message={error} onRetry={onRetry} className="p-4" /> : <LoadingRow label={label} />}
    </div>
  )
  return frame({
    ids: [],
    bare,
    middle: bare ? <WorkspacePanel className="flex flex-col">{content}</WorkspacePanel> : content,
    right: { ...right, content: <LoadingRow label={label} /> },
  })
}

function FlowsList({ listRead, search, frame, tabs }: { listRead: number; search: FlowSearch; frame: CrmFrame; tabs: React.ReactNode }) {
  const read = useLoad(listFlows, getFlowErrorMessage, { keys: [listRead], remember: "content-flow-flows" })
  const right = { label: "Flow", showLabel: "Show the flow" }
  if (!read.data) return <Waiting tabs={tabs} label="Reading your flows" error={read.error} onRetry={read.retry} frame={frame} right={right} />
  return (
    <FlowsTab
      flows={read.data.flows}
      search={search}
      heading={tabs}
      headingEnd={<PanelReopenButton side="right" label={right.showLabel} />}
      frame={frame}
    />
  )
}

/** The projects that have a run, for Runs' Filter: saved into or started from. */
function projectsOf(runs: FlowRunListItem[]) {
  const named = new Map<string, string>()
  for (const run of runs) {
    if (run.projectId && run.projectName) named.set(run.projectId, run.projectName)
    if (run.startedProjectId && run.startedProjectName) named.set(run.startedProjectId, run.startedProjectName)
  }
  return [...named].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name))
}

function RunsList({
  listRead,
  search,
  frame,
  tabs,
  end,
  primary,
  projectId,
}: {
  listRead: number
  search: FlowSearch
  frame: CrmFrame
  tabs: React.ReactNode
  end?: React.ReactNode
  primary?: React.ReactNode
  /** One project's runs, on its Flow tab; none is every run, on the Flow row. */
  projectId?: string
}) {
  const read = useLoad(() => listFlowRuns(projectId), getFlowErrorMessage, {
    keys: [listRead, projectId ?? ""],
    remember: projectId ? `content-flow-runs:${projectId}` : "content-flow-runs",
  })
  const right = { label: "Run", showLabel: "Show the run" }
  const reopen = (
    <>
      {end}
      <PanelReopenButton side="right" label={right.showLabel} />
    </>
  )
  if (!read.data) {
    return <Waiting tabs={tabs} label={projectId ? "Reading this project's runs" : "Reading your runs"} error={read.error} onRetry={read.retry} frame={frame} right={right} />
  }
  return (
    <RunsTab
      runs={read.data}
      search={search}
      heading={tabs}
      headingEnd={reopen}
      frame={frame}
      primary={primary}
      filterProjects={projectId ? null : projectsOf(read.data)}
    />
  )
}

/** Leaves an address naming a flow or run that is gone for its table, as Flow's dashboard did. */
function useLeaveWhenGone(gone: boolean, to: FlowSearch) {
  const go = useFlowGo()
  const leave = React.useRef(to)
  React.useEffect(() => {
    if (gone) go(leave.current, { replace: true })
  }, [gone, go])
}

function FlowEditPage({ flowId, search, frame, tabs }: { flowId: string; search: FlowSearch; frame: CrmFrame; tabs: React.ReactNode }) {
  const read = useLoad(() => Promise.all([getFlow(flowId), loadFlowKindPrices()]), getFlowErrorMessage, { keys: [flowId] })
  useLeaveWhenGone(read.error === FLOW_NOT_FOUND_MESSAGE, search.q ? { q: search.q } : {})
  // The builder's middle is bare on a wide screen (`flow-builder.tsx`), so it waits bare there too.
  const wide = useWideScreen()
  if (!read.data) {
    return (
      <Waiting
        tabs={tabs}
        label="Reading the flow"
        error={read.error}
        onRetry={read.retry}
        frame={frame}
        right={{ label: "Node", showLabel: "Show the node" }}
        bare={wide}
      />
    )
  }
  const [flow, prices] = read.data
  return (
    <FlowBuilder
      flow={flow}
      prices={prices}
      search={search}
      headingEnd={<PanelReopenButton side="right" label="Show the node" />}
      frame={frame}
    />
  )
}

function FlowRunPage({ runId, search, frame, tabs }: { runId: string; search: FlowSearch; frame: CrmFrame; tabs: React.ReactNode }) {
  const read = useLoad(() => getFlowRun(runId), getFlowErrorMessage, { keys: [runId] })
  useLeaveWhenGone(read.error === FLOW_RUN_NOT_FOUND_MESSAGE, { tab: "runs" })
  const right = { label: "Step", showLabel: "Show the step" }
  if (!read.data) {
    return <Waiting tabs={tabs} label="Reading the run" error={read.error} onRetry={read.retry} frame={frame} right={right} />
  }
  return <RunStepsPage initial={read.data} search={search} headingEnd={<PanelReopenButton side="right" label={right.showLabel} />} frame={frame} />
}
