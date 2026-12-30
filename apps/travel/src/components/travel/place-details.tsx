import * as React from "react"
import { Link } from "@tanstack/react-router"
import {
  ArrowUpRightIcon,
  BookOpenIcon,
  Building2Icon,
  GlobeIcon,
  LinkIcon,
  Loader2Icon,
  MapPinCheckIcon,
  MapPinIcon,
  PhoneIcon,
  ShapesIcon,
  SparklesIcon,
  StarIcon,
  ThumbsUpIcon,
} from "lucide-react"

import { PickMenuRow, PickRow, PropertyName, ReadRow, TickRow } from "@/components/travel/pick-rows"
import { CityField, LinkField, MapsLinkField, PhoneField } from "@/components/travel/place-link-fields"
import { PlacePhoto } from "@/components/travel/place-photo"
import { PlaceSearchField } from "@/components/travel/place-search-field"
import { SavingDocument } from "@/components/travel/saving-document"
import { STAR_ON } from "@/components/travel/stars"
import { ActivityTypeIcon, TypeChip } from "@/components/travel/type-icon"
import { useSavedPlaceSaving } from "@/components/travel/use-saved-place-saving"
import { useShownValue } from "@/components/travel/use-shown-value"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { saveRepeat } from "@/lib/api/travel/repeats"
import type { SavedPlace } from "@/lib/api/travel/saved-places"
import { saveActivity } from "@/lib/api/travel/trips"
import type { TripPlace } from "@/lib/api/travel/trips-dashboard"
import type { ActivityType } from "@/lib/api/travel/types"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { isEatery } from "@/lib/travel/activity-types"
import { cityOf } from "@/lib/travel/city"
import { googleRatingLine } from "@/lib/travel/google-rating"
import { phoneLink } from "@/lib/travel/phone-link"
import type { TripCopies } from "@/lib/travel/place-copies"
import { PROPERTY_ROW } from "@/lib/travel/property-row"
import type { placeFacts } from "@/lib/travel/trips-lists"
import { cn } from "@/lib/utils"

const NO_TYPE = "none"
const LOOK = "property" as const

/** A web address as a line shows it: without https://, www. or a last slash. */
const shortAddress = (url: string) => url.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "")

/** The box the lines sit in: its width decides whether a name is beside its value or over it. "Would go again" fits beside. */
export function PlaceLinesBox({ children }: { children: React.ReactNode }) {
  return <div className="@container/details -mx-2 grid [--property-name:8.25rem]">{children}</div>
}

/**
 * A saved place in the Places panel, one line for each detail, as an open
 * activity has (Travel features 11, part 1): an icon and the name in grey,
 * then the value, or "Add" when there is none. Type drops the types, Been here
 * is a tick, and the others open a small box. Each saves itself
 * (`use-saved-place-saving.ts`). Menu shows on a restaurant or a cafe, and on any place
 * that already has one. The photo and the notes are under the lines, then Add
 * tips (part 39).
 */
