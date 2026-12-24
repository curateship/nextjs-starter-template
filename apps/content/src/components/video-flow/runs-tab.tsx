import * as React from "react"
import { PlayIcon, Trash2Icon } from "lucide-react"

import type { CrmFrame } from "@/components/crm/crm-frame"
import { CrmRowMenu, type RowMenuItem } from "@/components/crm/crm-row"
import { FilterRow } from "@/components/admin-dashboard/list-parts"
import { EnterOnDoubleClick, rowMark } from "@/components/content-app/enter-on-double-click"
import { ListHeader } from "@/components/content-app/list-header"
import { Chip, CrmTable, CrmTableRow, OpenBar } from "@/components/crm/crm-table"
import { FilterPopover } from "@/components/shared/filter-popover"
import { SelectedMenu, SelectedMenuRow } from "@/components/shared/mass-select"
import type { TableHeaderColumn } from "@/components/shared/sortable-table-header"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { TableCell } from "@/components/ui/table"
import { deleteFlowRuns, getFlowErrorMessage, type FlowRunListItem } from "@/lib/api/video/flow"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { formatInboxTime } from "@/lib/crm/inbox-time"
import { daysBetween, formatClockTime } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { quoteOneLine } from "@/lib/format/quote-text"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useClearSelectionOnListChange } from "@/lib/hooks/use-clear-selection"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { useSelection } from "@/lib/hooks/use-selection"
import { useListSearchNavigate, useOpenRecord } from "@/lib/nav/list-search"
import { formatCents } from "@/lib/video/project-spend"
import type { FlowSearch } from "@/lib/video/flow/flow-search"
import { FLOW_RUN_STATUS_LABELS } from "@/lib/video/flow/run-shape"
import { runProjectWords, runStatusClass } from "@/lib/video/flow/run-view"
import { cn } from "@/lib/utils"

import { useFlowGo, useFlowPlace } from "./flow-place"
import { RunPanel } from "./run-panel"

type RunSort = "flow" | "project" | "status" | "started"
const SORTS: readonly RunSort[] = ["flow", "project", "status", "started"]
const startsOn = (column: RunSort) => (column === "started" ? "desc" : "asc")

/**
 * When a run started, with its time, so two runs of one flow on one day can be told apart (Tyler, 19 Dec 2026,
 * picking "Flow runs show their time"): "5m" inside the hour, then "Today, 3:42 PM" and "Nov 28, 3:42 PM".
 */
function runTimeWords(createdAt: string): string {
  const at = new Date(createdAt)
  const now = new Date()
  if (now.getTime() - at.getTime() < 3_600_000) return formatInboxTime(at)
  return `${daysBetween(at, now) === 0 ? "Today" : formatInboxTime(at)}, ${formatClockTime(at)}`
}

/** Runs' Filter value for the runs with no project, saved or started from. */
const NO_PROJECT = "none"

/** Runs' Filter value for every project. */
const ALL_PROJECTS = "all"

/** Whether the run belongs to the project Filter picked: saved into it or started from it. */
function inFilteredProject(run: FlowRunListItem, project: string | undefined) {
  if (!project) return true
  if (project === NO_PROJECT) return !run.projectId && !run.startedProjectId
  return run.projectId === project || run.startedProjectId === project
}

/**
 * The Runs tab: every run, newest first, in the CRM's one table shape.
 * A press on a row opens its steps page in the middle, as a press on an
 * automation opens its canvas; its cog shows the run on the right, where it
 * is renamed, and its bin deletes it (Tyler, 14 Nov 2026: "add an action col
 * for the runs table with mass select. Also need ability to edit the run
 * like title"). Select ticks runs to delete together. Runs only come from
 * Run on a flow, so the Flow row has no New button; a project's Flow tab
 * hands in its Run a flow as `primary`. On the Flow row, Filter picks one
 * project's runs (`filterProjects`); a project's tab lists only its own.
 */
