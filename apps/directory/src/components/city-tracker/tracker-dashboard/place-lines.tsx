import * as React from "react"

import { FindRecord } from "@/components/directory/find-record"
import { ListingPicker } from "@/components/directory/listing-picker"
import { Button } from "@/components/ui/button"
import { DatePicker } from "@/components/ui/date-picker"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import {
  getTrackerErrorMessage,
  loadBeforeSuggestions,
  loadTrackerPlacesPage,
  type TrackerListRow,
  type TrackerPatch,
  type TrackerPlace,
} from "@/lib/api/city-tracker/places"
import { standingLabel, TRACKER_LINK_MAX, TRACKER_NAME_MAX, type TrackerPhoto } from "@/lib/city-tracker/tracker-fields"
import { dayForPicker, dayFromPicker } from "@/lib/events/picker-day"
import { useLoad } from "@/lib/hooks/use-load"
import { POST_CREDIT_MAX } from "@/lib/posts/post-blocks"

type Before = NonNullable<TrackerPatch["before"]>

/** What was here before (task city-tracker/01, Part 22): another place, a listing, or a typed name. */
export function BeforeBox({ place, busy, onPick }: { place: TrackerPlace; busy: boolean; onPick: (before: Before | null) => void }) {
  const [finding, setFinding] = React.useState(false)
  const [name, setName] = React.useState("")
  const suggested = useLoad(() => loadBeforeSuggestions(place.id), getTrackerErrorMessage, { keys: [place.id] })
  if (place.before) {
    return (
      <div className="grid gap-3">
        <p className="text-sm wrap-anywhere">{place.before.name}</p>
        <Button type="button" variant="outline" size="sm" className="w-fit" disabled={busy} onClick={() => onPick(null)}>
          Take off
        </Button>
      </div>
    )
  }
  return (
    <div className="grid gap-4">
      {suggested.data?.length ? (
        <div className="grid gap-2">
          <span className="text-sm font-medium">At the same address</span>
          {suggested.data.map((each) => (
            <Button
              key={each.placeId ?? each.listingId}
              type="button"
              variant="outline"
              size="sm"
              className="h-auto min-h-8 justify-start py-1 text-left whitespace-normal"
              disabled={busy}
              onClick={() => onPick(each.placeId ? { placeId: each.placeId } : { listingId: each.listingId! })}
            >
              {each.name}
            </Button>
          ))}
        </div>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <FindRecord<TrackerListRow>
          id="before-place"
          open={finding}
          onOpenChange={setFinding}
          busy={busy}
          picked={[place.id]}
          find={findPlaces}
          onPick={(found) => {
            setFinding(false)
            onPick({ placeId: found.id })
          }}
          nameOf={(found) => found.name}
          note={(found, here) => (here ? "This place" : standingLabel(found))}
          nothing="There are no other places yet."
          noMatch="No place has that name."
          words={{ add: "A place", label: "Find a place", placeholder: "Bar Nori" }}
          message={getTrackerErrorMessage}
        />
        <ListingPicker label="A listing" inputId="before-listing" size="sm" disabled={busy} onPick={(listing) => onPick({ listingId: listing.id })} />
      </div>
      <form
        className="grid gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          if (name.trim()) onPick({ name: name.trim() })
        }}
      >
        <FieldLabel htmlFor="before-name">Or type a name</FieldLabel>
        <div className="flex gap-2">
          <Input id="before-name" maxLength={TRACKER_NAME_MAX} value={name} disabled={busy} onChange={(event) => setName(event.target.value)} />
          <Button type="submit" variant="outline" disabled={busy}>
            Use it
          </Button>
        </div>
      </form>
    </div>
  )
}

/** Published places first, then drafts: either can be what stood here before. */
async function findPlaces(q: string): Promise<TrackerListRow[]> {
  const pages = await Promise.all(
    (["published", "draft"] as const).map((tab) => loadTrackerPlacesPage({ tab, q: q.trim() || undefined, sort: "name", limit: 20 }))
  )
  return pages.flatMap((page) => page.places)
}