export function SavedPlaceDetails({
  place,
  types,
  onChange,
  onAsk,
}: {
  place: SavedPlace
  types: readonly ActivityType[]
  onChange: (placeId: string, change: Partial<SavedPlace>) => void
  onAsk?: (placeId: string, found: TripCopies | null) => void
}) {
  const { save, been, fill, pickPlace, placeRound, addTips } = useSavedPlaceSaving(place, onChange, onAsk)
  const [writingTips, setWritingTips] = React.useState(false)
  const idBase = `saved-${place.id}`
  const type = types.find((each) => each.id === place.typeId) ?? null
  const rating = googleRatingLine(place.place)
  const words = place.place?.name || place.title
  const city = cityOf(place)
  return (
    <>
      <PlaceLinesBox>
        <PickMenuRow
          look={LOOK}
          icon={<ShapesIcon />}
          label="Type"
          empty={!type}
          value={type ? <TypeChip type={type} className="max-w-full py-0 align-top" /> : "Add"}
          selected={place.typeId ?? NO_TYPE}
          options={[
            { value: NO_TYPE, label: <span className="text-muted-foreground">No type</span> },
            ...types.map((item) => ({
              value: item.id,
              label: (
                <>
                  <ActivityTypeIcon type={item} />
                  {item.name}
                </>
              ),
            })),
          ]}
          onPick={(typeId) => void save({ typeId: typeId === NO_TYPE ? null : typeId })}
        />
        <TickRow
          id={`${idBase}-been`}
          icon={<MapPinCheckIcon />}
          label="Been here"
          checked={been.value}
          disabled={false}
          onChange={been.set}
        />
        <PickRow
          look={LOOK}
          icon={<MapPinIcon />}
          label="Address"
          empty={!place.place}
          value={place.place?.address || place.place?.name || "Add"}
        >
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
        </PickRow>
        <PickRow look={LOOK} icon={<Building2Icon />} label="City" empty={!city} value={city?.name ?? "Add"}>
          <CityField id={`${idBase}-city`} value={city?.name ?? ""} onSave={(typed) => save({ city: typed })} />
        </PickRow>
        {rating ? (
          <ReadRow icon={<StarIcon />} label="Rating">
            <span className="tabular-nums">{rating}</span>
          </ReadRow>
        ) : null}
        <PickRow
          look={LOOK}
          icon={<GlobeIcon />}
          label="Website"
          empty={!place.website}
          value={place.website ? shortAddress(place.website) : "Add"}
        >
          <LinkField
            id={`${idBase}-website`}
            label="Website"
            labelHidden
            value={place.website}
            onSave={(website) => save({ website })}
          />
        </PickRow>
        {isEatery(type?.builtin) || place.menuUrl ? (
          <PickRow
            look={LOOK}
            icon={<BookOpenIcon />}
            label="Menu"
            empty={!place.menuUrl}
            value={place.menuUrl ? shortAddress(place.menuUrl) : "Add"}
          >
            <LinkField
              id={`${idBase}-menu`}
              label="Menu"
              labelHidden
              value={place.menuUrl}
              onSave={(menuUrl) => save({ menuUrl })}
            />
          </PickRow>
        ) : null}
        <PickRow look={LOOK} icon={<PhoneIcon />} label="Phone" empty={!place.phone} value={place.phone ?? "Add"}>
          <PhoneField id={`${idBase}-phone`} labelHidden value={place.phone} onSave={(phone) => save({ phone })} />
        </PickRow>
        <PickRow look={LOOK} icon={<LinkIcon />} label="Maps link" empty value="Paste to fill in">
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
        </PickRow>
      </PlaceLinesBox>
      <PlacePhoto
        url={place.photoUrl}
        credit={place.photoCredit}
        type={type}
        searchWords={words}
        onChange={(photo) => void save({ photoUrl: photo?.url ?? null, photoCredit: photo?.credit ?? null })}
      />
      <SavingDocument
        name={place.id}
        // It sits under the photo here, not under the panel's header.
        className="[&_.page-rte_.tiptap]:!pt-0"
        value={place.notes}
        cards={false}
        photoWords={words}
        placeholder="Write something about this place"
        onSave={(notes) => save({ notes })}
      />
      <div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={writingTips}
          onClick={async () => {
            setWritingTips(true)
            await addTips()
            setWritingTips(false)
          }}
        >
          {writingTips ? <Loader2Icon className="size-4 animate-spin" /> : <SparklesIcon className="size-4" />}
          {writingTips ? "Writing tips…" : "Add tips"}
        </Button>
      </div>
    </>
  )
}

/**
 * The same lines only to read: a place from a trip, one in the Bin, or any
 * with no signal. A line with nothing saved is left out, and the website, menu
 * and phone are links.
 */