export function RunsTab({
  runs,
  search,
  heading,
  headingEnd,
  frame,
  primary,
  filterProjects = null,
}: {
  runs: FlowRunListItem[]
  search: FlowSearch
  heading: React.ReactNode
  headingEnd: React.ReactNode
  frame: CrmFrame
  /** Run a flow, on a project's Flow tab. */
  primary?: React.ReactNode
  /** The projects Filter offers, on the Flow row; null where the list is one project's already. */
  filterProjects?: { id: string; name: string }[] | null
}) {
  const go = useFlowGo()
  const { refresh, projectId: placeProject } = useFlowPlace()
  const setListSearch = useListSearchNavigate()
  const setOpen = useOpenRecord()
  const q = search.q ?? ""
  const project = filterProjects ? search.project : undefined
  const { sort, direction, toggleSort } = useRememberedTableSort<RunSort>("content-flow-runs", SORTS, { sort: "started", direction: "desc" }, startsOn)
  const shown = React.useMemo(() => {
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

  const ids = shown.map((run) => run.id)
  const openId = search.open && ids.includes(search.open) ? search.open : ids[0]
  const openRun = runs.find((run) => run.id === openId) ?? null
  const goToRun = (runId: string) => go({ tab: "runs", run: runId })

  const [massSelect, setMassSelect] = React.useState(false)
  const selection = useSelection()
  useClearSelectionOnListChange(selection.setSelected, `${q}|${project ?? ""}|${sort}|${direction}`)
  const toggleMassSelect = (tickId?: string) => {
    if (massSelect) {
      selection.clear()
      setMassSelect(false)
      return
    }
    setMassSelect(true)
    if (tickId) selection.setSelected(new Set([tickId]))
  }
  const tickedCount = selection.selected.size

  // One run from its bin, ⋮ or right-click, or the ticked ones together.
  const [deleting, setDeleting] = React.useState<{ ids: string[]; name: string | null } | null>(null)
  const closingDelete = useLastValue(deleting)
  const [runDelete, deleteBusy] = useAsyncAction(getFlowErrorMessage)
  const removeRuns = () => {
    const target = deleting
    if (!target) return
    void runDelete(async () => {
      await deleteFlowRuns(target.ids)
      const gone = new Set(target.ids)
      selection.setSelected((current) => new Set([...current].filter((id) => !gone.has(id))))
      if (search.open && gone.has(search.open)) setListSearch({ open: undefined })
      setDeleting(null)
      await refresh()
    })
  }
  const deleteOne = (run: FlowRunListItem) => setDeleting({ ids: [run.id], name: run.flowName })

  const [rightClick, setRightClick] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const rightClicked = rightClick ? runs.find((run) => run.id === rightClick.id) : undefined
  const rowMenuItems = (run: FlowRunListItem): RowMenuItem[] => [
    { label: "Open the run", icon: <PlayIcon className="size-4" />, onSelect: () => goToRun(run.id) },
    { label: "Delete run", icon: <Trash2Icon className="size-4" />, destructive: true, onSelect: () => deleteOne(run) },
  ]

  // A project's own Flow tab lists only its runs, so a Project column would say its name on every row.
  const oneProject = Boolean(placeProject)
  // State is its own column from a 448px list; narrower, as on a phone, it sits under the run's name so the
  // name keeps the row's width.
  const columns: TableHeaderColumn<RunSort>[] = [
    { key: "flow", label: "Run", column: "main", className: "!min-w-0" },
    ...(oneProject
      ? []
      : // As wide as the project's name, up to 16rem: the table's preview column is 176px, padding and all, and cut
        // "Sample: desk workouts" to "Sample: desk wor…" while the Run column had room (Polish/07 Part 26).
        [{ key: "project", label: "Project", column: "meta", className: "hidden md:hidden @2xl:table-cell" } as const]),
    { key: "status", label: "State", column: "meta", className: "hidden @md:table-cell" },
    { key: "started", label: "Started", column: "meta", className: "hidden md:hidden @xl:table-cell" },
  ]

  return frame({
    ids,
    showMiddleFor: `runs|${q}|${project ?? ""}`,
    showRightFor: search.open,
    middle: (
      <div className="@container flex min-h-0 flex-1 flex-col">
        <ListHeader
          tabs={heading}
          end={headingEnd}
          menuLabel="More for runs"
          selected={
            massSelect && tickedCount ? (
              <SelectedMenu
                count={tickedCount}
                busy={deleteBusy}
                onClear={selection.clear}
                pages={{}}
                main={(menu) => (
                  <SelectedMenuRow
                    className="text-destructive"
                    onClick={() => {
                      menu.close()
                      setDeleting({ ids: [...selection.selected], name: null })
                    }}
                  >
                    <Trash2Icon className="size-4" />
                    Delete
                  </SelectedMenuRow>
                )}
              />
            ) : null
          }
          search={{
            name: "flow-run-search",
            label: "Search runs",
            placeholder: "Search runs",
            value: q,
            onChange: (text) => setListSearch({ q: text.trim() ? text : undefined }),
          }}
          massSelect={{ on: massSelect, onToggle: () => toggleMassSelect() }}
          primary={primary}
          filter={
            filterProjects ? (
              <FilterPopover count={project ? 1 : 0} onClear={() => setListSearch({ project: undefined })} save={null} contentClassName="w-60">
                <FilterRow id="flow-runs-project" label="Project">
                  <Select value={project ?? ALL_PROJECTS} onValueChange={(value) => setListSearch({ project: value === ALL_PROJECTS ? undefined : value })}>
                    <SelectTrigger id="flow-runs-project" className="h-8 w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ALL_PROJECTS}>All projects</SelectItem>
                      {filterProjects.map((each) => (
                        <SelectItem key={each.id} value={each.id}>
                          {each.name}
                        </SelectItem>
                      ))}
                      <SelectItem value={NO_PROJECT}>No project</SelectItem>
                    </SelectContent>
                  </Select>
                </FilterRow>
              </FilterPopover>
            ) : null
          }
        />
        <EnterOnDoubleClick onEnter={goToRun}>
        <CrmTable<RunSort>
          columns={columns}
          sort={sort}
          direction={direction}
          onSort={toggleSort}
          select={
            massSelect
              ? {
                  noun: "runs",
                  disabled: ids.length === 0,
                  checked: selection.selectAllState(ids),
                  onToggle: () => selection.toggleVisible(ids),
                }
              : null
          }
          empty={
            shown.length > 0 ? null : q.trim() || project ? (
              <span className="grid justify-items-center gap-2">
                {q.trim() ? `No run matches "${q.trim()}".` : "No run in this project."}
                <Button type="button" variant="outline" size="sm" onClick={() => setListSearch({ q: undefined, project: undefined })}>
                  Clear filters
                </Button>
              </span>
            ) : placeProject ? (
              "No runs yet. Run a flow to make this project's first one."
            ) : (
              "No runs yet. Run a flow from the Flows tab to make the first one."
            )
          }
        >
          {shown.map((run) => (
            <CrmTableRow
              key={run.id}
              open={run.id === openId}
              label={run.flowName}
              tick={
                massSelect
                  ? { shown: true, ticked: selection.selected.has(run.id), onToggle: () => selection.toggle(run.id) }
                  : null
              }
              // One click shows the run on the right, a double click opens its steps (Tyler, 28 Nov 2026).
              onOpen={() => setOpen(run.id)}
              cog={false}
              onDelete={() => deleteOne(run)}
              onRightClick={(x, y) => setRightClick({ id: run.id, x, y })}
            >
              <TableCell column="main" className="!min-w-0 max-w-0">
                <span className="flex min-w-0 items-center gap-2" {...rowMark(run.id)}>
                  <OpenBar />
                  <span className="grid min-w-0 gap-0.5">
                    <span className="flex min-w-0 items-center gap-2">
                      <span data-row-name="" className="truncate font-medium">
                        {run.flowName}
                      </span>
                      <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                        {run.stepsDone} of {run.stepCount}
                        {run.spentCents ? `, ${formatCents(run.spentCents)}` : ""}
                      </span>
                    </span>
                    <span className="truncate text-xs text-muted-foreground @md:hidden">{FLOW_RUN_STATUS_LABELS[run.status]}</span>
                  </span>
                </span>
              </TableCell>
              {oneProject ? null : (
                <TableCell column="mutedMeta" className="hidden md:hidden @2xl:table-cell">
                  <span className="block max-w-64 truncate">{runProjectWords(run)}</span>
                </TableCell>
              )}
              <TableCell column="meta" className="hidden @md:table-cell">
                <Chip className={cn(runStatusClass(run.status))}>{FLOW_RUN_STATUS_LABELS[run.status]}</Chip>
              </TableCell>
              <TableCell column="mutedMeta" className="hidden md:hidden @xl:table-cell">
                <span className="whitespace-nowrap">{runTimeWords(run.createdAt)}</span>
              </TableCell>
            </CrmTableRow>
          ))}
        </CrmTable>
        </EnterOnDoubleClick>
        {rightClick && rightClicked ? (
          <CrmRowMenu
            key={`${rightClick.id}-${rightClick.x}-${rightClick.y}`}
            at={rightClick}
            massSelect={{ on: massSelect, onToggle: () => toggleMassSelect(massSelect ? undefined : rightClick.id) }}
            items={rowMenuItems(rightClicked)}
            onClose={() => setRightClick(null)}
          />
        ) : null}
      </div>
    ),
    right: {
      label: "Run",
      showLabel: "Show the run",
      content: <RunPanel key={openRun?.id ?? "none"} run={openRun} onOpen={goToRun} onDelete={deleteOne} />,
    },
    windows: (
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(next) => {
          if (!next) setDeleting(null)
        }}
        title={
          closingDelete?.name
            ? `Delete ${quoteOneLine(closingDelete.name)}?`
            : `Delete ${closingDelete?.ids.length ?? 0} ${plural(closingDelete?.ids.length ?? 0, "run", "runs")}?`
        }
        description={
          (closingDelete?.ids.length ?? 0) > 1
            ? "These runs and their steps go for good. The files they made stay in Media, and any video they saved stays in its project."
            : "The run and its steps go for good. The files it made stay in Media, and a video it saved stays in its project."
        }
        confirmLabel="Delete"
        loading={deleteBusy}
        onConfirm={removeRuns}
      />
    ),
  })
}
