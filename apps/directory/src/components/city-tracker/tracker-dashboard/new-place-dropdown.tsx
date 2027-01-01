import { useNavigate, useRouter } from "@tanstack/react-router"

import { SamePlaceNote } from "@/components/city-tracker/tracker-dashboard/same-place-note"
import { TrackerDateFields } from "@/components/city-tracker/tracker-date-fields"
import { NewListingPick } from "@/components/directory/new-listing-pick"
import { NewType } from "@/components/directory/type-choices"
import { NewChoice, NewQuestion, NewRecord, NewText } from "@/components/shared/three-panel/new-record"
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
  type TrackerKind,
  type TrackerStatus,
} from "@/lib/city-tracker/tracker-fields"
import { dayFromPicker } from "@/lib/events/picker-day"

/** What the date box asks for each status, and the words for having none. Closed always has one (Part 3). */
export const DATE_QUESTIONS: Record<TrackerStatus, { ask: string; none?: string }> = {
  soon: { ask: "When does it open?", none: "No date yet" },
  building: { ask: "When does it open?", none: "No date yet" },
  open: { ask: "When did it open?", none: "Not known" },
  closed: { ask: "When did it close?" },
}

const EMPTY = {
  name: "",
  address: "",
  status: "soon" as TrackerStatus,
  /** Undefined while it is half typed. */
  date: null as TrackerDate | null | undefined,
  listing: null as ListingChoice | null,
  kindId: "",
}
const STATUSES = TRACKER_STATUSES.map((status) => ({ value: status, label: TRACKER_STATUS_LABELS[status] }))

/** A closed place starts at today, and every other one at no date: most places added open have been for years. */
const withStatus = (status: TrackerStatus) => ({
  status,
  date: status === "closed" ? { start: dayFromPicker(new Date()), exact: "day" as const } : null,
})

/**
 * New place: a name, an address, a status and its date, and the listing it is.
 * Only a name is needed. It is a draft, and opens on the right for the rest.
 */
export function NewPlaceDropdown({
  left,
  kinds = [],
  filtered,
}: {
  left?: boolean
  kinds?: TrackerKind[]
  /** What the list is filtered to. */
  filtered?: { kind?: string; status?: TrackerStatus }
}) {
  const router = useRouter()
  const navigate = useNavigate()
  return (
    <NewRecord
      noun="place"
      left={left}
      empty={EMPTY}
      missing={({ name, date }) => ({
        name: name.trim() ? undefined : "Give the place a name.",
        date: date === undefined ? "Finish the date." : undefined,
      })}
      // The boxes are drawn again, and a half typed date is not kept in them.
      onOpen={({ values, set }) => {
        set({ kindId: kinds.some((kind) => kind.id === filtered?.kind) ? filtered!.kind! : "" })
        if (filtered?.status) set(withStatus(filtered.status))
        else if (values.date === undefined) set(withStatus(values.status))
      }}
      describeError={getTrackerErrorMessage}
      create={({ name, address, status, date, listing, kindId }) =>
        saveNewTrackerPlace({
          name: name.trim(),
          address: address.trim() || undefined,
          standing: { status, date },
          listingId: listing?.id,
          kindId: kindId || null,
        })
      }
      onCreated={async (made) => {
        await router.invalidate()
        // A new place is a draft, so it opens under Draft.
        await navigate({ to: "/admin/city-tracker", search: { tab: "draft", open: made.id } })
      }}
    >
      {(form) => {
        const { name, address, status, date, listing } = form.values
        return (
          <>
            <NewText
              form={form}
              name="name"
              label="Name"
              hint="It starts as a draft, so nothing is public yet."
              max={TRACKER_NAME_MAX}
              example="Bar Nori"
              autoFocus
            />
            <NewText
              form={form}
              name="address"
              label="Address"
              hint="It can be rough, such as a street corner. A place needs one before it is published."
              max={TRACKER_ADDRESS_MAX}
              example={listing?.address || "Queen St W and Ossington Ave"}
            >
              <SamePlaceNote typed={{ name, address: address || (listing?.address ?? "") }} />
            </NewText>
            <NewChoice
              form={form}
              name="status"
              label="Status"
              options={STATUSES}
              onPick={(next) => form.set(withStatus(readTrackerStatus(next) ?? "soon"))}
            />
            <NewQuestion
              form={form}
              name="date"
              label={DATE_QUESTIONS[status].ask}
              hint={isUpcoming({ status }) ? "As exact as you know: a day, a month, a season or a year." : undefined}
            >
              <TrackerDateFields
                key={status}
                id={form.id("date")}
                value={date ?? null}
                today={dayFromPicker(new Date())}
                none={DATE_QUESTIONS[status].none}
                disabled={form.saving}
                invalid={Boolean(form.problem("date"))}
                onChange={(next) => form.set({ date: next })}
              />
            </NewQuestion>
            <NewQuestion form={form} name="listing" label="Its listing" hint="Its name and address are used where you leave yours empty.">
              <NewListingPick
                form={form}
                onPick={(picked) => form.set({ listing: picked, name: name.trim() ? name : picked.title })}
              />
            </NewQuestion>
            <NewType form={form} kinds={kinds} filtered={filtered?.kind === "none" ? undefined : filtered?.kind} />
          </>
        )
      }}
    </NewRecord>
  )
}
