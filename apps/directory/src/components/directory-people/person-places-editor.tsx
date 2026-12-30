import * as React from "react"
import { MapPinIcon, StoreIcon } from "lucide-react"

import { ListingPicker } from "@/components/directory/listing-picker"
import { OrderedRows } from "@/components/directory/ordered-rows"
import { RowThumbnail } from "@/components/events/events-dashboard/row-thumbnail"
import { Button } from "@/components/ui/button"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import type { PersonPlace } from "@/lib/api/directory-people/people"
import {
  PERSON_PLACE_ADDRESS_MAX,
  PERSON_PLACE_NAME_MAX,
  PERSON_PLACES_MAX,
} from "@/lib/directory-people/person-fields"
import { showErrorToast } from "@/lib/toast/error-toast"

type TypedPlace = { name: string; address: string }

/** A place that isn't one of the site's listings: its name and address (task people/01, Part 5). */
export function TypedPlaceFields({
  idPrefix,
  value,
  disabled = false,
  onChange,
}: {
  idPrefix: string
  value: TypedPlace
  disabled?: boolean
  onChange: (value: TypedPlace) => void
}) {
  return (
    <div className="grid gap-3">
      <div className="grid gap-2">
        <FieldLabel htmlFor={`${idPrefix}-place-name`}>Place's name</FieldLabel>
        <Input
          id={`${idPrefix}-place-name`}
          autoFocus
          maxLength={PERSON_PLACE_NAME_MAX}
          placeholder="Harbour Dental"
          value={value.name}
          disabled={disabled}
          onChange={(event) => onChange({ ...value, name: event.target.value })}
        />
      </div>
      <div className="grid gap-2">
        <FieldLabel htmlFor={`${idPrefix}-place-address`} hint="Puts them on the map. Leave it empty if you don't know it.">
          Address
        </FieldLabel>
        <Input
          id={`${idPrefix}-place-address`}
          maxLength={PERSON_PLACE_ADDRESS_MAX}
          placeholder="100 King St W"
          value={value.address}
          disabled={disabled}
          onChange={(event) => onChange({ ...value, address: event.target.value })}
        />
      </div>
    </div>
  )
}

/** Why visitors don't see a place, or see it another way. */
function placeLine(place: PersonPlace): string | undefined {
  if (!place.listingId) return place.address || "Not listed on this site"
  if (place.listingStatus === "published") return place.address || undefined
  if (place.listingStatus === "closed") return "Closed for good. Visitors see it marked Permanently closed."
  return "Not published, so visitors don't see it"
}

/**
 * A person's places, dragged into order: listings on this site, and typed ones
 * for a place that isn't listed (task people/01, Part 5). An admin has it in
 * the person's panel, and somebody with a claimed page on My listings.
 */
export function PersonPlacesEditor({
  id,
  places,
  none,
  disabled = false,
  find,
  onChange,
  onOpenListing,
}: {
  /** Its own on the page, for its boxes. */
  id: string
  places: PersonPlace[]
  /** What an empty list says. */
  none: string
  disabled?: boolean
  /** Where "Add a place" looks, for somebody who isn't an admin. */
  find?: React.ComponentProps<typeof ListingPicker>["find"]
  onChange: (places: PersonPlace[]) => void
  onOpenListing?: (id: string) => void
}) {
  const [typed, setTyped] = React.useState<TypedPlace | null>(null)
  const full = places.length >= PERSON_PLACES_MAX
  const add = (place: PersonPlace) => {
    if (full) showErrorToast(`A person can have up to ${PERSON_PLACES_MAX} places. Take one off to add another.`)
    else onChange([...places, place])
  }
  const addTyped = () => {
    if (!typed?.name.trim()) {
      showErrorToast("Give the place a name.")
      return
    }
    const [name, address] = [typed.name.trim(), typed.address.trim()]
    if (places.some((place) => !place.listingId && place.name === name && place.address === address)) {
      showErrorToast(`${name} is in the list already.`)
      return
    }
    add({
      id: `new-${crypto.randomUUID()}`,
      listingId: null,
      listingSlug: null,
      listingStatus: null,
      image: "",
      name,
      address,
      latitude: null,
      longitude: null,
    })
    setTyped(null)
  }

  return (
    <div className="grid gap-3">
      {places.length ? (
        <OrderedRows
          id={`${id}-places`}
          rows={places.map((place) => ({
            id: place.id,
            name: place.name,
            line: placeLine(place),
            lead: <RowThumbnail url={place.image} icon={place.listingId ? StoreIcon : MapPinIcon} />,
          }))}
          numbered={false}
          onOrder={(ids) => onChange(ids.map((placeId) => places.find((place) => place.id === placeId)!))}
          onOpen={
            onOpenListing
              ? (placeId) => {
                  const place = places.find((each) => each.id === placeId)
                  if (place?.listingId) onOpenListing(place.listingId)
                }
              : undefined
          }
          onRemove={(placeId) => onChange(places.filter((place) => place.id !== placeId))}
          removeLabel={(row) => `Take ${row.name} off`}
        />
      ) : (
        <p className="text-sm text-muted-foreground">{none}</p>
      )}
      {typed ? (
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            addTyped()
          }}
        >
          <TypedPlaceFields idPrefix={id} value={typed} disabled={disabled} onChange={setTyped} />
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={disabled}>
              Add
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setTyped(null)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <ListingPicker
            label="Add a place"
            inputId={`${id}-add-place`}
            size="sm"
            disabled={disabled}
            find={find}
            onPick={(listing) => {
              if (places.some((place) => place.listingId === listing.id)) {
                showErrorToast(`${listing.title} is in the list already.`)
                return
              }
              add({
                id: `new-${listing.id}`,
                listingId: listing.id,
                listingSlug: null,
                listingStatus: listing.status,
                image: listing.featuredImage,
                name: listing.title,
                address: listing.address,
                latitude: null,
                longitude: null,
              })
            }}
          />
          <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={() => setTyped({ name: "", address: "" })}>
            It isn't listed
          </Button>
        </div>
      )}
    </div>
  )
}
