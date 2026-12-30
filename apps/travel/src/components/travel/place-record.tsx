import * as React from "react"
import { Link } from "@tanstack/react-router"
import { ExternalLinkIcon } from "lucide-react"

import type { RowMenuItem } from "@/components/crm/crm-row"
import { RecordFrame } from "@/components/crm/record-frame"
import { PanelHeading } from "@/components/shared/panel-card"
import { RatingValue } from "@/components/travel/stars"
import { AddToTrip } from "@/components/travel/add-to-trip"
import { mapsLink } from "@/components/travel/activity-place-fields"
import { OnTripsQuestion } from "@/components/travel/copy-question"
import { goingPlace } from "@/components/travel/place-actions"
import { PlaceLinesBox, PlaceReadLines, SavedPlaceDetails, TripCardLines } from "@/components/travel/place-details"
import { PlacePhoto } from "@/components/travel/place-photo"
import { ActivityTypeIcon } from "@/components/travel/type-icon"
import { useTravelOffline } from "@/components/travel/use-travel-offline"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import type { SavedPlace } from "@/lib/api/travel/saved-places"
import { BEFORE_TRAVEL, placeFacts, visitCount, visitLine, type PlaceRow } from "@/lib/travel/trips-lists"
import { sectionSearch } from "@/lib/travel/trips-search"
import type { TripPlace } from "@/lib/api/travel/trips-dashboard"
import type { TripListRow } from "@/lib/api/travel/trips"
import type { ActivityType } from "@/lib/api/travel/types"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { linesTop } from "@/lib/travel/panel-gutter"
import type { TripCopies } from "@/lib/travel/place-copies"
import { cn } from "@/lib/utils"

/**
 * The place picked in the Places section, in the right panel (Tyler,
 * 12 Nov 2026).
 *
 * - **Body:** one line for each detail, as an open activity has (Travel
 *   features 11, part 1), then its one photo, all in `place-details.tsx`. On a
 *   saved place the lines change it and its notes come last, and a click on
 *   its name in the header renames it (Travel polish 7, part 22); in the Bin
 *   or with no signal they only read. A place from a trip has its stars and
 *   Would go again as lines too, saved on the trip's card, and a link to the
 *   trip. One visited more than once lists every visit, each opening its card
 *   (Travel features 6, part 15), with Before Travel last when it is also
 *   ticked Been here (Travel features 7, part 4).
 * - **Foot:** Open in Google Maps and Add to a trip, then the bin; in the Bin,
 *   Put back and Delete for good. Only a place ticked Would go again can be
 *   added to a trip from Been, as on the trip page.
 *
 * The panel is kept from one place to the next. Everything a person can change
 * starts fresh for each place, by its key.
 */
