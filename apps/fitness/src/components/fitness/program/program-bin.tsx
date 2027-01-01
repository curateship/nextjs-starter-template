import * as React from "react"
import { DumbbellIcon, ImageIcon, Loader2Icon, NotebookPenIcon, Trash2Icon, Undo2Icon } from "lucide-react"

import { runBin } from "@/components/fitness/move-to-bin"
import { useProgramAction } from "@/components/fitness/program/use-program-action"
import { FormDropdown, WIDE_DROPDOWN } from "@/components/shared/clicked-dropdown"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { loadBin, type BinRow } from "@/lib/api/fitness/bin"
import { BIN_DAYS, BIN_KINDS, binGoesLine, type BinKind } from "@/lib/fitness/bin"
import { formatDay } from "@/lib/fitness/dates"
import { getFitnessErrorMessage } from "@/lib/fitness/errors"
import { useLoad } from "@/lib/hooks/use-load"

const KIND_ICONS: Record<BinKind, typeof Trash2Icon> = {
  program: DumbbellIcon,
  workout: DumbbellIcon,
  photoDay: ImageIcon,
  note: NotebookPenIcon,
}

/**
 * A program's own Bin, from its ⋮, laid out as a trip's is in Travel (Tyler, 1
 * Jan 2027, Part 23): deleted workouts, photo days and notes, newest first.
 *
 * - **Put back** is one click. With two rows or more, Put all back does the lot.
 * - **Delete for good** asks on the row itself, since it can't be undone.
 * - **A coach** never sees notes, sees photo days only while the client lets
 *   them see photos, and can only look (`readOnly`).
 */
export function ProgramBin({
  programId,
  timeZone,
  readOnly,
  onClose,
}: {
  programId: string
  timeZone?: string
  readOnly: boolean
  onClose: () => void
}) {
  const read = useLoad(() => loadBin({ programId }), getFitnessErrorMessage)
  const [act, busy] = useProgramAction()
  const [working, setWorking] = React.useState<string | null>(null)
  const [purging, setPurging] = React.useState<string | null>(null)
  const rows = read.data

  /** Each kind goes in its own call, and only what went through leaves the list. */
  async function run(action: "putBack" | "forGood", picked: readonly BinRow[], mark: string) {
    setWorking(mark)
    const gone = new Set<string>()
    await act(async () => {
      for (const kind of BIN_KINDS) {
        const ids = picked.filter((row) => row.kind === kind).map((row) => row.id)
        if (ids.length) for (const id of (await runBin(action, kind, ids)).done) gone.add(id)
      }
    })
    read.setData((was) => was?.filter((row) => !gone.has(row.id)) ?? null)
    setWorking(null)
    setPurging(null)
  }

  return (
    <FormDropdown
      open
      title="Bin"
      tip={`Deleted workouts, photo days and notes stay here for ${BIN_DAYS} days, then go for good.`}
      width={WIDE_DROPDOWN}
      busy={busy}
      onClose={onClose}
      footer={
        <>
          {rows && rows.length > 1 && !readOnly ? (
            <Button type="button" variant="outline" size="sm" className="mr-auto" disabled={busy} onClick={() => void run("putBack", rows, "all")}>
              {working === "all" ? <Loader2Icon className="animate-spin" /> : <Undo2Icon />}
              Put all back
            </Button>
          ) : null}
          <Button type="button" size="sm" disabled={busy} onClick={onClose}>
            Done
          </Button>
        </>
      }
    >
      {!rows ? (
        read.error ? <ErrorRow message={read.error} onRetry={read.retry} className="py-4" /> : <LoadingRow label="Loading the Bin…" className="py-0" />
      ) : rows.length === 0 ? (
        <p className="py-2 text-sm text-muted-foreground">The Bin is empty.</p>
      ) : (
        <ul className="grid grid-cols-[minmax(0,1fr)] divide-y">
          {rows.map((row) => {
            const Icon = KIND_ICONS[row.kind]
            const spins = working === row.id
            return (
              <li key={row.id} className="flex min-w-0 flex-wrap items-center justify-end gap-x-3 gap-y-2 py-2">
                <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                <span className="grid min-w-32 flex-1">
                  <span className="truncate text-sm font-medium">{row.name}</span>
                  <span className="truncate text-xs text-muted-foreground">
                    {binGoesLine(row.deletedAt, timeZone)}
                    {row.day ? ` · ${formatDay(row.day)}` : ""}
                  </span>
                </span>
                {readOnly ? null : purging === row.id ? (
                  <span className="flex shrink-0 items-center gap-2">
                    <span className="text-xs text-muted-foreground">Can't be put back.</span>
                    <Button type="button" variant="destructive" size="sm" disabled={busy} onClick={() => void run("forGood", [row], row.id)}>
                      {spins ? <Loader2Icon className="animate-spin" /> : null}
                      Delete for good
                    </Button>
                    <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => setPurging(null)}>
                      Cancel
                    </Button>
                  </span>
                ) : (
                  <span className="flex shrink-0 items-center gap-1">
                    <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void run("putBack", [row], row.id)}>
                      {spins ? <Loader2Icon className="animate-spin" /> : <Undo2Icon />}
                      Put back
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Delete ${row.name} for good`}
                      disabled={busy}
                      onClick={() => setPurging(row.id)}
                    >
                      <Trash2Icon />
                    </Button>
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </FormDropdown>
  )
}
