import * as React from "react"
import { Link } from "@tanstack/react-router"
import {
  BookOpenIcon,
  Building2Icon,
  GlobeIcon,
  ImageIcon,
  LinkIcon,
  MapPinCheckIcon,
  MapPinIcon,
  NotebookPenIcon,
  PhoneIcon,
  PlaneTakeoffIcon,
  StarIcon,
  ThumbsUpIcon,
} from "lucide-react"

import { PanelCard } from "@/components/shared/panel-card"
import { PropertyFact, PropertyLong, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { CityField, LinkField, MapsLinkField, PhoneField } from "@/components/travel/place-link-fields"
import { PlacePhoto } from "@/components/travel/place-photo"
import { PlaceSearchField } from "@/components/travel/place-search-field"
import { BoxLine, generalTab, TickLine, TypeLine, useContactTab, VALUE_LINK } from "@/components/travel/record-lines"
import { SavingDocument } from "@/components/travel/saving-document"
import { StarPicker } from "@/components/travel/star-picker"
import { useSavedPlaceSaving } from "@/components/travel/use-saved-place-saving"
import { useShownValue } from "@/components/travel/use-shown-value"
import { Label } from "@/components/ui/label"
import { saveRepeat } from "@/lib/api/travel/repeats"
import type { SavedPlace } from "@/lib/api/travel/saved-places"
import { saveActivity } from "@/lib/api/travel/trips"
import type { TripPlace } from "@/lib/api/travel/trips-dashboard"
import type { ActivityType } from "@/lib/api/travel/types"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { isEatery } from "@/lib/travel/activity-types"
import { cityOf } from "@/lib/travel/city"
import { googleRatingLine } from "@/lib/travel/google-rating"
import { phoneLink } from "@/lib/travel/phone-link"
import type { TripCopies } from "@/lib/travel/place-copies"
import { placeFacts, type PlaceRow } from "@/lib/travel/trips-lists"

/** A web address as a line shows it: without https://, www. or a last slash. */
export const shortAddress = (url: string) => url.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "")

/**
 * A saved place, whole: its Details, with Contact as a tab of it, then its
 * notes (Travel trips 4, part 5). One line for each detail, as an open activity has
 * (Travel features 11, part 1): an icon and the name in grey, then the value,
 * or a grey "None". Type drops the types, Been here is a tick, and the others
 * open a small box. Each saves itself (`use-saved-place-saving.ts`). Menu
 * shows on a restaurant or a cafe, and on any place that already has one.
 */