export function PlaceReadLines({
  facts,
  type,
  been,
}: {
  facts: ReturnType<typeof placeFacts>
  type: ActivityType | null
  /** Its Been here tick, on a saved place. */
  been?: { id: string; ticked: boolean }
}) {
  const { place, website, menuUrl, phone } = facts
  const address = place?.address || place?.name
  const rating = googleRatingLine(place)
  const city = cityOf(facts)
  const link = (href: string, words: string) => (
    <a
      href={href}
      target={href.startsWith("tel:") ? undefined : "_blank"}
      rel="noreferrer"
      className="underline decoration-muted-foreground/40 underline-offset-4 hover:decoration-foreground"
    >
      {words}
    </a>
  )
  return (
    <>
      <ReadRow icon={<ShapesIcon />} label="Type">
        {type ? (
          <TypeChip type={type} className="max-w-full py-0 align-top" />
        ) : (
          <span className="text-muted-foreground/70">None</span>
        )}
      </ReadRow>
      {been ? (
        <TickRow
          id={been.id}
          icon={<MapPinCheckIcon />}
          label="Been here"
          checked={been.ticked}
          disabled
          onChange={() => undefined}
        />
      ) : null}
      {address ? (
        <ReadRow icon={<MapPinIcon />} label="Address">
          {address}
        </ReadRow>
      ) : null}
      {city ? (
        <ReadRow icon={<Building2Icon />} label="City">
          {city.name}
        </ReadRow>
      ) : null}
      {rating ? (
        <ReadRow icon={<StarIcon />} label="Rating">
          <span className="tabular-nums">{rating}</span>
        </ReadRow>
      ) : null}
      {website ? (
        <ReadRow icon={<GlobeIcon />} label="Website">
          {link(website, shortAddress(website))}
        </ReadRow>
      ) : null}
      {menuUrl ? (
        <ReadRow icon={<BookOpenIcon />} label="Menu">
          {link(menuUrl, shortAddress(menuUrl))}
        </ReadRow>
      ) : null}
      {phone ? (
        <ReadRow icon={<PhoneIcon />} label="Phone">
          {link(phoneLink(phone), phone)}
        </ReadRow>
      ) : null}
    </>
  )
}

/**
 * A place from a trip: its stars and Would go again, saved on the trip's
 * card the moment they change, and the trip it was on.
 */
export function TripCardLines({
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
      if (card.repeat) await saveRepeat({ repeatId: card.id, fromDay: null, patch })
      else await saveActivity({ activityId: card.id, ...patch })
      latest.current = { ...latest.current, ...patch }
      onChange(latest.current)
    })
  // Both change on the click (Travel polish 5, part 24).
  const rating = useShownValue(card.rating, (next) => save({ rating: next }))
  const goAgain = useShownValue(card.goAgain, (next) => save({ goAgain: next }))
  return (
    <>
      <div className={PROPERTY_ROW}>
        <PropertyName icon={<StarIcon />} label="Your stars" />
        {/* Pulled out by the space inside the first button, so its star starts where the other lines' words do. */}
        <div className="-ml-1 flex items-center" role="group" aria-label="Your stars">
          {[1, 2, 3, 4, 5].map((stars) => (
            <Button
              key={stars}
              type="button"
              variant="ghost"
              size="icon-xs"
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
      </div>
      <TickRow
        id={`go-again-${card.id}`}
        icon={<ThumbsUpIcon />}
        label="Would go again"
        checked={goAgain.value}
        disabled={readOnly}
        onChange={goAgain.set}
      />
      {addHint ? <p className="px-2 pb-1 text-xs text-muted-foreground">Tick this to add the place to a trip.</p> : null}
      <Link
        to="/trips/$tripId"
        params={{ tripId: card.tripId }}
        search={{ open: card.id }}
        className={cn("flex h-8 min-w-0 items-center gap-2 rounded-md px-2 text-sm hover:bg-muted", focusRingInset)}
      >
        <ArrowUpRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <span className="truncate">Open it in {card.tripName}</span>
      </Link>
    </>
  )
}
