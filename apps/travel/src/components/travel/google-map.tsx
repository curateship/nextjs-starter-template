import * as React from "react"
import { MapIcon } from "lucide-react"

import { useIsAdmin } from "@/components/travel/use-is-admin"
import { useTravelServices } from "@/components/travel/use-travel-services"
import { ErrorRow } from "@/components/ui/error-row"
import { pinLifts, timePin } from "@/lib/travel/map-pins"

export type MapPin = {
  id: string
  lat: number
  lng: number
  /** Shown on the pin, such as "1". */
  label?: string
  /** The label is a time, such as "9:00", which is too wide for a circle (Travel features 9, part 140). */
  time?: boolean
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

type MapOnScreen = {
  fitBounds: (bounds: unknown, padding?: number) => void
  setCenter: (point: { lat: number; lng: number }) => void
  setZoom: (zoom: number) => void
  getZoom: () => number | undefined
  addListener: (event: string, handler: () => void) => { remove: () => void }
}

type GoogleMaps = {
  maps: {
    Map: new (element: HTMLElement, options: Record<string, unknown>) => MapOnScreen
    Marker: new (options: Record<string, unknown>) => {
      addListener: (event: string, handler: () => void) => void
      setMap: (map: unknown) => void
      setIcon: (icon: Record<string, unknown>) => void
      setZIndex: (zIndex: number | null) => void
    }
    Polyline: new (options: Record<string, unknown>) => { setMap: (map: unknown) => void }
    Point: new (x: number, y: number) => unknown
    LatLngBounds: new () => { extend: (point: { lat: number; lng: number }) => void }
    SymbolPath: { CIRCLE: unknown }
  }
}

declare global {
  interface Window {
    google?: GoogleMaps
  }
}

type DrawnMap = { google: GoogleMaps; map: MapOnScreen }

/** How close a map with one pin looks. */
const PIN_ZOOM = 12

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

/** Which key to add, for an admin. A member can't add one, so they read only that there is no map yet (Travel polish 8, part 28). */
function NoKeyLine() {
  const admin = useIsAdmin()
  return (
    // The key's name is one long word, so it breaks where it must in a narrow panel.
    <p className="max-w-72 text-sm [overflow-wrap:anywhere] text-muted-foreground">
      {admin
        ? "The map needs a Google Maps browser key. Add GOOGLE_MAPS_BROWSER_KEY to the app's settings."
        : "Maps aren't available yet."}
    </p>
  )
}

/**
 * A Google map with pins (Tyler, 2 Nov 2026: Google Maps), for the trip's Map
 * tab (task part 42) and the places-visited map (task part 40). The map fits
 * itself to its pins. Without a browser map key it says what's missing
 * instead of drawing a blank box, and a map that didn't load has Try again.
 * The open card's pin is bigger and over the others (Travel features 6, part
 * 11). The map is made once for as long as it is on screen, and its pins and
 * lines are swapped where it stands: each map made is a paid load (Travel
 * polish 6, part 1). It is made in Google's dark colours while the dashboard is
 * dark (Travel polish 7, part 17). Google takes the colours only as a map is
 * made, so one already open keeps the look it was made in.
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
  /** Said under a map with no pins; blank says nothing. */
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
  const pinsRef = React.useRef(pins)
  React.useEffect(() => {
    pinsRef.current = pins
  })
  const [drawn, setDrawn] = React.useState<DrawnMap | null>(null)

  // Makes the map, once.
  React.useEffect(() => {
    if (!mapsKey || !box.current) return
    let alive = true
    loadGoogleMaps(mapsKey)
      .then((google) => {
        if (!alive || !box.current) return
        const first = pinsRef.current[0]
        const map = new google.maps.Map(box.current, {
          center: first ? { lat: first.lat, lng: first.lng } : { lat: 20, lng: 0 },
          zoom: first ? PIN_ZOOM : 2,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: false,
          colorScheme: document.documentElement.classList.contains("dark") ? "DARK" : "LIGHT",
        })
        setDrawn({ google, map })
      })
      .catch(() => {
        if (alive) setFailed(true)
      })
    return () => {
      alive = false
    }
  }, [mapsKey, attempt])

  // Where the pins were when the map last moved to fit them.
  const fitted = React.useRef("")

  // Puts the pins and lines on it, and swaps them when they change.
  React.useEffect(() => {
    if (!drawn) return
    const { google, map } = drawn
    const shown = JSON.parse(pinsJson) as MapPin[]
    const onMap: { setMap: (map: unknown) => void }[] = []
    for (const line of JSON.parse(linesJson) as MapLine[]) {
      if (line.points.length < 2) continue
      onMap.push(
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
    const lifts = () => pinLifts(shown, map.getZoom() ?? PIN_ZOOM)
    const timed = shown.some((pin) => pin.time)
    let lift = timed ? lifts() : []
    const iconOf = (index: number, open = false) => {
      const pin = shown[index]
      const look = { fillColor: pin.color ?? "#2563eb", fillOpacity: 1, strokeColor: "#ffffff", strokeWeight: open ? 3 : 2 }
      if (!pin.time) return { ...look, path: google.maps.SymbolPath.CIRCLE, scale: open ? 17 : 11 }
      const { path, middle } = timePin(pin.label ?? "", lift[index], open)
      return { ...look, path, scale: 1, labelOrigin: new google.maps.Point(0, middle) }
    }
    // The label that stands lowest is in front, so the point of one above it never crosses its words.
    const depthOf = (index: number) => (shown[index].time ? shown.length - lift[index] : null)
    const pinMarkers = shown.map((pin, index) => {
      const marker = new google.maps.Marker({
        map,
        position: { lat: pin.lat, lng: pin.lng },
        title: pin.title,
        label: pin.label ? { text: pin.label, color: "#ffffff", fontSize: "11px", fontWeight: "600" } : undefined,
        icon: iconOf(index),
        zIndex: depthOf(index),
      })
      marker.addListener("click", () => onPickRef.current(pin.id))
      onMap.push(marker)
      return { id: pin.id, marker }
    })
    let big: (typeof pinMarkers)[number] | undefined
    showOpen.current = (id) => {
      const next = pinMarkers.find((each) => each.id === id)
      if (next === big) return
      if (big) {
        big.marker.setIcon(iconOf(pinMarkers.indexOf(big)))
        big.marker.setZIndex(depthOf(pinMarkers.indexOf(big)))
      }
      if (next) next.marker.setIcon(iconOf(pinMarkers.indexOf(next), true))
      next?.marker.setZIndex(shown.length + 1)
      big = next
    }
    showOpen.current(openIdRef.current)
    // Zooming brings the times together or apart, so the ones that stood higher come down.
    const zoomed = timed
      ? map.addListener("zoom_changed", () => {
          const was = lift
          lift = lifts()
          pinMarkers.forEach((pin, index) => {
            if (lift[index] === was[index]) return
            pin.marker.setIcon(iconOf(index, pin === big))
            if (pin !== big) pin.marker.setZIndex(depthOf(index))
          })
        })
      : null

    // The map moves only when a pin came, went or changed place. A new name, number or colour leaves it be, and
    // with no pins left it stays where it was.
    const places = shown.map((pin) => `${pin.id} ${pin.lat} ${pin.lng}`).sort().join("\n")
    if (shown.length && places !== fitted.current) {
      if (shown.length === 1) {
        map.setCenter({ lat: shown[0].lat, lng: shown[0].lng })
        map.setZoom(PIN_ZOOM)
      } else {
        const bounds = new google.maps.LatLngBounds()
        for (const pin of shown) bounds.extend({ lat: pin.lat, lng: pin.lng })
        map.fitBounds(bounds, 48)
      }
    }
    fitted.current = places
    return () => {
      showOpen.current = null
      zoomed?.remove()
      for (const each of onMap) each.setMap(null)
    }
  }, [drawn, pinsJson, linesJson])

  if (ready && !mapsKey) {
    return (
      <div className={className}>
        <div className="grid h-full grid-cols-[minmax(0,1fr)] content-center justify-items-center gap-2 rounded-lg border bg-muted/40 p-6 text-center">
          <MapIcon className="size-5 text-muted-foreground" aria-hidden />
          <NoKeyLine />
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
      <div ref={box} className="size-full min-h-64 overflow-hidden rounded-lg border bg-muted/40 in-data-[widget]:@3xl:min-h-0" role="region" aria-label="Map" />
      {pins.length === 0 && emptyText ? <p className="mt-2 text-xs text-muted-foreground">{emptyText}</p> : null}
    </div>
  )
}