/** The listing this place is, once it is in the Directory (Part 7). */
export function ListingBox({
  place,
  busy,
  onPick,
  onOpen,
}: {
  place: TrackerPlace
  busy: boolean
  onPick: (listingId: string | null) => void
  onOpen: (listingId: string) => void
}) {
  const { listing } = place
  if (!listing) {
    return (
      <div className="grid gap-3">
        <p className="text-sm text-muted-foreground">An empty address, photo, neighbourhood or category is filled from the listing.</p>
        <div>
          <ListingPicker label="Pick a listing" inputId="place-listing" size="sm" disabled={busy} onPick={(picked) => onPick(picked.id)} />
        </div>
      </div>
    )
  }
  return (
    <div className="grid gap-3">
      <p className="text-sm wrap-anywhere">{listing.title}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => onOpen(listing.id)}>
          Open the listing
        </Button>
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => onPick(null)}>
          Take off
        </Button>
      </div>
    </div>
  )
}

/** An open place's announced last day (Part 20). */
export function LastDayBox({ lastDay, busy, onPick }: { lastDay: string | null; busy: boolean; onPick: (day: string | null) => void }) {
  return (
    <div className="grid gap-3">
      <div className="grid gap-2">
        <FieldLabel htmlFor="place-last-day" hint="The page says it at once. The day after, the place is Closed by itself.">
          Last day
        </FieldLabel>
        <DatePicker
          id="place-last-day"
          short
          value={dayForPicker(lastDay)}
          disabled={busy}
          onChange={(date) => {
            const day = dayFromPicker(date)
            if (day && day !== lastDay) onPick(day)
          }}
        />
      </div>
      {lastDay ? (
        <Button type="button" variant="outline" size="sm" className="w-fit" disabled={busy} onClick={() => onPick(null)}>
          It isn't closing
        </Button>
      ) : null}
    </div>
  )
}

type Credits = { photo: string; photoCredit: string; photoCreditUrl: string; gallery: TrackerPhoto[] }

/** Who took each photo (Part 31). */
export function CreditsBox({ value, onChange }: { value: Credits; onChange: (patch: Partial<Credits>) => void }) {
  return (
    <div className="grid gap-4">
      {value.photo ? (
        <CreditFields
          id="credit-main"
          url={value.photo}
          name="Main photo"
          credit={value.photoCredit}
          link={value.photoCreditUrl}
          onChange={(photoCredit, photoCreditUrl) => onChange({ photoCredit, photoCreditUrl })}
        />
      ) : null}
      {value.gallery.map((photo, index) => (
        <CreditFields
          key={photo.url}
          id={`credit-${index}`}
          url={photo.url}
          name={`Photo ${index + 1}`}
          credit={photo.credit}
          link={photo.creditUrl}
          onChange={(credit, creditUrl) =>
            onChange({ gallery: value.gallery.map((each, at) => (at === index ? { ...each, credit, creditUrl } : each)) })
          }
        />
      ))}
    </div>
  )
}

function CreditFields({
  id,
  url,
  name,
  credit,
  link,
  onChange,
}: {
  id: string
  url: string
  name: string
  credit: string
  link: string
  onChange: (credit: string, link: string) => void
}) {
  return (
    <div role="group" aria-label={name} className="flex items-start gap-3">
      <img src={url} alt="" className="size-10 shrink-0 rounded-md object-cover" />
      <div className="grid min-w-0 flex-1 gap-2">
        <FieldLabel htmlFor={id}>{name}, credit</FieldLabel>
        <Input id={id} maxLength={POST_CREDIT_MAX} placeholder="Jo Park" value={credit} onChange={(event) => onChange(event.target.value, link)} />
        <Input
          aria-label={`${name}, a link for the credit`}
          inputMode="url"
          maxLength={TRACKER_LINK_MAX}
          placeholder="A link, if they have one"
          value={link}
          onChange={(event) => onChange(credit, event.target.value)}
        />
      </div>
    </div>
  )
}
