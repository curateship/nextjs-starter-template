import * as React from "react"

import { FormDropdown } from "@/components/shared/clicked-dropdown"
import { JobsDashboard } from "@/components/social/jobs/jobs-dashboard"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { getJobsErrorMessage, loadJobs, type JobList } from "@/lib/api/social/jobs"

/** Wide enough for a job, where it has got to and when. A phone gives it the screen's width. */
const JOBS_WIDTH = "46rem"

/**
 * Jobs, from a network's or a project's ⋮ (Tyler, 27 Nov 2026: "Move jobs
 * button here"). It reads the list when it opens, so one nobody opens costs
 * nothing. The list is every job, not this project's alone, because one reader
 * browser searches for every project.
 */
export function JobsDropdown({
  open,
  onClose,
}: {
  open: boolean
  /** It was shut, so the project's queue is worth reading again. */
  onClose: () => void
}) {
  return (
    <FormDropdown
      open={open}
      title="Jobs"
      tip="Whether the browser program is running, and every search, read, comment and check it is doing or did lately."
      width={JOBS_WIDTH}
      onClose={onClose}
    >
      <JobsLoaded />
    </FormDropdown>
  )
}

/** The list, read once as the dropdown opens: still reading, failed, or in. */
function JobsLoaded() {
  const [state, setState] = React.useState<{ list: JobList | null; error: string | null }>({ list: null, error: null })
  const [attempt, setAttempt] = React.useState(0)
  React.useEffect(() => {
    let live = true
    loadJobs().then(
      (list) => {
        if (live) setState({ list, error: null })
      },
      (error: unknown) => {
        if (live) setState({ list: null, error: getJobsErrorMessage(error) })
      }
    )
    return () => {
      live = false
    }
  }, [attempt])

  if (state.error) {
    return (
      <ErrorRow
        message={state.error}
        onRetry={() => {
          setState({ list: null, error: null })
          setAttempt((count) => count + 1)
        }}
      />
    )
  }
  if (!state.list) {
    return (
      <LoadingRow label="Reading the jobs" />
    )
  }
  return <JobsDashboard initial={state.list} />
}
