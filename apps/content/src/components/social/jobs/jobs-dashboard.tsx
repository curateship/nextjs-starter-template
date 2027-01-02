import * as React from "react"
import { Loader2Icon, RefreshCwIcon, XIcon } from "lucide-react"

import { listTimeText } from "@/lib/content-app/list-time"
import { CrmTable, CrmTableRow } from "@/components/crm/crm-table"
import { useShowMore } from "@/components/content-app/show-more"
import { DashboardTabs } from "@/components/shared/dashboard-tabs"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import type { TableHeaderColumn } from "@/components/shared/sortable-table-header"
import { usePromoShell } from "@/components/social/guest/guest-mode"
import { Card, CardContent, CardDescription, CardGroup, CardHeader, CardTitle } from "@/components/ui/card"
import { ErrorRow } from "@/components/ui/error-row"
import { TableCell, type TableSortDirection } from "@/components/ui/table"
import {
  cancelWaitingJobs,
  getJobsErrorMessage,
  loadJobs,
  retryFailedJobs,
  type JobList,
  type JobRow,
} from "@/lib/api/social/jobs"
import { formatDateTime } from "@/lib/format/format-time"
import { useSelection } from "@/lib/hooks/use-selection"
import { jobStatusText, programText } from "@/lib/social/job-words"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"
import { Hint } from "@/components/social/hint"
import { LINE, TitledCell } from "@/components/social/titled-cell"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { describeBulkResult } from "@/lib/format/bulk-result"

/** How often the dashboard reads the queue again while it is open. */
const POLL_MS = 5_000

type JobsTab = "active" | "done" | "failed"

/**
 * The Jobs dashboard, under Projects in the left menu: whether the browser
 * program is running, and what it is doing, waiting to do, and did lately.
 *
 * Tyler asked for it on 13 Oct 2026 after his searches sat waiting for a day
 * with nothing on screen to say why: the program that runs them had stopped.
 * Every search, read, comment and check is a job on that program's queue, and
 * this is the one place that lists them. It was a Settings tab for an hour
 * until he asked for it to be a dashboard of its own.
 */
export function JobsDashboard({ initial }: { initial: JobList }) {
  const [list, setList] = React.useState<JobList>(initial)
  const [error, setError] = React.useState<string | null>(null)
  const [tab, setTab] = React.useState<JobsTab>("active")

  const refresh = React.useCallback(
    (): Promise<void> =>
      loadJobs().then(
        (next) => {
          setList(next)
          setError(null)
        },
        (failure: unknown) => setError(getJobsErrorMessage(failure))
      ),
    []
  )

  React.useEffect(() => {
    const timer = setInterval(() => void refresh(), POLL_MS)
    return () => clearInterval(timer)
  }, [refresh])

  const groups: Record<JobsTab, JobRow[]> = {
    active: list.jobs.filter((job) => job.status === "queued" || job.status === "running"),
    done: list.jobs.filter((job) => job.status === "done"),
    failed: list.jobs.filter((job) => job.status === "failed"),
  }
  const waiting = groups.active.filter((job) => job.status === "queued").length

  // The row follows Settings → Styling → Dashboard tabs, as every row of tabs does.
  const tabs = (
    <DashboardTabs
      value={tab}
      onValueChange={(value) => setTab(value as JobsTab)}
      tabs={[
        {
          value: "active",
          // Shorter on a phone, so the three tabs fit across it.
          label: (
            <>
              <span className="hidden sm:inline">Running and waiting</span>
              <span className="sm:hidden">Waiting</span>
            </>
          ),
          count: groups.active.length,
          ariaLabel: `Running and waiting, ${groups.active.length}`,
        },
        { value: "done", label: "Done", count: groups.done.length, ariaLabel: `Done today, ${groups.done.length}` },
        { value: "failed", label: "Failed", count: groups.failed.length, ariaLabel: `Failed, ${groups.failed.length}` },
      ]}
    />
  )

  return (
    // Sized by the page, never by the table's columns, so on a phone the
    // table scrolls sideways inside its card rather than widening the page.
    <CardGroup className="[contain:inline-size]">
      <ProgramCard program={list.program} waiting={waiting} />
      <JobsTable
        // Keyed by the tab, so its sort and ticks start fresh on each.
        key={tab}
        tab={tab}
        tabs={tabs}
        jobs={groups[tab]}
        programRunning={list.program.running}
        error={error}
        onRefresh={refresh}
      />
    </CardGroup>
  )
}

