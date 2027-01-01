import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import { ArchiveRestoreIcon, Loader2Icon, Trash2Icon } from "lucide-react"

import { DropdownView, QuestionView } from "@/components/shared/dropdown-view"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { restoreNote } from "@/lib/api/project/project-notes"
import { bringBackMilestone } from "@/lib/api/project/projects"
import { emptyBin, loadBin, restoreProjectTask, type BinEntry, type ProjectBin } from "@/lib/api/project/tasks"
import { formatDateTime } from "@/lib/format/format-time"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { binDaysLeft } from "@/lib/project/bin-days"
import { getProjectErrorMessage } from "@/lib/project/errors"
import { BIN_DAYS } from "@/lib/project/rules"

type Loaded = { state: "loading" } | { state: "error"; message: string } | { state: "ready"; bin: ProjectBin }

const RESTORE: Record<BinEntry["kind"], (id: string) => Promise<unknown>> = {
  task: restoreProjectTask,
  note: restoreNote,
  milestone: bringBackMilestone,
}

/**
 * The project's Bin, opened from its row in the left ⋮: tasks, notes and
 * milestones deleted in the last 30 days, who deleted them and when, how long
 * they have left, and Bring back. The site admin can empty it early.
 */
export function BinView({
  projectId,
  onLeave,
  onNoteRestored,
}: {
  projectId: string
  onLeave: () => void
  /** The page's notes load apart from the rest, so they are told of one brought back. */
  onNoteRestored?: () => void
}) {
  const router = useRouter()
  const [loaded, setLoaded] = React.useState<Loaded>({ state: "loading" })
  const [reloads, setReloads] = React.useState(0)
  const [emptying, setEmptying] = React.useState(false)
  // The row being brought back, so its own button spins.
  const [restoring, setRestoring] = React.useState<string | null>(null)
  const [run, busy] = useAsyncAction(getProjectErrorMessage)

  React.useEffect(() => {
    let live = true
    loadBin(projectId).then(
      (bin) => live && setLoaded({ state: "ready", bin }),
      (error: unknown) => live && setLoaded({ state: "error", message: getProjectErrorMessage(error) })
    )
    return () => {
      live = false
    }
  }, [projectId, reloads])

  async function restore(entry: BinEntry) {
    setRestoring(entry.id)
    const ok = await run(
      () => RESTORE[entry.kind](entry.id)
    )
    setRestoring(null)
    if (ok) {
      setReloads((n) => n + 1)
      if (entry.kind === "note") onNoteRestored?.()
      await router.invalidate()
    }
  }

  async function empty() {
    if (!(await run(() => emptyBin(projectId)))) return
    setEmptying(false)
    setReloads((n) => n + 1)
  }

  if (emptying) {
    return (
      <QuestionView
        title="Empty the Bin?"
        description="Everything in it is gone for good, a task's files with it."
        confirmLabel="Empty the Bin"
        busy={busy}
        onLeave={() => setEmptying(false)}
        onConfirm={() => void empty()}
      />
    )
  }
  const canEmpty = loaded.state === "ready" && loaded.bin.canEmpty && loaded.bin.entries.length > 0
  return (
    <DropdownView
      title="Bin"
      tip={`Deleted tasks, notes and milestones wait here for ${BIN_DAYS} days, then they're gone for good, a task's files with it.`}
      busy={busy}
      onLeave={onLeave}
      footer={
        canEmpty ? (
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => setEmptying(true)}>
            <Trash2Icon className="size-4" />
            Empty the Bin
          </Button>
        ) : undefined
      }
    >
      {loaded.state === "loading" ? (
        <LoadingRow label="Loading the Bin…" />
      ) : loaded.state === "error" ? (
        <ErrorRow
          message={loaded.message}
          onRetry={() => {
            setLoaded({ state: "loading" })
            setReloads((n) => n + 1)
          }}
        />
      ) : loaded.bin.entries.length === 0 ? (
        <p className="text-sm text-muted-foreground">The Bin is empty.</p>
      ) : (
        <ul className="grid gap-3">
          {loaded.bin.entries.map((entry) => (
            <li key={entry.id} className="flex items-center gap-3 text-sm">
              <div className="grid min-w-0 flex-1">
                <span className="truncate font-medium">{entry.title}</span>
                <span className="text-xs text-muted-foreground">
                  {entry.kind === "task" ? "Deleted" : `${entry.kind === "note" ? "Note" : "Milestone"}, deleted`} {entry.deletedByName ? `by ${entry.deletedByName}, ` : ""}
                  {formatDateTime(entry.deletedAt)} · {binDaysLeft(entry.deletedAt)}
                </span>
              </div>
              {entry.canRestore ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  onClick={() => void restore(entry)}
                >
                  {restoring === entry.id ? (
                    <Loader2Icon className="size-4 animate-spin" />
                  ) : (
                    <ArchiveRestoreIcon className="size-4" />
                  )}
                  Bring back
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </DropdownView>
  )
}
