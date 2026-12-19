import * as React from "react"
import { MapIcon } from "lucide-react"

import { useTravelServices } from "@/components/travel/use-travel-services"
import { ErrorRow } from "@/components/ui/error-row"

export type MapPin = {
  id: string
  lat: number
  lng: number
  /** Shown on the pin, such as "1". */
  label?: string
  /** Shown on hover. */
  title: string
  /** The pin's fill, a CSS colour. */
  color?: string
}

/** A line joining points in order, such as one day's stops (Travel features part 4). */
export type MapLine = {
  id: string
  /** The line's colour, a CSS colour. */
  color: string
  points: { lat: number; lng: number }[]
}

type GoogleMaps = {
  maps: {
    Map: new (element: HTMLElement, options: Record<string, unknown>) => {
      fitBounds: (bounds: unknown, padding?: number) => void
      setCenter: (point: { lat: number; lng: number }) => void
      setZoom: (zoom: number) => void
    }
    Marker: new (options: Record<string, unknown>) => {
      addListener: (event: string, handler: () => void) => void
      setMap: (map: unknown) => void
      setIcon: (icon: Record<string, unknown>) => void
      setZIndex: (zIndex: number | null) => void
    }
    Polyline: new (options: Record<string, unknown>) => { setMap: (map: unknown) => void }
    LatLngBounds: new () => { extend: (point: { lat: number; lng: number }) => void }
    SymbolPath: { CIRCLE: unknown }
  }
}

declare global {
  interface Window {
    google?: GoogleMaps
  }
}

let loading: Promise<GoogleMaps> | null = null

const NOT_LOADED = "Google Maps didn't load."