/** Whether the browser program is running, and how to start it when it is not. */
function ProgramCard({ program, waiting }: { program: JobList["program"]; waiting: number }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>The browser program</CardTitle>
        <CardDescription>The program that opens the browsers and does every job below.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
      <p className="flex items-start gap-2 text-sm">
        <span
          className={cn(
            "mt-1.5 size-2 shrink-0 rounded-full",
            program.running ? "bg-emerald-500" : waiting ? "bg-destructive" : "bg-muted-foreground/40"
          )}
          aria-hidden="true"
        />
        {/* Times are said on the reader's own clock, which the server drawing
            the page does not know, and the minutes move on while it loads. */}
        <span className={cn(!program.running && waiting > 0 && "text-destructive")} suppressHydrationWarning>
          {programText(program, waiting)}
        </span>
      </p>
      {program.running ? null : (
        <p className="text-sm text-muted-foreground">
          To start it on this Mac, open a terminal in <code className="text-foreground">apps/content</code> and
          run <code className="text-foreground">npm run social:browser</code>. Leave the terminal open: closing
          it stops the program. It shows as running here within 15 seconds.
        </p>
      )}
      </CardContent>
    </Card>
  )
}

type SortColumn = "what" | "status" | "when"
const SORTS: readonly SortColumn[] = ["what", "status", "when"]

function whenOf(job: JobRow, tab: JobsTab): Date {
  return new Date(tab === "active" ? job.addedAt : (job.finishedAt ?? job.addedAt))
}

function compare(a: JobRow, b: JobRow, column: SortColumn, tab: JobsTab): number {
  switch (column) {
    case "what":
      return a.what.localeCompare(b.what)
    // Running before waiting when sorting up, then by the words.
    case "status":
      return Number(b.status === "running") - Number(a.status === "running") || a.lastError.localeCompare(b.lastError)
    default:
      return whenOf(a, tab).getTime() - whenOf(b, tab).getTime()
  }
}

const EMPTY_TEXT: Record<JobsTab, string> = {
  active: "Nothing is running or waiting. Clicking search, Read the replies or Post adds a job here.",
  done: "No job has finished in the last day.",
  failed: "No job has failed in the last week.",
}

