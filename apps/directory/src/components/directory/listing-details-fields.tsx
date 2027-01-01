import * as React from "react"
import { ExternalLinkIcon } from "lucide-react"

import { SettingLink } from "@/components/directory/setting-link"
import { Button } from "@/components/ui/button"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import {
  coordinatesFromGoogleMapsUrl,
  googleMapsLinkHelp,
  googleMapsPointUrl,
  requireListingCoordinates,
} from "@/lib/directory/listing-details"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * A listing's map pin, in the box its Map pin line opens. Pasting a link fills
 * the two numbers straight away: a button to use it was a step nobody saw.
 */
export function MapPinFields({
  latitude,
  longitude,
  fromAddress,
  disabled,
  onLatitudeChange,
  onLongitudeChange,
}: {
  latitude: string
  longitude: string
  /** The site has the key that looks addresses up. */
  fromAddress: boolean
  disabled: boolean
  onLatitudeChange: (latitude: string) => void
  onLongitudeChange: (longitude: string) => void
}) {
  const [mapsUrl, setMapsUrl] = React.useState("")
  // The text last read, so leaving the box again never undoes numbers typed by hand.
  const [read, setRead] = React.useState("")
  const [coordinatesTouched, setCoordinatesTouched] = React.useState(false)
  const point = readCoordinates(latitude, longitude)
  const invalid = point === undefined
  const linkFound = read ? coordinatesFromGoogleMapsUrl(read) : null
  const linkHelp = read && read === mapsUrl && !linkFound ? googleMapsLinkHelp(read) : null

  const readLink = (text: string) => {
    if (!text.trim() || text === read) return
    setRead(text)
    const found = coordinatesFromGoogleMapsUrl(text)
    if (!found) return
    onLatitudeChange(found.latitude.toFixed(6))
    onLongitudeChange(found.longitude.toFixed(6))
    setCoordinatesTouched(false)
  }

  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted-foreground">
        {fromAddress ? (
          "The pin fills in from the street address and puts the listing on the site's map. To place it yourself, paste a link from Google Maps."
        ) : (
          <>
            The pin puts the listing on the site&apos;s map. It fills in from the street address once this site has its{" "}
            <SettingLink on="listings" setting="town-search">
              key for search by town
            </SettingLink>
            . Until then, open the place in Google Maps and paste the link from the browser&apos;s address bar.
          </>
        )}
      </p>
      <div className="grid gap-2">
        <FieldLabel htmlFor="listing-google-maps-url">Google Maps link</FieldLabel>
        <Input
          id="listing-google-maps-url"
          value={mapsUrl}
          disabled={disabled}
          placeholder="https://www.google.com/maps/place/…"
          aria-invalid={Boolean(linkHelp)}
          aria-describedby={linkHelp ? "listing-google-maps-help" : undefined}
          onChange={(event) => setMapsUrl(event.target.value)}
          onPaste={(event) => {
            // A paste replaces what was there, and is read at once.
            event.preventDefault()
            const text = event.clipboardData.getData("text").trim()
            setMapsUrl(text)
            readLink(text)
          }}
          onBlur={() => readLink(mapsUrl)}
          onKeyDown={(event) => {
            if (event.key === "Enter") readLink(mapsUrl)
          }}
        />
        {linkHelp ? (
          <p id="listing-google-maps-help" role="alert" className="text-sm text-destructive">
            {linkHelp}
          </p>
        ) : null}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="grid gap-2">
          <FieldLabel htmlFor="listing-latitude">Latitude</FieldLabel>
          <Input
            id="listing-latitude"
            inputMode="decimal"
            value={latitude}
            disabled={disabled}
            aria-invalid={coordinatesTouched && invalid}
            onChange={(event) => onLatitudeChange(event.target.value)}
            onBlur={() =>
              checkCoordinates(latitude, longitude, setCoordinatesTouched)
            }
          />
        </div>
        <div className="grid gap-2">
          <FieldLabel htmlFor="listing-longitude">Longitude</FieldLabel>
          <Input
            id="listing-longitude"
            inputMode="decimal"
            value={longitude}
            disabled={disabled}
            aria-invalid={coordinatesTouched && invalid}
            onChange={(event) => onLongitudeChange(event.target.value)}
            onBlur={() =>
              checkCoordinates(latitude, longitude, setCoordinatesTouched)
            }
          />
        </div>
      </div>
      {latitude || longitude ? (
        <div className="flex flex-wrap items-center gap-2">
          {point ? (
            <Button asChild variant="outline">
              <a href={googleMapsPointUrl(point)} target="_blank" rel="noreferrer">
                <ExternalLinkIcon className="size-4" />
                Open in Google Maps
              </a>
            </Button>
          ) : null}
          <Button
            type="button"
            variant="outline"
            disabled={disabled}
            onClick={() => {
              onLatitudeChange("")
              onLongitudeChange("")
              setCoordinatesTouched(false)
            }}
          >
            Remove map pin
          </Button>
        </div>
      ) : null}
    </div>
  )
}

/** The point, null with no pin at all, or undefined for a pin that is not finished. */
function readCoordinates(latitude: string, longitude: string) {
  try {
    return requireListingCoordinates(latitude, longitude)
  } catch {
    return undefined
  }
}

function checkCoordinates(
  latitude: string,
  longitude: string,
  setTouched: (touched: boolean) => void
) {
  setTouched(true)
  if (readCoordinates(latitude, longitude) === undefined) {
    showErrorToast(
      "Add both coordinates using numbers from -90 to 90 and -180 to 180."
    )
  }
}
