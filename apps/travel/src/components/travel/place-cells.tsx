import * as React from "react"

import { ChoiceCell, LinkCell, NoneCell } from "@/components/shared/table-cells"
import { CellButton, PickCell } from "@/components/travel/cells"
import { RowCopyQuestion, type AskedInRow } from "@/components/travel/copy-question"
import { PlaceSearchField } from "@/components/travel/place-search-field"
import { StarPicker } from "@/components/travel/star-picker"
import { RatingValue } from "@/components/travel/stars"
import { useTripAction } from "@/components/travel/use-trip-action"
import { useSavedPlaceSaving } from "@/components/travel/use-saved-place-saving"
import { Label } from "@/components/ui/label"
import { saveRepeat } from "@/lib/api/travel/repeats"
import { editSavedPlace, type SavedPlace } from "@/lib/api/travel/saved-places"
import type { TripPlace } from "@/lib/api/travel/trips-dashboard"
import { saveActivity } from "@/lib/api/travel/trips"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import type { TripCopies } from "@/lib/travel/place-copies"
import type { PlaceBeen } from "@/lib/travel/places-filter"
import { BEFORE_TRAVEL, placeFacts, rowRating, visitCount, visitLine, type PlaceRow } from "@/lib/travel/trips-lists"

type SavedPatch = Partial<Pick<SavedPlace, "title" | "typeId" | "been">>
type CardPatch = Partial<Pick<TripPlace, "title" | "typeId" | "rating">>

/**
 * Saves a place from its row in the Places table or on a trip's own lists
 * (Travel trips 4, part 9): a saved one in Places, and one from a trip on that
 * trip's card. A place kept in both asks about the other, as its panel does,
 * and `question` drops from the row that was changed.
 */
export function usePlaceRows({
  onSavedChange,
  onCardChange,
  onCopied,
}: {
  onSavedChange: (placeId: string, change: Partial<SavedPlace>) => void
  onCardChange: (cardId: string, change: CardPatch) => void
  /** Change it too was clicked, so what was read of the other side is old. */
  onCopied: () => void
}) {
  const [run, busy] = useTripAction(getTravelErrorMessage)
  const [asked, setAsked] = React.useState<AskedInRow | null>(null)
  const askTrips = React.useCallback(
    (placeId: string, found: TripCopies | null) => setAsked(found ? { rowId: placeId, found } : null),
    []
  )

  const savePlace = (place: Pick<SavedPlace, "id">, patch: SavedPatch) =>
    run(async () => {
      const { onTrips = null, ...city } = (await editSavedPlace({ savedPlaceId: place.id, ...patch })) ?? {}
      onSavedChange(place.id, { ...patch, ...city })
      askTrips(place.id, onTrips)
    })

  const saveCard = (card: Pick<TripPlace, "id" | "repeat">, patch: CardPatch, rowId = card.id) =>
    run(async () => {
      if (card.repeat) await saveRepeat({ repeatId: card.id, fromDay: null, patch })
      else {
        const copy = (await saveActivity({ activityId: card.id, ...patch }))?.inPlaces
        setAsked(copy?.fields.length ? { rowId, activityId: card.id, copy } : null)
      }
      onCardChange(card.id, patch)
    })

  return {
    onSavedChange,
    askTrips,
    savePlace,
    saveCard,
    /** What the name and the type save, whichever kind the place is. */
    save: (row: PlaceRow, patch: Pick<SavedPatch, "title" | "typeId">) =>
      row.kind === "saved" ? savePlace(row.saved, patch) : saveCard(row.card, patch),
    question: asked ? (
      <RowCopyQuestion
        asked={asked}
        run={run}
        busy={busy}
        onDone={(changed) => {
          setAsked(null)
          if (changed) onCopied()
        }}
      />
    ) : null,
  }
}

type PlaceRows = ReturnType<typeof usePlaceRows>

