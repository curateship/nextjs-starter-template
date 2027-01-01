import * as React from "react"
import { Loader2Icon, RefreshCwIcon, XIcon } from "lucide-react"

import { listTimeText } from "@/lib/content-app/list-time"
import { Hint } from "@/components/social/hint"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { SortableTableHeader } from "@/components/shared/sortable-table-header"
import { Table, TableBody, TableCell, TableHead, TableRow, TableSurface } from "@/components/ui/table"
import { getPhoneErrorMessage, loadPhoneJobs, loadRackJobs } from "@/lib/api/phones/phones"
import {
  cancelWaitingJobs,
  getJobsErrorMessage,
  retryFailedJobs,
  type JobList,
  type JobRow,
} from "@/lib/api/social/jobs"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { sortRows } from "@/lib/hooks/use-table-sort"
import { jobStatusText } from "@/lib/social/job-words"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

/** The list reads the jobs again this often while it shows. */
const PHONE_JOBS_REFRESH_MS = 10_000


type JobColumn = "job" | "account" | "status" | "when"
const JOB_COLUMNS: readonly JobColumn[] = ["job", "account", "status", "when"]
/**
 * The Jobs tab of an open phone (part 58 of the phone farm), or the Jobs
 * tab of a rack's middle panel for every phone on it (Racks dashboard, part 104): the jobs
 * waiting for, running on and finished on them, newest first, each naming
 * the account and the project, in the shell's table (Tyler, 6 Nov 2026:
 * "jobs tab should have normal tables"). Cancel and Try again are the Jobs
 * window's own, so cancelling here cancels the same job it shows.
 */