/** Loads Google's map script once per page, with the browser key. A load that failed is forgotten, so the next one tries again. */
function loadGoogleMaps(key: string): Promise<GoogleMaps> {
  if (window.google?.maps) return Promise.resolve(window.google)
  loading ??= new Promise<GoogleMaps>((resolve, reject) => {
    const script = document.createElement("script")
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&v=weekly`
    script.async = true
    const fail = () => {
      loading = null
      script.remove()
      reject(new Error(NOT_LOADED))
    }
    script.onload = () => (window.google?.maps ? resolve(window.google) : fail())
    script.onerror = fail
    document.head.appendChild(script)
  })
  return loading
}

/**
 * A Google map with pins (Tyler, 2 Nov 2026: Google Maps), for the trip's Map
 * tab (task part 42) and the places-visited map (task part 40). The map fits
 * itself to its pins. Without a browser map key it says what's missing
 * instead of drawing a blank box, and a map that didn't load has Try again.
 * The open card's pin is bigger and over the others (Travel features 6, part
 * 11). It is changed where it stands: drawing the map again is a paid load.
 */
export function GoogleMap({
  pins,
  lines = [],
  openId,
  onPick,
  className,
  emptyText,
}: {
  pins: MapPin[]
  /** The pin of what is open on the right. */
  openId?: string
  /** Straight lines drawn under the pins, such as each day's route. */
  lines?: MapLine[]
  onPick: (id: string) => void
  className?: string
  emptyText: string
}) {
  const { mapsKey, ready } = useTravelServices()
  const box = React.useRef<HTMLDivElement>(null)
  const [failed, setFailed] = React.useState(false)
  const [attempt, setAttempt] = React.useState(0)
  const onPickRef = React.useRef(onPick)
  React.useEffect(() => {
    onPickRef.current = onPick
  })
  // Set while a map is drawn; makes one pin stand out and the rest ordinary.
  const showOpen = React.useRef<((id: string | undefined) => void) | null>(null)
  const openIdRef = React.useRef(openId)
  React.useEffect(() => {
    openIdRef.current = openId
    showOpen.current?.(openId)
  }, [openId])
  const pinsJson = JSON.stringify(pins)
  const linesJson = JSON.stringify(lines)

  React.useEffect(() => {
    if (!mapsKey || !box.current) return
    let alive = true
    // Pins and lines both come off the map when it is drawn again.
    const markers: { setMap: (map: unknown) => void }[] = []
    loadGoogleMaps(mapsKey)
      .then((google) => {
        if (!alive || !box.current) return
        const shown = JSON.parse(pinsJson) as MapPin[]
        const map = new google.maps.Map(box.current, {
          center: shown[0] ? { lat: shown[0].lat, lng: shown[0].lng } : { lat: 20, lng: 0 },
          zoom: shown.length ? 12 : 2,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: false,
        })
        const bounds = new google.maps.LatLngBounds()
        for (const line of JSON.parse(linesJson) as MapLine[]) {
          if (line.points.length < 2) continue
          markers.push(
            new google.maps.Polyline({
              map,
              path: line.points,
              geodesic: true,
              clickable: false,
              strokeColor: line.color,
              strokeOpacity: 0.8,
              strokeWeight: 3,
              // Under the pins, so a pin is always what a click lands on.
              zIndex: 0,
            })
          )
        }
        const pinMarkers = shown.map((pin) => {
          const icon = {
            path: google.maps.SymbolPath.CIRCLE,
            scale: 11,
            fillColor: pin.color ?? "#2563eb",
            fillOpacity: 1,
            strokeColor: "#ffffff",
            strokeWeight: 2,
          }
          const marker = new google.maps.Marker({
            map,
            position: { lat: pin.lat, lng: pin.lng },
            title: pin.title,
            label: pin.label ? { text: pin.label, color: "#ffffff", fontSize: "11px", fontWeight: "600" } : undefined,
            icon,
          })
          marker.addListener("click", () => onPickRef.current(pin.id))
          markers.push(marker)
          bounds.extend({ lat: pin.lat, lng: pin.lng })
          return { id: pin.id, marker, icon }
        })
        let big: (typeof pinMarkers)[number] | undefined
        showOpen.current = (id) => {
          const next = pinMarkers.find((each) => each.id === id)
          if (next === big) return
          big?.marker.setIcon(big.icon)
          big?.marker.setZIndex(null)
          next?.marker.setIcon({ ...next.icon, scale: 17, strokeWeight: 3 })
          next?.marker.setZIndex(shown.length + 1)
          big = next
        }
        showOpen.current(openIdRef.current)
        if (shown.length > 1) map.fitBounds(bounds, 48)
      })
      .catch(() => {
        if (alive) setFailed(true)
      })
    return () => {
      alive = false
      showOpen.current = null
      for (const marker of markers) marker.setMap(null)
    }
  }, [mapsKey, pinsJson, linesJson, attempt])

  if (ready && !mapsKey) {
    return (
      <div className={className}>
        <div className="grid h-full grid-cols-[minmax(0,1fr)] content-center justify-items-center gap-2 rounded-lg border bg-muted/40 p-6 text-center">
          <MapIcon className="size-5 text-muted-foreground" aria-hidden />
          {/* The key's name is one long word, so it breaks where it must in a narrow panel. */}
          <p className="max-w-72 text-sm [overflow-wrap:anywhere] text-muted-foreground">
            The map needs a Google Maps browser key. Add GOOGLE_MAPS_BROWSER_KEY to the app's settings.
          </p>
        </div>
      </div>
    )
  }
  if (failed) {
    return (
      <div className={className}>
        <ErrorRow
          message={NOT_LOADED}
          onRetry={() => {
            setFailed(false)
            setAttempt((was) => was + 1)
          }}
          className="rounded-lg border bg-muted/40"
        />
      </div>
    )
  }
  return (
    <div className={className}>
      <div ref={box} className="size-full min-h-64 overflow-hidden rounded-lg border bg-muted/40" role="region" aria-label="Map" />
      {pins.length === 0 ? <p className="mt-2 text-xs text-muted-foreground">{emptyText}</p> : null}
    </div>
  )
}
