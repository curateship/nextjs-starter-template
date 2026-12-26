import * as React from "react"
import { Loader2Icon, NotebookPenIcon, RotateCcwIcon, Trash2Icon } from "lucide-react"

import { dayLabel } from "@/components/travel/new-activity"
import { typeOf, useTrip } from "@/components/travel/trip-context"
import { ActivityTypeIcon } from "@/components/travel/type-icon"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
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
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import {
  loadBin,
  purgeActivity,
  restoreActivity,
  restoreWholeBin,
  type BinEntry,
  type BinNote,
} from "@/lib/api/travel/trip-admin"
import { purgeNote, restoreNote } from "@/lib/api/travel/trip-notes"
import { noteFirstLine } from "@/lib/travel/notes"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { binTimeLeft, daysInBin } from "@/lib/travel/trip-bin"

/** "today", "yesterday", "4 days ago". */
function ago(iso: string) {
  const days = daysInBin(iso)
  return days === 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`
}

/** One row of the bin: a deleted card, or a deleted trip note (Travel features 4, part 6). */
type BinItem = { kind: "activity"; entry: BinEntry } | { kind: "note"; entry: BinNote }

const itemName = (item: BinItem) => (item.kind === "activity" ? item.entry.title : noteFirstLine(item.entry.body))

/**
 * The trip's bin (task part 38), copied from Project's: deleted activities
 * and deleted trip notes (Travel features 4, part 6; Tyler, 6 Nov 2026: "Same
 * Bin as cards") stay 30 days, newest first. Put back returns a card to the
 * end of its old day, or to Ideas when that day is gone, and a note to the
 * notes list. Delete for good asks first on the row itself, since it can't be
 * undone and a window over this one would be a window inside a window. With
 * two rows or more, Put all back returns the lot in one request and opens
 * none of them (Travel polish 4, part 26).
 *
 * One card put back opens, and the Board goes to the column it went to; one
 * note put back opens in the left panel (Travel polish 7, part 2).
 */
export function BinDialog({
  open,
  onClose,
  onPutBack,
}: {
  open: boolean
  onClose: () => void
  /** One activity is back, on this day, or in Ideas when null. */
  onPutBack: (day: number | null) => void
}) {
  const { page, typesById, refresh, openActivity, openTripNote } = useTrip()
  const [entries, setEntries] = React.useState<BinItem[] | null>(null)
  const [run, busy] = useAsyncAction(getTravelErrorMessage)
  const [working, setWorking] = React.useState<{ id: string; kind: "restore" | "purge" } | null>(null)
  const [purging, setPurging] = React.useState<BinItem | null>(null)
  const [failed, setFailed] = React.useState<string | null>(null)
  // Bumped by Try again, to read the bin again after a failed load.
  const [ask, setAsk] = React.useState(0)

  // Each opening starts on the loading line, never on the last opening's list or error (Travel polish 5, part 29).
  const [wasOpen, setWasOpen] = React.useState(open)
  if (wasOpen !== open) {
    setWasOpen(open)
    if (open) {
      setEntries(null)
      setFailed(null)
      setPurging(null)
    }
  }

  React.useEffect(() => {
    if (!open) return
    let alive = true
    loadBin(page.trip.id)
      .then((loaded) => {
        if (!alive) return
        setFailed(null)
        const items: BinItem[] = [
          ...loaded.activities.map((entry): BinItem => ({ kind: "activity", entry })),
          ...loaded.notes.map((entry): BinItem => ({ kind: "note", entry })),
        ]
        setEntries(items.sort((a, b) => b.entry.deletedAt.localeCompare(a.entry.deletedAt)))
      })
      .catch((error: unknown) => {
        if (alive) setFailed(getTravelErrorMessage(error))
      })
    return () => {
      alive = false
    }
  }, [open, page.trip.id, ask])

  /** The day a deleted card goes back to, or null for Ideas when that day is gone, as the server puts it. */
  const dayBack = (day: number | null) => (day !== null && day <= page.trip.days ? day : null)
  const placeOf = (item: BinItem) => {
    if (item.kind === "note") return "Note"
    const day = dayBack(item.entry.day)
    return day === null ? "Ideas" : dayLabel(day, page.trip.startDate)
  }

  async function act(item: BinItem, kind: "restore" | "purge") {
    const { id } = item.entry
    setWorking({ id, kind })
    const ok = await run(
      async () => {
        if (item.kind === "activity") await (kind === "restore" ? restoreActivity(id) : purgeActivity(id))
        else await (kind === "restore" ? restoreNote(id) : purgeNote(id))
        await refresh()
      }
    )
    setWorking(null)
    // Cleared only now, so Delete for good keeps its own spinner until the row goes (Travel polish 2, part 4).
    if (kind === "purge") setPurging(null)
    if (!ok) return
    setEntries((was) => was?.filter((each) => each.entry.id !== id) ?? null)
    if (kind === "purge") return
    if (item.kind === "note") {
      openTripNote(id)
      return
    }
    openActivity(id)
    onPutBack(dayBack(item.entry.day))
  }

  const [puttingAll, setPuttingAll] = React.useState(false)
  async function putAllBack() {
    setPuttingAll(true)
    const ok = await run(async () => {
      await restoreWholeBin(page.trip.id)
      await refresh()
    })
    setPuttingAll(false)
    // The server puts back all of them or none, so a refusal leaves the list as it is.
    if (ok) setEntries([])
  }

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent variant="admin" className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Bin</DialogTitle>
          <DialogDescription>Deleted activities and notes stay here for 30 days, then go for good.</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <Card size="sm">
            <CardContent>
              {failed ? (
                <ErrorRow message={failed} onRetry={() => {
                    setFailed(null)
                    setAsk((was) => was + 1)
                  }} className="py-4" />
              ) : entries === null ? (
                <LoadingRow label="Loading the bin…" />
              ) : entries.length === 0 ? (
                <p className="py-2 text-sm text-muted-foreground">The bin is empty.</p>
              ) : (
                <ul className="grid grid-cols-[minmax(0,1fr)] divide-y">
                  {entries.map((item) => (
                    <li key={item.entry.id} className="flex min-w-0 items-center gap-3 py-2">
                      {item.kind === "activity" ? (
                        <ActivityTypeIcon type={typeOf(item.entry, typesById)} />
                      ) : (
                        <NotebookPenIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                      )}
                      <span className="grid min-w-0 flex-1">
                        <span className="truncate text-sm font-medium">{itemName(item)}</span>
                        <span className="truncate text-xs text-muted-foreground">
                          {/* First, so it stays in view when the line is cut short. */}
                          {binTimeLeft(item.entry.deletedAt) ? `${binTimeLeft(item.entry.deletedAt)} · ` : null}
                          {placeOf(item)} · deleted {ago(item.entry.deletedAt)}
                        </span>
                      </span>
                      {purging?.entry.id === item.entry.id ? (
                        <>
                          <span className="shrink-0 text-xs text-muted-foreground">Can't be put back.</span>
                          <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            disabled={busy}
                            onClick={() => void act(item, "purge")}
                          >
                            {working?.id === item.entry.id ? <Loader2Icon className="size-4 animate-spin" /> : null}
                            Delete for good
                          </Button>
                          <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => setPurging(null)}>
                            Cancel
                          </Button>
                        </>
                      ) : (
                        <>
                          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void act(item, "restore")}>
                            {working?.id === item.entry.id && working.kind === "restore" ? <Loader2Icon className="size-4 animate-spin" /> : <RotateCcwIcon className="size-4" />}
                            Put back
                          </Button>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                aria-label={`Delete ${itemName(item)} for good`}
                                disabled={busy}
                                onClick={() => setPurging(item)}
                              >
                                <Trash2Icon className="size-4" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>Delete for good</TooltipContent>
                          </Tooltip>
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </DialogBody>
        <DialogFooter>
          {entries && entries.length > 1 && !failed ? (
            <Button type="button" variant="outline" className="sm:mr-auto" disabled={busy} onClick={() => void putAllBack()}>
              {puttingAll ? <Loader2Icon className="size-4 animate-spin" /> : <RotateCcwIcon className="size-4" />}
              Put all back
            </Button>
          ) : null}
          <Button type="button" onClick={onClose}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
