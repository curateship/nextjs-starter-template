import * as React from "react"

import { TrackerDateFields } from "@/components/city-tracker/tracker-date-fields"
import { QuestionDropdown } from "@/components/shared/clicked-dropdown"
import { Checkbox } from "@/components/ui/checkbox"
import { FieldLabel } from "@/components/ui/field-label"
import { Label } from "@/components/ui/label"
import { closeListingForGood, loadCloseQuestion } from "@/lib/api/city-tracker/listings-joined"
import { getListingErrorMessage } from "@/lib/api/directory/listings"
import type { TrackerDate } from "@/lib/city-tracker/tracker-date"
import { formatDate } from "@/lib/format/format-time"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"

/**
 * "Close this listing?", before anything changes (Tyler, 21 Dec 2026, pick
 * 11). It opens at once and names the paid spot when the server answers,
 * because the open record can be a copy read before a spot was bought. Where
 * the site uses City tracker, a box ticked to start with puts the place there
 * too, in the same save (task city-tracker/01, Part 9).
 */
export function CloseListingQuestion({
  listingId,
  name,
  fixReports = false,
  onBefore,
  onCancel,
  onClosed,
}: {
  listingId: string
  name: string
  /** From the Reports row: every open "Closed for good" report on it is marked fixed too (Part 10). */
  fixReports?: boolean
  /** Saves what was typed first. False when something still isn't saved. */
  onBefore?: () => Promise<boolean>
  onCancel: () => void
  onClosed: () => void
}) {
  const read = useLoad(() => loadCloseQuestion(listingId), getListingErrorMessage, { keys: [listingId] })
  const [run, busy] = useAsyncAction(getListingErrorMessage)
  const [ticked, setTicked] = React.useState(true)
  /** Undefined until it is touched, and null while what is typed is unfinished. */
  const [picked, setPicked] = React.useState<TrackerDate | null>()
  const tracker = read.data?.tracker
  const date: TrackerDate | null = picked === undefined && tracker ? { start: tracker.today, exact: "day" } : (picked ?? null)
  return (
    <QuestionDropdown
      open
      onOpenChange={(open) => {
        if (!open) onCancel()
      }}
      title={`Close ${name}?`}
      description="For a place that has shut for good. Its page stays up and says Permanently closed, without its hours or phone, and it leaves every list, the map and the site's search. Set Status back to Published to reopen it."
      confirmLabel="Close listing"
      loading={busy}
      onConfirm={() =>
        void run(async () => {
          // Answered before the server did: wait for it, or City tracker would be left out without a word.
          if (!read.data && !read.error) throw new Error("Still checking this listing. Try again in a moment.")
          if (tracker && ticked && !date) throw new Error("Finish the date it closed.")
          if (onBefore && !(await onBefore())) throw new Error("Your last changes are not saved yet. Fix what is in red first.")
          await closeListingForGood(listingId, { closed: tracker && ticked ? date : null, fixReports })
          onClosed()
        })
      }
    >
      {read.data?.spotEnds ? (
        <p role="note" className="text-sm">
          Closing ends its featured spot, paid until {formatDate(read.data.spotEnds)}. No money is refunded.
        </p>
      ) : null}
      {read.error ? (
        <p role="note" className="text-sm">
          Could not check for a paid featured spot or for City tracker. If it has a spot, closing ends it and no money is refunded.
        </p>
      ) : null}
      {tracker ? (
        <div className="grid gap-3">
          <div className="flex items-center gap-2">
            <Checkbox
              id="close-tracker"
              checked={ticked}
              disabled={busy}
              onCheckedChange={(next) => {
                setTicked(next === true)
                // The date box is drawn again at today, so today is what is saved.
                setPicked(undefined)
              }}
            />
            <Label htmlFor="close-tracker">{tracker.place ? "Mark it closed on City tracker" : "Add it to City tracker"}</Label>
          </div>
          {ticked ? (
            <div className="grid gap-2">
              <FieldLabel htmlFor="close-date">When did it close?</FieldLabel>
              <TrackerDateFields
                id="close-date"
                value={{ start: tracker.today, exact: "day" }}
                today={tracker.today}
                disabled={busy}
                onChange={(next) => setPicked(next ?? null)}
              />
              {tracker.place || tracker.hasAddress ? null : (
                <p className="text-sm text-muted-foreground">It has no address, so it waits as a draft.</p>
              )}
            </div>
          ) : null}
        </div>
      ) : null}
    </QuestionDropdown>
  )
}