export function SavedPlaceDetails({
  place,
  types,
  onChange,
  onAsk,
  writing = false,
}: {
  place: SavedPlace
  types: readonly ActivityType[]
  onChange: (placeId: string, change: Partial<SavedPlace>) => void
  onAsk?: (placeId: string, found: TripCopies | null) => void
  /** Add tips is at work on its notes. */
  writing?: boolean
}) {
  const { save, been, fill, pickPlace, placeRound } = useSavedPlaceSaving(place, onChange, onAsk)
  const idBase = `saved-${place.id}`
  const type = types.find((each) => each.id === place.typeId) ?? null
  const words = place.place?.name || place.title
  const city = cityOf(place)
  const contact = useContactTab([
    <BoxLine key="address" icon={<MapPinIcon />} label="Address" field="place" empty={!place.place} value={place.place?.address || place.place?.name || "None"}>
      <div className="grid gap-2">
        <Label htmlFor={`${idBase}-place`} className="sr-only">
          Address
        </Label>
        <PlaceSearchField
          key={placeRound}
          id={`${idBase}-place`}
          defaultValue={place.place?.name || place.place?.address || ""}
          onPick={(details) => void pickPlace(details)}
        />
        {place.place?.address && place.place.address !== place.place.name ? (
          <p className="text-xs break-words text-muted-foreground">{place.place.address}</p>
        ) : null}
      </div>
    </BoxLine>,
    <BoxLine key="city" icon={<Building2Icon />} label="City" empty={!city} value={city?.name ?? "None"}>
      <CityField id={`${idBase}-city`} value={city?.name ?? ""} onSave={(typed) => save({ city: typed })} />
    </BoxLine>,
    <BoxLine key="website" icon={<GlobeIcon />} label="Website" field="website" empty={!place.website} value={place.website ? shortAddress(place.website) : "None"}>
      <LinkField id={`${idBase}-website`} label="Website" labelHidden value={place.website} onSave={(website) => save({ website })} />
    </BoxLine>,
    isEatery(type?.builtin) || place.menuUrl ? (
      <BoxLine key="menu" icon={<BookOpenIcon />} label="Menu" field="menuUrl" empty={!place.menuUrl} value={place.menuUrl ? shortAddress(place.menuUrl) : "None"}>
        <LinkField id={`${idBase}-menu`} label="Menu" labelHidden value={place.menuUrl} onSave={(menuUrl) => save({ menuUrl })} />
      </BoxLine>
    ) : null,
    <BoxLine key="phone" icon={<PhoneIcon />} label="Phone" field="phone" empty={!place.phone} value={place.phone ?? "None"}>
      <PhoneField id={`${idBase}-phone`} labelHidden value={place.phone} onSave={(phone) => save({ phone })} />
    </BoxLine>,
    <BoxLine key="link" icon={<LinkIcon />} label="Google Maps link" empty value="Paste to fill in">
      {(close) => (
        <MapsLinkField
          id={`${idBase}-maps-link`}
          labelHidden
          fill={async (link) => {
            const { missing } = await fill(link)
            // What it filled is on the lines behind the box.
            close()
            return missing
          }}
        />
      )}
    </BoxLine>,
  ])
  return (
    <>
      <RecordDetails
        storageId="travel-place-details"
        tabs={[
          generalTab(
        <PropertyRows>
          <TypeLine type={type} types={types} onPick={(typeId) => void save({ typeId })} />
          <TickLine id={`${idBase}-been`} icon={<MapPinCheckIcon />} label="Been here" checked={been.value} onChange={been.set} />
          <GoogleRatingLine place={place.place} />
          {contact.inGeneral}
          <PropertyLong icon={<ImageIcon />} label="Photo" stacked>
            <PlacePhoto
              url={place.photoUrl}
              credit={place.photoCredit}
              type={type}
              searchWords={words}
              onChange={(photo) => void save({ photoUrl: photo?.url ?? null, photoCredit: photo?.credit ?? null })}
            />
          </PropertyLong>
        </PropertyRows>
          ),
          contact.tab,
        ]}
      />
      <RecordNotes writing={writing}>
        <SavingDocument
          name={place.id}
          className="[&_.page-rte_.tiptap]:!pt-0"
          value={place.notes}
          cards={false}
          photoWords={words}
          placeholder="Write something about this place"
          onSave={(notes) => save({ notes })}
        />
      </RecordNotes>
    </>
  )
}

/** What is written about a record, its last card (Tyler, 1 Jan 2027: "put this into a block called "Quick notes""). Add tips is in the footer. */
export function RecordNotes({
  writing = false,
  children,
}: {
  /** Add tips is at work, which opens a folded card so the tips are seen. */
  writing?: boolean
  children: React.ReactNode
}) {
  return (
    <PanelCard icon={<NotebookPenIcon />} storageId="travel-quick-notes" title="Quick notes" openWhen={writing}>
      {children}
    </PanelCard>
  )
}

/** What people on Google gave it. "Rating" alone is his own (Travel trips 4, part 17). */
function GoogleRatingLine({ place }: { place: SavedPlace["place"] }) {
  const rating = googleRatingLine(place)
  return rating ? <PropertyFact icon={<StarIcon />} label="Google rating" value={<span className="truncate tabular-nums">{rating}</span>} /> : null
}

/**
 * The same lines only to read: a place from a trip, one in the Bin, or any
 * with no signal. A line with nothing saved is left out, and the website, menu
 * and phone are links. A place from a trip has its rating and Would go again,
 * which save on the trip's card, and the trip it was on.
 */