export function PhoneJobsPanel({
  phoneId,
  rackId,
  flush = false,
}: ({ phoneId: string; rackId?: never } | { rackId: string; phoneId?: never }) & {
  /** Edge to edge, as the rack's phone list is, for the middle panel's Jobs tab. */
  flush?: boolean
}) {
  const [state, setState] = React.useState<{ list: JobList | null; error: string | null }>({ list: null, error: null })
  const [attempt, setAttempt] = React.useState(0)
  const [busy, setBusy] = React.useState(false)
  // Every heading sorts, newest first to begin with (Tyler, 1 Dec 2026: "Every table header should be sortable").
  const { sort, direction, toggleSort, clearSort } = useRememberedTableSort<JobColumn>("content-phone-jobs", JOB_COLUMNS, { sort: "when", direction: "desc" }, (column) => (column === "when" ? "desc" : "asc"))

  const read = React.useCallback(
    () =>
      (rackId ? loadRackJobs(rackId) : loadPhoneJobs(phoneId as string)).then(
        (list) => setState({ list, error: null }),
        (error: unknown) => setState((current) => ({ list: current.list, error: getPhoneErrorMessage(error) }))
      ),
    [phoneId, rackId]
  )

  React.useEffect(() => {
    let live = true
    const readIfLive = () => {
      if (live) void read()
    }
    readIfLive()
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") readIfLive()
    }, PHONE_JOBS_REFRESH_MS)
    return () => {
      live = false
      clearInterval(timer)
    }
  }, [read, attempt])

  async function act(job: JobRow) {
    const retrying = job.status === "failed"
    setBusy(true)
    try {
      await (retrying ? retryFailedJobs([job.id]) : cancelWaitingJobs([job.id]))
      await read()
    } catch (failure) {
      showErrorToast(getJobsErrorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  const pad = flush ? "p-4" : ""
  if (state.error && !state.list) {
    return (
      <div className={pad}>
        <ErrorRow message={state.error} onRetry={() => setAttempt((count) => count + 1)} />
      </div>
    )
  }
  if (!state.list) return <LoadingRow label="Reading the jobs" className="min-h-48" />
  const { program } = state.list
  const jobs = sortRows(state.list.jobs, { sort, direction }, {
    job: (job) => job.what.toLowerCase(),
    account: (job) => (job.where ?? "").toLowerCase(),
    status: (job) => job.status,
    when: (job) => new Date(job.finishedAt ?? job.addedAt).getTime(),
  })
  if (!jobs.length) {
    return (
      <p className={cn("text-sm text-muted-foreground", flush ? "p-4" : "py-6 text-center")}>
        {rackId ? "No job has waited for, run on or finished on a phone on this rack yet." : "No job has waited for, run on or finished on this phone yet."}
      </p>
    )
  }

  const notices = (
    <>
      {state.error ? (
        <p role="status" className="text-sm text-destructive">
          {state.error}
        </p>
      ) : null}
      {!program.running ? (
        <p className="text-sm text-destructive">
          The browser program is not running, so nothing starts on {rackId ? "these phones" : "this phone"}. Open a terminal in apps/content
          and run npm run social:browser.
        </p>
      ) : null}
    </>
  )
  const showNotices = Boolean(state.error) || !program.running

  // The shell's table, its columns folding by the room it has: the account
  // and the time join the job's own cell below 32rem, the status below 28rem.
  const table = (
    <div className="@container min-w-0">
      <Table>
        {/* The shell's main column keeps 320px, more than the phone's panel has; the columns fold instead. */}
        <SortableTableHeader<JobColumn>
          columns={[
            { key: "job", label: "Job", column: "main", className: "min-w-0 @lg:min-w-48" },
            { key: "account", label: "Account", column: "meta", className: "hidden @lg:table-cell" },
            { key: "status", label: "Status", column: "meta", className: "hidden @md:table-cell" },
            { key: "when", label: "When", column: "meta", className: "hidden @lg:table-cell" },
          ]}
          sort={sort}
          direction={direction}
          onSort={toggleSort}
          onClearSort={clearSort}
          trailing={
            <TableHead column="meta" className="w-12">
              <span className="sr-only">Actions</span>
            </TableHead>
          }
        />
        <TableBody>
          {jobs.map((job) => {
            const status = jobStatusText(
              {
                ...job,
                claimedAt: date(job.claimedAt),
                runAfter: date(job.runAfter),
                finishedAt: date(job.finishedAt),
              },
              program.running
            )
            const when = listTimeText(date(job.finishedAt) ?? new Date(job.addedAt))
            const where = [job.where, job.project ? `for ${job.project}` : ""].filter(Boolean).join(" · ") || "No account named"
            const failedLook = job.status === "failed" || (job.status === "queued" && !program.running)
            const statusLine = (
              <span className={cn("flex min-w-0 items-center gap-1.5", failedLook ? "text-destructive" : "text-muted-foreground")}>
                {job.status === "running" ? <Loader2Icon className="size-3 shrink-0 animate-spin" aria-hidden="true" /> : null}
                <span className="line-clamp-2 min-w-0 break-words whitespace-normal">{status}</span>
              </span>
            )
            return (
              <TableRow key={job.id}>
                <TableCell column="main" className="max-w-0 min-w-0 @lg:min-w-48">
                  <span className="block truncate text-sm font-medium">{job.what}</span>
                  <span className="block truncate text-xs text-muted-foreground @lg:hidden">
                    {where} · {when}
                  </span>
                  <span className="block text-xs @md:hidden">{statusLine}</span>
                </TableCell>
                <TableCell column="meta" className="hidden max-w-56 text-sm whitespace-normal @lg:table-cell">
                  <span className="line-clamp-2">{where}</span>
                </TableCell>
                <TableCell column="meta" className="hidden max-w-56 text-sm @md:table-cell">
                  {statusLine}
                </TableCell>
                <TableCell column="meta" className="hidden text-sm whitespace-nowrap text-muted-foreground @lg:table-cell">
                  {when}
                </TableCell>
                <TableCell column="actions" className="w-12">
                  {job.status === "queued" ? (
                    <Hint label="Cancel: take it off the queue">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        disabled={busy}
                        onClick={() => void act(job)}
                        aria-label={`Cancel ${job.what}`}
                      >
                        <XIcon className="size-4" />
                      </Button>
                    </Hint>
                  ) : job.canRetry ? (
                    <Hint label="Try again: put it back on the queue">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        disabled={busy}
                        onClick={() => void act(job)}
                        aria-label={`Try again: ${job.what}`}
                      >
                        <RefreshCwIcon className="size-4" />
                      </Button>
                    </Hint>
                  ) : null}
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )

  if (flush) {
    return (
      <>
        {showNotices ? <div className="grid gap-2 border-b p-4">{notices}</div> : null}
        {table}
      </>
    )
  }
  return (
    <div className="grid min-w-0 gap-3">
      {notices}
      <TableSurface>{table}</TableSurface>
    </div>
  )
}

/** Dates arrive as strings once they have crossed from the server. */
function date(value: Date | string | null): Date | null {
  return value ? new Date(value) : null
}