export function PlaceRecord({
  row,
  types,
  trips,
  actions,
  busy,
  add,
  reading,
  onSavedChange,
  onRename,
  onCardChange,
  onTripsChanged,
}: {
  row: PlaceRow
  types: readonly ActivityType[]
  trips: readonly TripListRow[]
  /** The bin, or Put back and Delete for good: the list's own. */
  actions: RowMenuItem[]
  busy: boolean
  /** On a trip's own list, Add to a day in place of Add to a trip. */
  add?: React.ReactNode
  /** All of a saved place isn't read yet, or can't be: only the first line of its notes is known, so it is only to read. */
  reading?: { line: string | null; error: string | null; retry: () => void }
  onSavedChange: (placeId: string, change: Partial<SavedPlace>) => void
  /** A saved place's name, written in the header, with what the save answered. Throws once the error is said, which keeps the box open. */
  onRename: (place: SavedPlace, title: string) => Promise<TripCopies | null>
  /** A trip card's stars or Would go again, as saved. */
  onCardChange: (card: TripPlace) => void
  /** Change it too was clicked, so the trips' activities have changed. */
  onTripsChanged: () => void
}) {
  const readOnly = useTravelOffline()
  const facts = placeFacts(row)
  const type = facts.typeId ? (types.find((each) => each.id === facts.typeId) ?? null) : null
  const binned = row.kind === "saved" && row.saved.deletedAt !== null
  const editable = row.kind === "saved" && !binned && !readOnly && !reading
  const going = readOnly ? null : goingPlace(row)
  // The question goes as another place opens, and a second change asks its own.
  const [asked, setAsked] = React.useState<{ of: string; found: TripCopies } | null>(null)
  const ask = React.useCallback((of: string, found: TripCopies | null) => (found ? setAsked({ of, found }) : undefined), [])
  const [run, changing] = useAsyncAction(getTravelErrorMessage)
  if (asked && asked.of !== row.id) setAsked(null)
  // The panel is one for every place, so each place starts at its top.
  const bodyRef = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => {
    bodyRef.current?.closest('[data-slot="scroll-area-viewport"]')?.scrollTo({ top: 0 })
  }, [row.id])

  return (
    <RecordFrame
      avatar={<ActivityTypeIcon type={type} />}
      title={facts.title}
      hideLabel="Hide the place"
      onRename={editable ? async (title) => ask(row.id, await onRename(row.saved, title)) : undefined}
      bodyClassName={linesTop(false)}
      body={
        <div ref={bodyRef} className="grid grid-cols-[minmax(0,1fr)] gap-3.75">
          {editable && asked ? (
            <OnTripsQuestion
              savedPlaceId={row.id}
              found={asked.found}
              run={run}
              busy={changing}
              onDone={(changed) => {
                setAsked(null)
                if (changed) onTripsChanged()
              }}
            />
          ) : null}
          {editable ? (
            <SavedPlaceDetails key={row.id} place={row.saved} types={types} onChange={onSavedChange} onAsk={ask} />
          ) : (
            <>
              <PlaceLinesBox>
                <PlaceReadLines
                  facts={facts}
                  type={type}
                  been={row.kind === "saved" ? { id: `saved-${row.id}-been`, ticked: row.saved.been } : undefined}
                />
                {row.kind === "trip" ? (
                  <TripCardLines key={row.card.id} card={row.card} readOnly={readOnly} addHint={!going && !add && !readOnly} onChange={onCardChange} />
                ) : null}
              </PlaceLinesBox>
              <PlacePhoto url={facts.photoUrl} credit={facts.photoCredit} type={type} searchWords={facts.title} />
              {row.kind === "trip" && visitCount(row) > 1 ? <Visits row={row} /> : null}
              {reading?.error ? (
                <ErrorRow message={reading.error} onRetry={reading.retry} className="py-0" />
              ) : reading?.line ? (
                <p className="text-sm">{reading.line}</p>
              ) : null}
              {reading?.line && readOnly ? <p className="text-xs text-muted-foreground">The rest of its notes needs a signal.</p> : null}
            </>
          )}
        </div>
      }
      footer={
        <>
          <span className="flex flex-wrap items-center gap-2">
            {facts.place ? (
              <Button asChild type="button" size="sm" variant="outline">
                <a href={mapsLink(facts.place)} target="_blank" rel="noreferrer">
                  <ExternalLinkIcon className="size-4" />
                  Google Maps
                </a>
              </Button>
            ) : null}
            {readOnly ? null : (add ?? (going ? <AddToTrip key={row.id} trips={trips} place={going} /> : null))}
          </span>
          {readOnly
            ? null
            : actions.map((action, index) => (
                <Tooltip key={action.label}>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={action.label}
                      disabled={busy}
                      className={cn(index === 0 && "ml-auto", action.destructive && "hover:text-destructive")}
                      onClick={action.onSelect}
                    >
                      {action.icon}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>{action.label}</TooltipContent>
                </Tooltip>
              ))}
        </>
      }
    />
  )
}

const visitRowClassName =
  "flex min-w-0 items-center gap-2 rounded px-1 py-1 text-sm hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"

/** Every visit to a place, the latest first, each opening its card on its trip; Before Travel is last and opens the saved place. */
function Visits({ row }: { row: Extract<PlaceRow, { kind: "trip" }> }) {
  return (
    <section className="relative grid gap-1.5" aria-label="Visits">
      <PanelHeading>{`${visitCount(row)} visits`}</PanelHeading>
      <ul className="grid gap-0.5">
        {row.visits.map((visit) => (
          <li key={visit.id}>
            <Link to="/trips/$tripId" params={{ tripId: visit.tripId }} search={{ open: visit.id }} className={visitRowClassName}>
              <span className="min-w-0 flex-1 truncate">{visitLine(visit)}</span>
              <RatingValue rating={visit.rating} className="shrink-0 text-xs" />
            </Link>
          </li>
        ))}
        {row.before ? (
          <li>
            <Link to="/trips" search={sectionSearch("places", { open: row.before.id })} className={visitRowClassName}>
              <span className="min-w-0 flex-1 truncate">{BEFORE_TRAVEL}</span>
            </Link>
          </li>
        ) : null}
      </ul>
    </section>
  )
}
