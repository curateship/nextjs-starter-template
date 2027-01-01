import * as React from "react"
import { HistoryIcon, PlayIcon } from "lucide-react"

import { EmptyLine, EmptyLineButton, InView } from "@/components/content-app/empty-line"
import { type ListFilter, useListFilters } from "@/components/content-app/list-filters"
import { useLocalList } from "@/components/content-app/local-list"
import { PageList } from "@/components/content-app/page-list"
import type { CrmFrame } from "@/components/crm/crm-frame"
import type { RecordAction } from "@/components/shared/record-footer"
import { StatusLabel } from "@/components/shared/status-label"
import { NoMatches } from "@/components/shared/three-panel/list-parts"
import { deleteAction, useRecordWork } from "@/components/shared/three-panel/record-actions"
import { Hint } from "@/components/social/hint"
import { deleteFlowRuns, getFlowErrorMessage, type FlowRunListItem } from "@/lib/api/video/flow"
import { deleteEach } from "@/lib/content-app/delete-each"
import { listTimeText } from "@/lib/content-app/list-time"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { daysBetween, formatClockTime, formatDateTime } from "@/lib/format/format-time"
import type { FlowSearch } from "@/lib/video/flow/flow-search"
import { FLOW_RUN_STATUS_LABELS } from "@/lib/video/flow/run-shape"
import { RUN_TONES, runProjectWords } from "@/lib/video/flow/run-view"
import { formatCents } from "@/lib/video/project-spend"

import { useFlowGo, useFlowPlace } from "./flow-place"
import { RunPanel } from "./run-panel"

type RunSort = "flow" | "project" | "status" | "started"
const SORTS: readonly RunSort[] = ["flow", "project", "status", "started"]
const startsOn = (column: RunSort) => (column === "started" ? "desc" : "asc")

/**
 * When a run started, with its time, so two runs of one flow on one day can be told apart (Tyler, 19 Dec 2026,
 * picking "Flow runs show their time"): "5 minutes ago" inside the hour, then "Today, 3:42 PM" and "Nov 28, 3:42 PM".
 */
function runTimeWords(createdAt: string): string {
  const at = new Date(createdAt)
  const now = new Date()
  if (now.getTime() - at.getTime() < 3_600_000) return listTimeText(at, now)
  return `${daysBetween(at, now) === 0 ? "Today" : listTimeText(at, now)}, ${formatClockTime(at)}`
}

/** Runs' Filter value for the runs with no project, saved or started from. */
const NO_PROJECT = "none"

/** Whether the run belongs to the project Filter picked: saved into it or started from it. */
function inFilteredProject(run: FlowRunListItem, project: string | undefined) {
  if (!project) return true
  if (project === NO_PROJECT) return !run.projectId && !run.startedProjectId
  return run.projectId === project || run.startedProjectId === project
}

const NOUN = { one: "run", many: "runs" }
const nameOf = (run: FlowRunListItem) => run.flowName

/**
 * The Runs tab: every run, newest first, in the shared list. One click shows a
 * run on the right, where it is renamed, and a double click opens its steps in
 * the middle (Tyler, 28 Nov 2026). Runs only come from Run on a flow, so the
 * Flow row has no New button; a project's Flow tab hands in its Run a flow as
 * `primary`. On the Flow row, Filter picks one project's runs
 * (`filterProjects`); a project's tab lists only its own.
 */