/** A saved place's address, searched for in the cell as in its panel. */
export function AddressCell({ place, rows, readOnly }: { place: SavedPlace; rows: PlaceRows; readOnly: boolean }) {
  // Held by the cell and not by its box: a Google photo can land after the box has gone.
  const { pickPlace } = useSavedPlaceSaving(place, rows.onSavedChange, rows.askTrips)
  const address = place.place?.address || place.place?.name
  const words = address ? <span className="block max-w-36 truncate @3xl:max-w-64">{address}</span> : <NoneCell />
  if (readOnly) return words
  const id = `row-${place.id}-address`
  return (
    <PickCell
      label={`Address of ${place.title}: ${address ?? "None"}`}
      box={(close) => (
        <div className="grid gap-1.5">
          <Label htmlFor={id}>Address</Label>
          <PlaceSearchField
            id={id}
            defaultValue={place.place?.name || place.place?.address || ""}
            onPick={(details) => {
              close()
              void pickPlace(details)
            }}
          />
        </div>
      )}
    >
      {words}
    </PickCell>
  )
}

/** Saved's mark on a place he has been to: his latest stars after it, when he gave any (Travel features 11, part 28). */
export function BeenMark({ been, className }: { been: PlaceBeen | undefined; className?: string }) {
  if (!been) return null
  return (
    <span className={className ?? "inline-flex items-center gap-1.5"}>
      Been
      {been.rating === null ? null : <RatingValue rating={been.rating} />}
    </span>
  )
}

/** The tick on a saved place. A trip says it for one he went to there, so that one opens the trip's card. */
export function BeenCell({
  place,
  been,
  rows,
  readOnly,
}: {
  place: SavedPlace
  been: PlaceBeen | undefined
  rows: PlaceRows
  readOnly: boolean
}) {
  if (readOnly) return been ? <BeenMark been={been} /> : <NoneCell />
  if (been?.card) {
    const { id, tripId, tripName } = been.card
    return (
      <LinkCell to="/trips/$tripId" params={{ tripId }} search={{ open: id }} aria-label={`Been to ${place.title}. Open it on ${tripName}`}>
        <BeenMark been={been} />
      </LinkCell>
    )
  }
  return (
    <ChoiceCell
      label={`Been to ${place.title}`}
      value={place.been ? "been" : "no"}
      options={[
        { value: "been", label: "Been" },
        { value: "no", label: "Not been yet" },
      ]}
      onPick={(next) => rows.savePlace(place, { been: next === "been" })}
    >
      {(value) => (value === "been" ? "Been" : <NoneCell />)}
    </ChoiceCell>
  )
}

/** Where a place was visited: its trip and day, which a click opens. */
export function VisitCell({ row, readOnly }: { row: PlaceRow; readOnly: boolean }) {
  if (row.kind === "saved") return BEFORE_TRAVEL
  const words = visitLine(row.card, visitCount(row))
  if (readOnly) return <span className="block max-w-64 truncate">{words}</span>
  return (
    <LinkCell to="/trips/$tripId" params={{ tripId: row.card.tripId }} search={{ open: row.card.id }}>
      {words}
    </LinkCell>
  )
}

/** His stars on a visit. A place ticked Been here was on no trip, so it has none to give. */
export function PlaceRatingCell({ row, rows, readOnly }: { row: PlaceRow; rows: PlaceRows; readOnly: boolean }) {
  const rating = <RatingValue rating={rowRating(row)} />
  if (readOnly || row.kind === "saved") return rating
  const { title } = placeFacts(row)
  // The stars shown are the latest visit's that has any, so those are the ones that change.
  const visit = row.visits.find((each) => each.rating !== null) ?? row.card
  return (
    <PickCell
      label={`Rating of ${title}`}
      trigger={<CellButton aria-label={`Rating of ${title}`}>{rating}</CellButton>}
      box={(close) => (
        <StarPicker
          label="Rating"
          value={visit.rating}
          onPick={(stars) => {
            close()
            void rows.saveCard(visit, { rating: stars }, row.id)
          }}
        />
      )}
    />
  )
}
