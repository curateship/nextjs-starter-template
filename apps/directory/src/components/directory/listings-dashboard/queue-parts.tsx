import * as React from "react"

import { Chip } from "@/components/crm/crm-table"
import { FilterRow } from "@/components/admin-dashboard/list-parts"
import { FilterPopover } from "@/components/shared/filter-popover"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { waitedText, waitedTooLong } from "@/lib/directory/listings-dashboard-page"
import { useListSearchNavigate } from "@/lib/nav/list-search"
import { cn } from "@/lib/utils"

/**
 * What the four queues (Submissions, Claims, Owner changes and Reports)
 * share: the chip saying how long a record has waited, and the Status filter
 * that opens on the waiting ones (Tyler's polish picks, 18 Nov 2026).
 */

/** The chip saying how long a waiting record has waited, amber from three days (Tyler, 18 Nov 2026). */
export function WaitedChip({ since }: { since: Date | string }) {
  const long = waitedTooLong(since)
  return (
    <Chip muted={!long} className={cn(long && "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300")}>
      {waitedText(since)}
    </Chip>
  )
}

/** A queue's Status filter, Waiting first and open by default, then the rest, then every one. */
export function QueueStatusFilter({
  id,
  value,
  options,
  waiting,
}: {
  id: string
  /** The status in the address, "all", or none for the waiting one. */
  value: string | undefined
  options: { value: string; label: string }[]
  waiting: string
}) {
  const setListSearch = useListSearchNavigate()
  const shown = value ?? waiting
  return (
    <FilterPopover
      contentClassName="w-60"
      count={value ? 1 : 0}
      onClear={() => setListSearch({ status: undefined, page: undefined })}
      save={null}
    >
      <FilterRow id={id} label="Status">
        <Select
          value={shown}
          onValueChange={(next) => setListSearch({ status: next === waiting ? undefined : next, page: undefined })}
        >
          <SelectTrigger id={id} className="h-8 w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {options.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
            <SelectItem value="all">All</SelectItem>
          </SelectContent>
        </Select>
      </FilterRow>
    </FilterPopover>
  )
}

/**
 * The notes back being written, kept by request for as long as the list is
 * open (polish/21, Part 13). The right panel starts afresh for each row, and
 * a half-written note used to go with it. Kept by the request's own id, so a
 * note never shows on another person's, and dropped once that request is
 * answered.
 */
export function useKeptNotes() {
  const [notes, setNotes] = React.useState<ReadonlyMap<string, string>>(() => new Map())
  return {
    /** One request's note and how to change it, for its record on the right. */
    noteFor: (id: string) => ({
      note: notes.get(id) ?? "",
      setNote: (note: string) => setNotes((was) => new Map(was).set(id, note)),
    }),
    drop: (ids: string[]) => setNotes((was) => new Map([...was].filter(([id]) => !ids.includes(id)))),
  }
}

type KeptNote = ReturnType<ReturnType<typeof useKeptNotes>["noteFor"]>

/** What a queue's record takes: its request's kept note, and what to do once it is answered. */
export type AnswerProps = KeptNote & { onDecided: () => void }

/**
 * A single Reject, Turn down or Dismiss on a record asks first, the way the
 * same action on ticked rows always did. Each one sends an email or closes
 * something for good, and a press on the wrong record used to go straight
 * through. `ask` takes what to run once the answer is yes; `dialog` goes
 * anywhere in the record.
 */
export function useAskFirst({
  title,
  description,
  confirmLabel,
  busy,
}: {
  title: string
  description: string
  confirmLabel: string
  busy: boolean
}) {
  const [pending, setPending] = React.useState<{ go: () => void } | null>(null)
  return {
    ask: (go: () => void) => setPending({ go }),
    dialog: (
      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(open) => {
          if (!open) setPending(null)
        }}
        title={title}
        description={description}
        confirmLabel={confirmLabel}
        destructive
        loading={busy}
        onConfirm={() => {
          const go = pending?.go
          setPending(null)
          go?.()
        }}
      />
    ),
  }
}
