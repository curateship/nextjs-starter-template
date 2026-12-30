import * as React from "react"
import { useNavigate, useRouter } from "@tanstack/react-router"
import { PlusIcon } from "lucide-react"

import { SamePlaceNote } from "@/components/city-tracker/tracker-dashboard/same-place-note"
import { TrackerDateFields } from "@/components/city-tracker/tracker-date-fields"
import { ListingPicker } from "@/components/directory/listing-picker"
import { BoxProblem } from "@/components/shared/box-problem"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { NewRecordDropdown } from "@/components/shared/new-record-dropdown"
import { Button } from "@/components/ui/button"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { getTrackerErrorMessage, saveNewTrackerPlace } from "@/lib/api/city-tracker/places"
import type { ListingChoice } from "@/lib/api/posts/posts"
import type { TrackerDate } from "@/lib/city-tracker/tracker-date"
import {
  isUpcoming,
  readTrackerStatus,
  TRACKER_ADDRESS_MAX,
  TRACKER_NAME_MAX,
  TRACKER_STATUS_LABELS,
  TRACKER_STATUSES,
  type TrackerStatus,
} from "@/lib/city-tracker/tracker-fields"
import { dayFromPicker } from "@/lib/events/picker-day"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useNeededBoxes } from "@/lib/hooks/use-needed-boxes"

/** What the date box asks for each status, and the words for having none. Closed always has one (Part 3). */
export const DATE_QUESTIONS: Record<TrackerStatus, { ask: string; none?: string }> = {
  soon: { ask: "When does it open?", none: "No date yet" },
  building: { ask: "When does it open?", none: "No date yet" },
  open: { ask: "When did it open?", none: "Not known" },
  closed: { ask: "When did it close?" },
}

/**
 * New place, as a dropdown form under its button (task city-tracker/01, Part
 * 1), as New person is: a name, an address, a status and its date, or a
 * listing to start from. Only a name is needed. The new place is a draft, and
 * opens on the right, where the rest is filled in.
 *
 * Two buttons open it: the Places row's New place, and the + in the left
 * page's header (`left`).
 */
export function NewPlaceDropdown({ left = false }: { left?: boolean }) {
  const router = useRouter()
  const navigate = useNavigate()
  const [open, setOpen] = React.useState(false)
  const [name, setName] = React.useState("")
  const [address, setAddress] = React.useState("")
  const [status, setStatus] = React.useState<TrackerStatus>("soon")
  // A closed place starts at today, and every other one at no date: most places added open have been for years.
  const [date, setDate] = React.useState<TrackerDate | null | undefined>(null)
  const [listing, setListing] = React.useState<ListingChoice | null>(null)
  const [run, saving] = useAsyncAction(getTrackerErrorMessage)
  const id = left ? "new-place-left" : "new-place"
  const today = dayFromPicker(new Date())

  const needed = useNeededBoxes({
    [`${id}-name`]: name.trim() ? undefined : "Give the place a name.",
    [`${id}-date`]: date === undefined ? "Finish the date." : undefined,
  })
  const pickStatus = (next: TrackerStatus) => {
    setStatus(next)
    setDate(next === "closed" ? { start: today, exact: "day" } : null)
  }

  const submit = () => {
    if (needed.refused()) return
    void run(async () => {
      const made = await saveNewTrackerPlace({
        name: name.trim(),
        address: address.trim() || undefined,
        standing: { status, date },
        listingId: listing?.id,
      })
      setName("")
      setAddress("")
      pickStatus("soon")
      setListing(null)
      needed.startAgain()
      setOpen(false)
      await router.invalidate()
      // A new place is a draft, so it opens under Draft.
      await navigate({ to: "/admin/city-tracker", search: { tab: "draft", open: made.id } })
    })
  }

  return (
    <NewRecordDropdown
      label="New place"
      open={open}
      onOpenChange={(next) => {
        needed.startAgain()
        // The boxes are drawn again, and a half typed date is not kept in them.
        if (next && date === undefined) pickStatus(status)
        setOpen(next)
      }}
      submitLabel="Create place"
      busy={saving}
      onSubmit={submit}
      align={left ? "start" : "end"}
      trigger={
        left ? (
          <Button type="button" variant="ghost" size="icon" aria-label="New place" className="shrink-0">
            <PlusIcon className="size-4" />
          </Button>
        ) : (
          <DashboardToolbarButton type="button" aria-label="New place">
            <PlusIcon className="size-4" />
            <span className="@max-3xl:sr-only">New place</span>
          </DashboardToolbarButton>
        )
      }
    >
      <div className="grid gap-2">
        <FieldLabel htmlFor={`${id}-name`} hint="It starts as a draft, so nothing is public yet.">
          Name
        </FieldLabel>
        <Input
          id={`${id}-name`}
          autoFocus
          autoComplete="off"
          maxLength={TRACKER_NAME_MAX}
          placeholder="Bar Nori"
          value={name}
          disabled={saving}
          {...needed.mark(`${id}-name`)}
          onChange={(event) => setName(event.target.value)}
        />
        <BoxProblem id={`${id}-name`} words={needed.words(`${id}-name`)} />
      </div>
      <div className="grid gap-2">
        <FieldLabel htmlFor={`${id}-address`} hint="It can be rough, such as a street corner. A place needs one before it is published.">
          Address
        </FieldLabel>
        <Input
          id={`${id}-address`}
          autoComplete="off"
          maxLength={TRACKER_ADDRESS_MAX}
          placeholder={listing?.address || "Queen St W and Ossington Ave"}
          value={address}
          disabled={saving}
          onChange={(event) => setAddress(event.target.value)}
        />
        <SamePlaceNote typed={{ name, address: address || (listing?.address ?? "") }} />
      </div>
      <div className="grid gap-2">
        <FieldLabel htmlFor={`${id}-status`}>Status</FieldLabel>
        <Select value={status} disabled={saving} onValueChange={(next) => pickStatus(readTrackerStatus(next) ?? "soon")}>
          <SelectTrigger id={`${id}-status`} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {TRACKER_STATUSES.map((each) => (
              <SelectItem key={each} value={each}>
                {TRACKER_STATUS_LABELS[each]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-2">
        <FieldLabel
          htmlFor={`${id}-date`}
          hint={isUpcoming({ status }) ? "As exact as you know: a day, a month, a season or a year." : undefined}
        >
          {DATE_QUESTIONS[status].ask}
        </FieldLabel>
        <TrackerDateFields
          key={status}
          id={`${id}-date`}
          value={date ?? null}
          today={today}
          none={DATE_QUESTIONS[status].none}
          disabled={saving}
          invalid={Boolean(needed.words(`${id}-date`))}
          onChange={setDate}
        />
        <BoxProblem id={`${id}-date`} words={needed.words(`${id}-date`)} />
      </div>
      <div className="grid gap-2">
        <span className="text-sm font-medium">Its listing</span>
        {listing ? (
          <div className="flex min-w-0 items-center gap-2">
            <span className="min-w-0 flex-1 truncate text-sm">{listing.title}</span>
            <Button type="button" variant="ghost" size="sm" disabled={saving} onClick={() => setListing(null)}>
              Take off
            </Button>
          </div>
        ) : (
          <div>
            <ListingPicker
              label="Start from a listing"
              inputId={`${id}-listing`}
              disabled={saving}
              onPick={(picked) => {
                setListing(picked)
                if (!name.trim()) setName(picked.title)
              }}
            />
          </div>
        )}
      </div>
    </NewRecordDropdown>
  )
}