export function PlaceReadDetails({
  row,
  type,
  readOnly,
  addHint,
  visits,
  onCardChange,
}: {
  row: PlaceRow
  type: ActivityType | null
  readOnly: boolean
  addHint: boolean
  /** Every visit to a place he has been to more than once, as the last tab, with how many after its name. */
  visits?: { count: number; lines: React.ReactNode }
  onCardChange: (card: TripPlace) => void
}) {
  const facts = placeFacts(row)
  const { place, website, menuUrl, phone } = facts
  const address = place?.address || place?.name
  const city = cityOf(facts)
  const link = (href: string, words: string) => (
    <a href={href} target={href.startsWith("tel:") ? undefined : "_blank"} rel="noreferrer" className={VALUE_LINK}>
      {words}
    </a>
  )
  const contact = useContactTab([
    address ? <PropertyFact key="address" icon={<MapPinIcon />} label="Address" value={address} /> : null,
    city ? <PropertyFact key="city" icon={<Building2Icon />} label="City" value={city.name} /> : null,
    website ? <PropertyFact key="website" icon={<GlobeIcon />} label="Website" value={link(website, shortAddress(website))} /> : null,
    menuUrl ? <PropertyFact key="menu" icon={<BookOpenIcon />} label="Menu" value={link(menuUrl, shortAddress(menuUrl))} /> : null,
    phone ? <PropertyFact key="phone" icon={<PhoneIcon />} label="Phone" value={link(phoneLink(phone), phone)} /> : null,
  ])
  return (
    <RecordDetails
      storageId="travel-place-details"
      tabs={[
        generalTab(
        <PropertyRows>
          <TypeLine type={type} types={[]} readOnly onPick={() => undefined} />
          {row.kind === "saved" ? (
            <TickLine
              id={`saved-${row.id}-been`}
              icon={<MapPinCheckIcon />}
              label="Been here"
              checked={row.saved.been}
              readOnly
              onChange={() => undefined}
            />
          ) : (
            <TripCardLines key={row.card.id} card={row.card} readOnly={readOnly} addHint={addHint} onChange={onCardChange} />
          )}
          <GoogleRatingLine place={place} />
          {contact.inGeneral}
          {facts.photoUrl ? (
            <PropertyLong icon={<ImageIcon />} label="Photo" stacked>
              <PlacePhoto url={facts.photoUrl} credit={facts.photoCredit} type={type} searchWords={facts.title} />
            </PropertyLong>
          ) : null}
        </PropertyRows>
        ),
        contact.tab,
        visits ? { key: "visits", name: "Visits", ...visits } : null,
      ]}
    />
  )
}

/** Saves a trip card's rating and Would go again from Places, its panel and its table alike. */
function useTripCardSaving(card: TripPlace, onChange: (card: TripPlace) => void) {
  const [run] = useAsyncAction(getTravelErrorMessage)
  // The card as last saved, so a rating and Would go again changed together both stay.
  const latest = React.useRef(card)
  React.useEffect(() => {
    latest.current = card
  }, [card])
  return (patch: { rating?: number | null; goAgain?: boolean }) =>
    run(async () => {
      if (card.repeat) await saveRepeat({ repeatId: card.id, fromDay: null, patch })
      else await saveActivity({ activityId: card.id, ...patch })
      latest.current = { ...latest.current, ...patch }
      onChange(latest.current)
    })
}

function TripCardLines({
  card,
  readOnly,
  addHint,
  onChange,
}: {
  card: TripPlace
  readOnly: boolean
  /** Add to a trip is missing until the place is ticked Would go again, so the line says so (Travel polish 4, part 8). */
  addHint: boolean
  onChange: (card: TripPlace) => void
}) {
  const save = useTripCardSaving(card, onChange)
  // Both change on the click (Travel polish 5, part 24).
  const rating = useShownValue(card.rating, (next) => save({ rating: next }))
  const goAgain = useShownValue(card.goAgain, (next) => save({ goAgain: next }))
  return (
    <>
      <PropertyFact
        icon={<StarIcon />}
        label="Rating"
        // Pulled out by the space inside the first button, so its star starts where the other lines' words do.
        value={<StarPicker label="Rating" value={rating.value} disabled={readOnly} className="-ml-1.5" onPick={rating.set} />}
      />
      <TickLine
        id={`go-again-${card.id}`}
        icon={<ThumbsUpIcon />}
        label="Would go again"
        tip={addHint ? "Tick this to add the place to a trip." : undefined}
        checked={goAgain.value}
        readOnly={readOnly}
        onChange={goAgain.set}
      />
      <PropertyFact
        icon={<PlaneTakeoffIcon />}
        label="Trip"
        value={
          <Link to="/trips/$tripId" params={{ tripId: card.tripId }} search={{ open: card.id }} className={VALUE_LINK}>
            {card.tripName}
          </Link>
        }
      />
    </>
  )
}