export function RunsTab({
  runs,
  search,
  heading,
  frame,
  primary,
  onRunFlow,
  filterProjects = null,
}: {
  runs: FlowRunListItem[]
  search: FlowSearch
  heading: React.ReactNode
  frame: CrmFrame
  /** Run a flow, on a project's Flow tab. */
  primary?: React.ReactNode
  /** Opens it, for the empty list's own button. */
  onRunFlow?: () => void
  /** The projects Filter offers, on the Flow row; null where the list is one project's already. */
  filterProjects?: { id: string; name: string }[] | null
}) {
  const go = useFlowGo()
  const { refresh, projectId: placeProject } = useFlowPlace()
  const q = search.q ?? ""
  const project = filterProjects ? search.project : undefined
  const { sort, direction, toggleSort, usualSort, resetSort } = useRememberedTableSort<RunSort>("content-flow-runs", SORTS, { sort: "started", direction: "desc" }, startsOn)
  const rows = React.useMemo(() => {
    const query = q.trim().toLowerCase()
    const sign = direction === "asc" ? 1 : -1
    return runs
      .filter((run) => inFilteredProject(run, project))
      .filter((run) => !query || `${run.flowName} ${runProjectWords(run)}`.toLowerCase().includes(query))
      .sort((a, b) => {
        if (sort === "flow") return sign * a.flowName.localeCompare(b.flowName)
        if (sort === "project") return sign * runProjectWords(a).localeCompare(runProjectWords(b))
        if (sort === "status") return sign * a.status.localeCompare(b.status)
        return sign * a.createdAt.localeCompare(b.createdAt)
      })
  }, [runs, q, project, sort, direction])
  const openRun = runs.find((run) => run.id === search.open) ?? null
  const goToRun = (runId: string) => go({ tab: "runs", run: runId })

  const work = useRecordWork({ describeError: getFlowErrorMessage, refresh })
  const { list, shown, pager } = useLocalList({
    noun: NOUN,
    rows,
    nameOf,
    search,
    known: openRun !== null,
    filterKey: `runs|${q}|${project ?? ""}`,
    sortKey: `${sort}|${direction}`,
    work,
    describeError: getFlowErrorMessage,
  })
  const filters = useListFilters({
    list: "flow-runs",
    search,
    fresh: runs,
    describeError: getFlowErrorMessage,
    filters: [
      {
        key: "project",
        label: "Project",
        any: "All projects",
        options: [...(filterProjects ?? []).map((each): [string, string] => [each.id, each.name]), [NO_PROJECT, "No project"]],
      },
    ] satisfies ListFilter[],
  })

  const deleteThese = (ids: string[], title: string) =>
    deleteAction({
      confirmLabel: ids.length === 1 ? "Delete run" : "Delete runs",
      title,
      description: list.withElsewhere(
        ids.length === 1
          ? "The run and its steps go for good. The files it made stay in Media, and a video it saved stays in its project."
          : "These runs and their steps go for good. The files they made stay in Media, and any video they saved stays in its project."
      ),
      describeError: getFlowErrorMessage,
      work: () => list.changeMany(ids, () => deleteEach(ids, deleteFlowRuns, getFlowErrorMessage), { leave: true, could: "could not be deleted" }),
    })
  const actionsOf = (run: FlowRunListItem): RecordAction[] => [
    { tick: "open", label: "Open run", short: "Open", icon: PlayIcon, primary: true, act: () => goToRun(run.id) },
    deleteThese([run.id], `Delete ${run.flowName}?`),
  ]
  const narrowed = Boolean(q.trim() || project)

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    middle: (
      <PageList<FlowRunListItem, RunSort>
        // A project's own tab has no Project column, so its columns are kept apart.
        name={placeProject ? "content-project-runs" : "content-flow-runs"}
        list={list}
        rows={shown}
        tabs={heading}
        search={{ value: q, label: "Search runs" }}
        filter={filterProjects ? filters.filter : undefined}
        primary={primary}
        main={{
          key: "flow",
          label: "Run",
          cell: (run) => ({
            name: run.flowName,
            lead: <HistoryIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />,
            children: (
              <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                {run.stepsDone} of {run.stepCount}
                {run.spentCents ? `, ${formatCents(run.spentCents)}` : ""}
              </span>
            ),
            // On a phone the status sits under the run's name, so the name keeps the row's width.
            narrow: FLOW_RUN_STATUS_LABELS[run.status],
          }),
        }}
        columns={[
          // A project's own Flow tab lists only its runs, so a Project column would say its name on every row.
          ...(placeProject
            ? []
            : [
                {
                  key: "project" as const,
                  label: "Project",
                  className: "hidden md:hidden @2xl:table-cell",
                  // As wide as the project's name, up to 16rem (Polish/07 Part 26).
                  cellClassName: "max-w-64",
                  cell: (run: FlowRunListItem) => <span className="block truncate">{runProjectWords(run)}</span>,
                },
              ]),
          {
            key: "status",
            label: "Status",
            className: "hidden md:hidden @md:table-cell",
            cell: (run) => <StatusLabel tone={RUN_TONES[run.status]}>{FLOW_RUN_STATUS_LABELS[run.status]}</StatusLabel>,
          },
          {
            key: "started",
            label: "Started",
            className: "hidden md:hidden @xl:table-cell",
            cell: (run) => (
              <Hint label={formatDateTime(run.createdAt)}>
                <span className="whitespace-nowrap">{runTimeWords(run.createdAt)}</span>
              </Hint>
            ),
          },
        ]}
        sort={sort}
        direction={direction}
        onSort={toggleSort}
        usualSort={usualSort}
        onSortReset={resetSort}
        actions={actionsOf}
        bulk={{ actions: [deleteThese(list.ticked, `Delete ${list.these}?`)] }}
        onEnter={goToRun}
        empty={
          narrowed ? (
            <NoMatches words={q} noun="runs" onClear={filters.clearAll} />
          ) : onRunFlow ? (
            <InView>
              <EmptyLine line="No runs yet." action={<EmptyLineButton label="Run a flow" icon={<PlayIcon className="size-4" />} onClick={onRunFlow} />} />
            </InView>
          ) : (
            "No runs yet. Run a flow from the Flows tab to make the first one."
          )
        }
        pager={pager}
      />
    ),
    right: {
      label: "Run",
      showLabel: "Show the run",
      content: <RunPanel key={openRun?.id ?? "none"} run={openRun} searching={narrowed} actions={openRun ? actionsOf(openRun) : []} />,
    },
  })
}
