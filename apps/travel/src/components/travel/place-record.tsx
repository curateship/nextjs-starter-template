import * as React from "react"
import { Link } from "@tanstack/react-router"
import { ArrowUpRightIcon, ExternalLinkIcon, MapPinIcon, StarIcon } from "lucide-react"

import type { RowMenuItem } from "@/components/crm/crm-row"
import { RecordFrame } from "@/components/crm/record-frame"
import { PanelHeading } from "@/components/shared/panel-card"
import { RatingValue, STAR_ON } from "@/components/travel/stars"
import { AddToTrip } from "@/components/travel/add-to-trip"
import { mapsLink } from "@/components/travel/activity-place-fields"
import { GoogleMap, type MapPin } from "@/components/travel/google-map"
import { BlendedBanner } from "@/components/travel/panel-bits"
import { adderOf } from "@/components/travel/place-actions"
import { SavedPlaceEditor } from "@/components/travel/saved-place-editor"
import { ActivityTypeIcon } from "@/components/travel/type-icon"
import { useShownValue } from "@/components/travel/use-shown-value"
import { useTravelOffline } from "@/components/travel/use-travel-offline"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import type { SavedPlace } from "@/lib/api/travel/saved-places"
import { BEFORE_TRAVEL, placeFacts, visitCount, visitLine, type PlaceRow } from "@/lib/travel/trips-lists"
import { sectionSearch } from "@/lib/travel/trips-search"
import type { TripPlace } from "@/lib/api/travel/trips-dashboard"
import { saveActivity, type TripListRow } from "@/lib/api/travel/trips"
import type { ActivityType } from "@/lib/api/travel/types"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { googleRatingLine } from "@/lib/travel/google-rating"
import { cn } from "@/lib/utils"

/**
 * The place picked in the Places section, in the right panel (Tyler,
 * 12 Nov 2026).
 *
 * - **Body:** a small map of it, its address, Google's stars and price, its
 *   website, menu and phone. On a saved place these are fields, with its
 *   type, picture and notes, each saving itself (Travel features 7, part 3),
 *   and a click on its name in the header renames it (Travel polish 7, part
 *   22); in the Bin or with no signal they only read. A place from a trip
 *   has its stars and Would go again here, saved on the trip's card, and a
 *   link to the trip. One visited more than once lists every visit, each
 *   opening its card (Travel features 6, part 15), with Before Travel last
 *   when it is also ticked Been here (Travel features 7, part 4).
 * - **Foot:** Open in Google Maps and Add to a trip, then the bin; in the Bin,
 *   Put back and Delete for good. Only a place ticked Would go again can be
 *   added to a trip from Been, as on the trip page.
 *
 * The panel is kept from one place to the next, so its small map is made once
 * and only its pin moves (Travel polish 6, part 30). Everything a person can
 * change starts fresh for each place, by its key.
 */
