import * as React from "react"

import { editedWhen } from "@/lib/content-app/edited-when"
import { FormButtons, FormDropdown } from "@/components/shared/clicked-dropdown"
import { Checkbox } from "@/components/ui/checkbox"
import { ErrorRow } from "@/components/ui/error-row"
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
import {
  getPhoneErrorMessage,
  loadWaitingPhoneJobs,
  resumeRack,
  type WaitingPhoneJob,
} from "@/lib/api/phones/phones"
import { JOB_KIND_WORDS } from "@/lib/social/job-words"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * The question asked before the racks start again: the phone jobs that piled
 * up while they were paused, oldest first, each with a tick to drop it. A
 * comment sent a day ago may no longer be wanted, so nothing is dropped
 * unless it is ticked.
 */
export function ResumeRackDialog({
  open,
  onClose,
  onResumed,
}: {
  open: boolean
  onClose: () => void
  onResumed: () => Promise<void>
}) {
  const [jobs, setJobs] = React.useState<WaitingPhoneJob[] | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [attempt, setAttempt] = React.useState(0)
  const [drop, setDrop] = React.useState<Set<string>>(new Set())
  const [busy, setBusy] = React.useState(false)

  React.useEffect(() => {
    if (!open) return
    let live = true
    loadWaitingPhoneJobs().then(
      (next) => {
        if (!live) return
        setJobs(next)
        setError(null)
      },
      (loadError: unknown) => {
        if (live) setError(getPhoneErrorMessage(loadError))
      }
    )
    return () => {
      live = false
    }
  }, [open, attempt])

  function close() {
    setJobs(null)
    setDrop(new Set())
    onClose()
  }

  async function resume() {
    setBusy(true)
    try {
      await resumeRack([...drop])
      setJobs(null)
      setDrop(new Set())
      await onResumed()
    } catch (resumeError) {
      showErrorToast(getPhoneErrorMessage(resumeError))
    } finally {
      setBusy(false)
    }
  }

  const toggle = (id: string) =>
    setDrop((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  return (
    <FormDropdown
      open={open}
      title="Resume every rack?"
      width="24rem"
      busy={busy}
      dirty={drop.size > 0}
      onClose={close}
      onSubmit={() => void resume()}
      footer={<FormButtons submitLabel={drop.size ? `Drop ${drop.size} and resume` : "Resume every rack"} busy={busy} onCancel={close} />}
    >
      <p className="text-sm text-muted-foreground">
        These phone jobs waited while the racks were paused. Tick any that are no longer wanted to drop them. The rest start in order.
      </p>
      {error ? (
        <ErrorRow message={error} onRetry={() => setAttempt((count) => count + 1)} />
      ) : !jobs ? (
        <LoadingRow label="Reading the waiting jobs" className="min-h-24" />
      ) : !jobs.length ? (
        <p className="py-3 text-sm text-muted-foreground">Nothing is waiting.</p>
      ) : (
        <div className="grid divide-y">
          {jobs.map((job) => (
            <div key={job.id} className="flex items-center gap-3 py-2.5">
              <Checkbox
                id={`drop-${job.id}`}
                checked={drop.has(job.id)}
                onCheckedChange={() => toggle(job.id)}
              />
              <Label htmlFor={`drop-${job.id}`} className="grid flex-1 gap-0.5 font-normal">
                <span className="text-sm">
                  Drop: {JOB_KIND_WORDS[job.kind] ?? job.kind}
                  {job.phoneName ? ` on ${job.phoneName}` : ""}
                </span>
                <span className="text-xs text-muted-foreground">Waiting since {editedWhen(job.createdAt)}</span>
              </Label>
            </div>
          ))}
        </div>
      )}
    </FormDropdown>
  )
}
