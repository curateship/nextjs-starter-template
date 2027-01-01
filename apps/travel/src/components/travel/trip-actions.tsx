import * as React from "react"
import { useNavigate, useRouter } from "@tanstack/react-router"
import { ArchiveIcon, ArchiveRestoreIcon, ArrowUpRightIcon, CopyIcon, Trash2Icon, Undo2Icon } from "lucide-react"

import { QuestionDropdown } from "@/components/shared/clicked-dropdown"
import type { RecordAction } from "@/components/shared/record-footer"
import { DuplicateTrip } from "@/components/travel/duplicate-trip"
import { useTripBin } from "@/components/travel/use-trip-bin"
import { archiveTrip } from "@/lib/api/travel/trip-admin"
import { purgeTripById, restoreTripById, type TripListRow } from "@/lib/api/travel/trips"
import { describeBulkResult } from "@/lib/format/bulk-result"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { showErrorToast } from "@/lib/toast/error-toast"

/** One change to trips at a time, whichever of them it is. */
export function useTripWork() {
  const [run, running] = useAsyncAction(getTravelErrorMessage)
  const bin = useTripBin()
  return { run, bin, busy: running || bin.busy }
}

/**
 * What can be done to a trip, for the Trips table, the picked trip's footer
 * and a trip's bar in Overview's Year (Travel trips 4, part 24). Each of these
 * takes trips off where they show, so `onGone` hears which went before the
 * lists are read again. `questions` is drawn once, for what asks first.
 */
export function useTripActions({ run, bin, busy }: ReturnType<typeof useTripWork>, onGone?: (ids: string[]) => Promise<void>) {
  const router = useRouter()
  const navigate = useNavigate()
  const [copying, setCopying] = React.useState<TripListRow | null>(null)
  // Delete for good, from the Bin: the one delete that asks first.
  const [purging, setPurging] = React.useState<TripListRow[] | null>(null)
  const closingPurging = useLastValue(purging)
  const shownPurging = purging ?? closingPurging

  const open = (trip: TripListRow) => void navigate({ to: "/trips/$tripId", params: { tripId: trip.id } })

  /**
   * Runs one change on each picked trip, carrying on past a trip that fails, then
   * says how many didn't go through (UI standard, tables: describeBulkResult).
   */
  async function eachTrip(list: TripListRow[], change: (trip: TripListRow) => Promise<unknown>, verb: string) {
    const done: string[] = []
    let failed = 0
    const ok = await run(async () => {
      for (const trip of list) {
        try {
          await change(trip)
          done.push(trip.id)
        } catch (error) {
          // One trip on its own says why it failed, not "0 of 1".
          if (list.length === 1) throw error
          failed += 1
        }
      }
    })
    if (!ok) return
    if (failed) showErrorToast(describeBulkResult({ done: done.length, kept: failed, one: "trip", many: "trips", verb }))
    await onGone?.(done)
    await router.invalidate()
  }

  const remove = (list: TripListRow[]) => void bin.binTrips(list, { onGone })
  /** Put back from the Bin, to the tab each came from. */
  const restore = (list: TripListRow[]) => void eachTrip(list, (trip) => restoreTripById(trip.id), "put back")
  const archive = (list: TripListRow[], archived: boolean) =>
    void eachTrip(list, (trip) => archiveTrip(trip.id, archived), archived ? "archived" : "brought back")

  /** What the ticked trips can do, all of them on one tab. */
  const bulk = (list: TripListRow[], tab: { bin: boolean; archived: boolean }): RecordAction[] =>
    tab.bin
      ? [
          { tick: "restore", label: "Put back", icon: Undo2Icon, primary: true, act: () => restore(list) },
          { tick: "purge", label: "Delete for good", short: "Delete", icon: Trash2Icon, destructive: true, act: () => setPurging(list) },
        ]
      : [
          tab.archived
            ? { tick: "archive", label: "Bring back", icon: ArchiveRestoreIcon, act: () => archive(list, false) }
            : { tick: "archive", label: "Archive", icon: ArchiveIcon, act: () => archive(list, true) },
          { tick: "delete", label: "Delete", icon: Trash2Icon, destructive: true, act: () => remove(list) },
        ]

  const actionsOf = (trip: TripListRow): RecordAction[] => [
    ...(trip.deletedAt
      ? []
      : ([
          { tick: "open", label: "Open trip", short: "Open", icon: ArrowUpRightIcon, primary: true, act: () => open(trip) },
          { tick: "copy", label: "Duplicate", short: "Copy", icon: CopyIcon, act: () => setCopying(trip) },
        ] satisfies RecordAction[])),
    ...bulk([trip], { bin: trip.deletedAt !== null, archived: trip.archived }),
  ]

  const many = (shownPurging?.length ?? 0) > 1
  return {
    open,
    bulk,
    actionsOf,
    questions: (
      <>
        {copying ? <DuplicateTrip key={copying.id} trip={copying} onClose={() => setCopying(null)} /> : null}
        <QuestionDropdown
          open={purging !== null}
          onOpenChange={(next) => (next ? undefined : setPurging(null))}
          title={many ? `Delete ${shownPurging?.length} trips for good?` : `Delete ${shownPurging?.[0]?.name ?? "the trip"} for good?`}
          description={
            many
              ? "They go at once, with every activity and note on them, and can't be put back."
              : "It goes at once, with every activity and note on it, and can't be put back."
          }
          confirmLabel="Delete for good"
          destructive
          loading={busy}
          onConfirm={async () => {
            if (!purging) return
            // The question stays open, its button working, until every trip has gone.
            await eachTrip(purging, (trip) => purgeTripById(trip.id), "deleted for good")
            setPurging(null)
          }}
        />
      </>
    ),
  }
}