function JobsTable({
  tab,
  tabs,
  jobs,
  programRunning,
  error,
  onRefresh,
}: {
  tab: JobsTab
  tabs: React.ReactNode
  jobs: JobRow[]
  programRunning: boolean
  error: string | null
  onRefresh: () => Promise<void>
}) {
  const { rowsPerPage } = usePromoShell()
  const selection = useSelection()
  const [busy, setBusy] = React.useState(false)
  // What Try again or Cancel left out, until the next one.
  const [leftOut, setLeftOut] = React.useState<string | null>(null)
  // The queue reads oldest first, the order it runs in; finished jobs newest first.
  const initial: TableSortDirection = tab === "active" ? "asc" : "desc"
  const { sort, direction, toggleSort, usualSort, resetSort } = useRememberedTableSort<SortColumn>(`content-jobs-${tab}`, SORTS, { sort: "when", direction: initial })

  const sorted = React.useMemo(() => {
    const factor = direction === "asc" ? 1 : -1
    return [...jobs].sort((a, b) => factor * compare(a, b, sort, tab))
  }, [direction, jobs, sort, tab])

  // A long list draws a page's worth at a time, with Show more under it, where it had a pager.
  const more = useShowMore(sorted.length, rowsPerPage, `${sort}|${direction}`)
  const visible = sorted.slice(0, more.count)
  const visibleIds = visible.map((job) => job.id)
  // A tick only counts while its row is still listed: a job that started or
  // finished since it was ticked is no longer one this tab's button acts on.
  const ticked = jobs.filter((job) => selection.selected.has(job.id)).map((job) => job.id)

  const columns: TableHeaderColumn<SortColumn>[] = [
    { key: "what", label: "Job", column: "main", className: "min-w-40" },
    {
      key: "status",
      label: tab === "failed" ? "Why" : "Where it has got to",
      column: "meta",
      className: "hidden sm:table-cell",
    },
    {
      key: "when",
      label: tab === "active" ? "Added" : "Finished",
      column: "meta",
      className: "hidden md:table-cell",
    },
  ]

  async function act(ids: string[]) {
    setBusy(true)
    setLeftOut(null)
    try {
      const result = await (tab === "failed" ? retryFailedJobs(ids) : cancelWaitingJobs(ids))
      setLeftOut(
        result.skipped.length
          ? describeBulkResult({
              done: result.completed.length,
              kept: result.skipped.length,
              one: "job",
              many: "jobs",
              verb: tab === "failed" ? "tried again" : "cancelled",
              // One that writes may have gone out before it failed, so it is tried again from its own list.
              keptReason: tab === "failed" ? "left: already running, or a post or comment to try again from its own list" : "left: already running",
            })
          : null
      )
      selection.clear()
      await onRefresh()
    } catch (failure) {
      showErrorToast(getJobsErrorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  const bulk =
    tab === "done" || !ticked.length ? null : (
      <DashboardToolbarButton type="button" variant="outline" disabled={busy} onClick={() => void act(ticked)}>
        {busy ? (
          <Loader2Icon className="size-4 animate-spin" />
        ) : tab === "failed" ? (
          <RefreshCwIcon className="size-4" />
        ) : (
          <XIcon className="size-4" />
        )}
        {tab === "failed" ? "Try again" : "Cancel"} ({ticked.length})
      </DashboardToolbarButton>
    )

  return (
    // The window's sections are cards; the list inside is the same table as every list in Content, `CrmTable`
    // (Tyler, 1 Dec 2026: "why not make all the tables share the same styling?"), with the tabs and the
    // button for ticked jobs on the line above it.
    <Card className="gap-0 overflow-hidden py-0">
      <div className="flex flex-wrap items-center gap-2 border-b px-4 py-3">
        {tabs}
        {bulk ? <span className="ml-auto">{bulk}</span> : null}
      </div>
      {error ? <ErrorRow message={error} onRetry={() => void onRefresh()} /> : null}
      {leftOut ? (
        <p role="status" className="border-b px-4 py-2 text-sm text-muted-foreground">
          {leftOut}
        </p>
      ) : null}
      <CrmTable<SortColumn>
        columns={columns}
        sort={sort}
        direction={direction}
        onSort={toggleSort}
        usualSort={usualSort}
        onSortReset={resetSort}
        select={tab === "done" ? null : { noun: "jobs", checked: selection.selectAllState(visibleIds), onToggle: () => selection.toggleVisible(visibleIds) }}
        empty={jobs.length ? null : EMPTY_TEXT[tab]}
        after={more.after}
      >
        {visible.map((job) => {
          const status = jobStatusText(
            { ...job, claimedAt: date(job.claimedAt), runAfter: date(job.runAfter), finishedAt: date(job.finishedAt) },
            programRunning
          )
          const when = whenOf(job, tab)
          // Cancel a waiting job, try a failed one again; a button that does nothing now is left off.
          const buttons =
            busy
              ? []
              : job.status === "queued"
                ? [{ label: `Cancel ${job.what}: take it off the queue`, icon: <XIcon className="size-4" />, onPress: () => void act([job.id]) }]
                : job.canRetry
                  ? [{ label: `Try again: put ${job.what} back on the queue`, icon: <RefreshCwIcon className="size-4" />, onPress: () => void act([job.id]) }]
                  : []
          return (
            <CrmTableRow
              key={job.id}
              open={false}
              label={job.what}
              cog={false}
              buttons={buttons}
              tick={{ shown: tab !== "done", ticked: selection.selected.has(job.id), onToggle: () => selection.toggle(job.id) }}
              // A job has nothing of its own to open.
              onOpen={() => undefined}
            >
              <TitledCell name={job.what} hint={job.where ? `${job.what}. ${job.where}` : job.what}>
                {job.where ? <span className={LINE}>{job.where}</span> : null}
                {/* On a phone the status column is hidden, so it rides under the job. */}
                <span className={`${LINE} sm:hidden`} suppressHydrationWarning>
                  {status}
                </span>
              </TitledCell>
              <TableCell column="meta" className="hidden max-w-80 sm:table-cell">
                <Hint label={<span suppressHydrationWarning>{status}</span>}>
                  <span
                    className={cn(
                      "flex min-w-0 items-center gap-1.5 text-sm",
                      job.status === "failed" || (job.status === "queued" && !programRunning)
                        ? "text-destructive"
                        : job.status === "running"
                          ? "text-foreground"
                          : "text-muted-foreground"
                    )}
                    suppressHydrationWarning
                  >
                    {job.status === "running" ? <Loader2Icon className="size-3.5 shrink-0 animate-spin" aria-hidden="true" /> : null}
                    <span className="truncate" suppressHydrationWarning>
                      {status}
                    </span>
                  </span>
                </Hint>
              </TableCell>
              <TableCell column="mutedMeta" className="hidden whitespace-nowrap md:table-cell">
                <Hint label={<span suppressHydrationWarning>{formatDateTime(when)}</span>}>
                  <span suppressHydrationWarning>{listTimeText(when)}</span>
                </Hint>
              </TableCell>
            </CrmTableRow>
          )
        })}
      </CrmTable>
    </Card>
  )
}

/** Dates arrive as strings once they have crossed from the server. */
function date(value: Date | string | null): Date | null {
  return value ? new Date(value) : null
}