export function PlaceRecord({
  row,
  types,
  trips,
  actions,
  busy,
  onSavedChange,
  onRename,
  onCardChange,
}: {
  row: PlaceRow
  types: readonly ActivityType[]
  trips: readonly TripListRow[]
  /** The bin, or Put back and Delete for good: the list's own. */
  actions: RowMenuItem[]
  busy: boolean
  onSavedChange: (placeId: string, change: Partial<SavedPlace>) => void
  /** A saved place's name, written in the header. Throws once the error is said, which keeps the box open. */
  onRename: (place: SavedPlace, title: string) => Promise<void>
  /** A trip card's stars or Would go again, as saved. */
  onCardChange: (card: TripPlace) => void
}) {
  const readOnly = useTravelOffline()
  const facts = placeFacts(row)
  const type = facts.typeId ? (types.find((each) => each.id === facts.typeId) ?? null) : null
  const binned = row.kind === "saved" && row.saved.deletedAt !== null
  const [broken, setBroken] = React.useState<string | null>(null)
  const banner = facts.photoUrl && facts.photoUrl !== broken ? facts.photoUrl : null
  const editable = row.kind === "saved" && !binned && !readOnly
  const add = readOnly ? null : adderOf(row)
  // The panel is one for every place, so each place starts at its top.
  const bodyRef = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => {
    bodyRef.current?.closest('[data-slot="scroll-area-viewport"]')?.scrollTo({ top: 0 })
  }, [row.id])

  return (
    <RecordFrame
      avatar={<ActivityTypeIcon type={type} />}
      title={facts.title}
      line={row.kind === "trip" ? visitLine(row.card, visitCount(row)) : facts.place?.address}
      hideLabel="Hide the place"
      onRename={editable ? (title) => onRename(row.saved, title) : undefined}
      body={
        <div ref={bodyRef} className="grid grid-cols-[minmax(0,1fr)] gap-4">
          {banner ? <BlendedBanner url={banner} onBroken={() => setBroken(banner)} /> : null}
          <PlaceDetails facts={facts} mapOnly={editable} />
          {row.kind === "trip" ? (
            <>
              <TripCardFields key={row.card.id} card={row.card} readOnly={readOnly} addHint={!add && !readOnly} onChange={onCardChange} />
              {visitCount(row) > 1 ? <Visits row={row} /> : null}
            </>
          ) : editable ? (
            <section className="relative grid gap-1.5" aria-label="About the place">
              <PanelHeading>About the place</PanelHeading>
              <SavedPlaceEditor key={row.id} place={row.saved} types={types} nameInHeader onChange={onSavedChange} />
            </section>
          ) : null}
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
            {add ? <AddToTrip key={row.id} trips={trips} add={add} /> : null}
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

/** The small map, then the address, Google's stars and price, and the links, less those with `mapOnly`: the editor has them. */
function PlaceDetails({ facts, mapOnly }: { facts: ReturnType<typeof placeFacts>; mapOnly: boolean }) {
  const { place } = facts
  const lat = place?.lat ?? null
  const lng = place?.lng ?? null
  const pin = React.useMemo<MapPin | null>(
    () => (lat === null || lng === null ? null : { id: `${lat},${lng}`, lat, lng, title: facts.title }),
    [facts.title, lat, lng]
  )
  // A place with no map position hides the map rather than taking it away. It keeps its size, which Google needs to
  // move it to the next pin.
  const mapPin = useLastValue(pin)
  const google = mapOnly ? null : googleRatingLine(place)
  const links = mapOnly ? [] : [
    facts.website ? { label: "Website", href: facts.website } : null,
    facts.menuUrl ? { label: "Menu", href: facts.menuUrl } : null,
    facts.phone ? { label: facts.phone, href: `tel:${facts.phone.replace(/[^\d+]/g, "")}` } : null,
  ].filter((link): link is { label: string; href: string } => link !== null)
  return (
    // With only a map to show and no pin for it, it takes no room.
    <div className={cn("grid gap-2", mapOnly && !pin ? "absolute inset-x-0 top-0" : "relative")}>
      {mapPin ? (
        <GoogleMap
          className={cn("h-36 overflow-hidden rounded-lg", !pin && "invisible absolute inset-x-0 top-0")}
          pins={[mapPin]}
          emptyText="The map shows once Google Maps is set up."
          onPick={() => undefined}
        />
      ) : null}
      {mapOnly ? null : place?.address ? (
        <p className="flex items-start gap-2 px-1 text-sm">
          <MapPinIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span className="min-w-0">{place.address}</span>
        </p>
      ) : (
        <p className="px-1 text-sm text-muted-foreground">No address saved for this place.</p>
      )}
      {google ? <p className="px-1 text-xs text-muted-foreground">{google}</p> : null}
      {links.length ? (
        <p className="flex flex-wrap gap-x-3 gap-y-1 px-1 text-sm">
          {links.map((link) => (
            <a
              key={link.href}
              href={link.href}
              target={link.href.startsWith("tel:") ? undefined : "_blank"}
              rel="noreferrer"
              className="underline underline-offset-2 hover:text-foreground"
            >
              {link.label}
            </a>
          ))}
        </p>
      ) : null}
    </div>
  )
}

/**
 * A place from a trip: its stars and Would go again, saved on the trip's
 * card the moment they change, and the trip it was on.
 */
function TripCardFields({
  card,
  readOnly,
  addHint,
  onChange,
}: {
  card: TripPlace
  readOnly: boolean
  /** Add to a trip is missing until the place is ticked Would go again, so a line says so (Travel polish 4, part 8). */
  addHint: boolean
  onChange: (card: TripPlace) => void
}) {
  const [run] = useAsyncAction(getTravelErrorMessage)
  // The card as last saved, so stars and Would go again changed together both stay.
  const latest = React.useRef(card)
  React.useEffect(() => {
    latest.current = card
  }, [card])
  const save = (patch: { rating?: number | null; goAgain?: boolean }) =>
    run(async () => {
      await saveActivity({ activityId: card.id, ...patch })
      latest.current = { ...latest.current, ...patch }
      onChange(latest.current)
    })
  // Both change on the click (Travel polish 5, part 24).
  const rating = useShownValue(card.rating, (next) => save({ rating: next }))
  const goAgain = useShownValue(card.goAgain, (next) => save({ goAgain: next }))
  return (
    <section className="relative grid gap-3" aria-label="How it was">
      <PanelHeading>How it was</PanelHeading>
      <div className="flex items-center gap-0.5 px-1" role="group" aria-label="Your stars">
        {[1, 2, 3, 4, 5].map((stars) => (
          <Button
            key={stars}
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={readOnly}
            aria-label={`${stars} of 5`}
            aria-pressed={rating.value === stars}
            // Pressing the stars given again takes them away.
            onClick={() => rating.set(rating.value === stars ? null : stars)}
          >
            <StarIcon
              className={cn("size-4", rating.value !== null && stars <= rating.value ? STAR_ON : "text-muted-foreground")}
            />
          </Button>
        ))}
      </div>
      <div className="flex items-center gap-2 px-1">
        <Checkbox
          id={`go-again-${card.id}`}
          checked={goAgain.value}
          disabled={readOnly}
          onCheckedChange={(checked) => goAgain.set(checked === true)}
        />
        <Label htmlFor={`go-again-${card.id}`}>Would go again</Label>
      </div>
      {addHint ? <p className="px-1 text-xs text-muted-foreground">Tick this to add the place to a trip.</p> : null}
      <Link
        to="/trips/$tripId"
        params={{ tripId: card.tripId }}
        search={{ open: card.id }}
        className="flex items-center gap-1.5 px-1 text-sm underline underline-offset-2 hover:text-foreground"
      >
        <ArrowUpRightIcon className="size-4" aria-hidden />
        Open it in {card.tripName}
      </Link>
    </section>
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
