import { MapPinIcon, Trash2Icon } from "lucide-react"

import { EmptyRecord } from "@/components/crm/record-frame"
import type { RecordAction } from "@/components/shared/record-footer"
import { ActivityPanel } from "@/components/travel/activity-panel"
import { addToDayAction } from "@/components/travel/add-to-day"
import { PlaceRecord } from "@/components/travel/place-record"
import { useTrip } from "@/components/travel/trip-context"
import { usePlaceList } from "@/components/travel/use-place-list"
import { useTripAction } from "@/components/travel/use-trip-action"
import { changeSavedPlaceList, editSavedPlace, loadSavedPlace, type SavedPlace } from "@/lib/api/travel/saved-places"
import { useLoad } from "@/lib/hooks/use-load"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { openOnDay } from "@/lib/travel/repeat-cards"
import type { TripCopies } from "@/lib/travel/place-copies"
import type { YourItem } from "@/lib/travel/trip-places"
import { savedRow, type PlaceRow } from "@/lib/travel/trips-lists"

/**
 * The right panel while a list of places is open (Travel features 11, part 12;
 * Tyler, 29 Dec 2026: "The trip's card"). A place on the trip is its card, as
 * the Board opens it. One that isn't on it yet is the saved place, or the place
 * on the trip he went on, as Places draws them, with Add to a day at the foot.
 */
export function TripPlacePanel() {
  const { repeats, list } = useTrip()
  const { shown } = usePlaceList()
  if (!shown) return <EmptyRecord title="Place" icon={<MapPinIcon aria-hidden />} line="Places show here once there are some." hideLabel="Hide the place" />
  if (shown.kind === "card" || shown.kind === "repeat") {
    const id = list?.open?.startsWith(`${shown.id}~`) ? list.open : openOnDay(repeats, shown.id)
    return <ActivityPanel key={id} activityId={id} />
  }
  return <YourPlace key={shown.id} item={shown} />
}

/** The list holds the first line of its notes. The rest is read as it opens, and until then nothing on it can be typed over. */
function YourPlace({ item }: { item: YourItem }) {
  const { page, refresh, readOnly, list } = useTrip()
  const [run] = useTripAction(getTravelErrorMessage)
  const saved = item.kind === "saved" ? item.saved : null
  const read = useLoad(async () => (saved && !readOnly ? loadSavedPlace(saved.id) : null), getTravelErrorMessage, { keys: [item.id, readOnly] })
  const row: PlaceRow = saved
    ? savedRow(read.data ?? { ...saved, notes: "" })
    : { kind: "trip", id: item.visits[0].id, card: item.visits[0], visits: item.visits }

  /** On the right at once, and in the lists once the trip is read again. */
  function change(id: string, patch: Partial<SavedPlace>) {
    read.setData((was) => (was && was.id === id ? { ...was, ...patch } : was))
    void refresh()
  }
  const actions: RecordAction[] = readOnly
    ? []
    : [
        addToDayAction([item], (id) => list?.change({ listOpen: id })),
        ...(saved
          ? [
              {
                tick: "delete",
                label: "Delete",
                icon: Trash2Icon,
                destructive: true,
                act: () =>
                  void run(async () => {
                    await changeSavedPlaceList([item.id], "bin")
                    await refresh()
                  }),
              },
            ]
          : []),
      ]
  return (
    <PlaceRecord
      row={row}
      types={page.types}
      actions={actions}
      reading={saved !== null && read.data === null ? { line: item.line, error: read.error, retry: read.retry } : undefined}
      onSavedChange={change}
      onRename={async (place, title) => {
        let onTrips: TripCopies | null = null
        const ok = await run(async () => {
          onTrips = (await editSavedPlace({ savedPlaceId: place.id, title }))?.onTrips ?? null
        })
        // The box stays open on a refused name.
        if (!ok) throw new Error(title)
        change(place.id, { title })
        return onTrips
      }}
      onCardChange={() => void refresh()}
      onTripsChanged={() => void refresh()}
    />
  )
}
