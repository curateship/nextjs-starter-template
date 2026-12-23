import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import { ArchiveRestoreIcon, Loader2Icon, Trash2Icon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { restoreNote } from "@/lib/api/project/project-notes"
import { emptyBin, loadBin, restoreProjectTask, type BinEntry, type ProjectBin } from "@/lib/api/project/tasks"
import { formatDateTime } from "@/lib/format/format-time"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { binDaysLeft } from "@/lib/project/bin-days"
import { getProjectErrorMessage } from "@/lib/project/errors"
import { BIN_DAYS } from "@/lib/project/rules"
import { useEscapeCancels } from "@/lib/project/use-escape-cancels"

type Loaded = { state: "loading" } | { state: "error"; message: string } | { state: "ready"; bin: ProjectBin }

/**
 * The project's bin: tasks and notes deleted in the last 30 days, who deleted
 * them and when, how long they have left, and Bring back. The site admin can
 * empty it early.
 */
export function BinDialog({
  projectId,
  open,
  onClose,
  onNoteRestored,
}: {
  projectId: string
  open: boolean
  onClose: () => void
  /** The page's notes load apart from its tasks, so they are told of a note brought back. */
  onNoteRestored: () => void
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => (next ? null : onClose())}>
      <DialogContent variant="admin" className="sm:max-w-lg">
        {/* Mounted only while open, so each opening starts with a fresh load. */}
        {open ? <BinContents projectId={projectId} onClose={onClose} onNoteRestored={onNoteRestored} /> : null}
      </DialogContent>
    </Dialog>
  )
}

function BinContents({
  projectId,
  onClose,
  onNoteRestored,
}: {
  projectId: string
  onClose: () => void
  onNoteRestored: () => void
}) {
  const router = useRouter()
  const [loaded, setLoaded] = React.useState<Loaded>({ state: "loading" })
  const [reloads, setReloads] = React.useState(0)
  const [emptying, setEmptying] = React.useState(false)
  // The row being brought back, so its own button spins.
  const [restoring, setRestoring] = React.useState<string | null>(null)
  const [run, busy] = useAsyncAction(getProjectErrorMessage)
  const footer = React.useRef<HTMLDivElement>(null)
  useEscapeCancels(footer, () => setEmptying(false))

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
      () => (entry.kind === "note" ? restoreNote(entry.id) : restoreProjectTask(entry.id))
    )
    setRestoring(null)
    if (ok) {
      setReloads((n) => n + 1)
      if (entry.kind === "note") onNoteRestored()
      await router.invalidate()
    }
  }

  async function empty() {
    if (!(await run(() => emptyBin(projectId)))) return
    setEmptying(false)
    setReloads((n) => n + 1)
  }

  const canEmpty = loaded.state === "ready" && loaded.bin.canEmpty && loaded.bin.entries.length > 0

  return (
    <>
      <DialogHeader>
        <DialogTitle>Bin</DialogTitle>
        <DialogDescription>
          Deleted tasks and notes wait here for {BIN_DAYS} days, then they're gone for good, a task's files with it.
        </DialogDescription>
      </DialogHeader>
      <DialogBody>
        <Card size="sm">
          <CardHeader>
            <CardTitle>Deleted tasks and notes</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            {loaded.state === "loading" ? (
              <LoadingRow label="Loading the bin…" />
            ) : loaded.state === "error" ? (
              <ErrorRow
                message={loaded.message}
                onRetry={() => {
                  setLoaded({ state: "loading" })
                  setReloads((n) => n + 1)
                }}
              />
            ) : loaded.bin.entries.length === 0 ? (
              <p className="text-sm text-muted-foreground">The bin is empty.</p>
            ) : (
              <ul className="grid gap-3">
                {loaded.bin.entries.map((entry) => (
                  <li key={entry.id} className="flex items-center gap-3 text-sm">
                    <div className="grid min-w-0 flex-1">
                      <span className="truncate font-medium">{entry.title}</span>
                      <span className="text-xs text-muted-foreground">
                        {entry.kind === "note" ? "Note, deleted" : "Deleted"} {entry.deletedByName ? `by ${entry.deletedByName}, ` : ""}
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
          </CardContent>
        </Card>
      </DialogBody>
      {/* Only the Empty bin question listens for Escape; otherwise Escape closes the window. */}
      <DialogFooter ref={emptying ? footer : undefined} className="flex-wrap">
        {/* Emptying asks here in the footer, never in a second window on top. */}
        {canEmpty && emptying ? (
          <>
            <span className="mr-auto self-center text-sm">Empty the bin? This can't be undone.</span>
            <Button type="button" variant="outline" disabled={busy} onClick={() => setEmptying(false)}>
              Keep them
            </Button>
            <Button type="button" variant="destructive" disabled={busy} autoFocus onClick={() => void empty()}>
              {busy ? <Loader2Icon className="size-4 animate-spin" /> : null}
              Empty bin
            </Button>
          </>
        ) : (
          <>
            {canEmpty ? (
              <Button type="button" variant="outline" className="mr-auto" onClick={() => setEmptying(true)}>
                <Trash2Icon className="size-4" />
                Empty bin
              </Button>
            ) : null}
            <Button type="button" onClick={onClose}>
              Done
            </Button>
          </>
        )}
      </DialogFooter>
    </>
  )
}
