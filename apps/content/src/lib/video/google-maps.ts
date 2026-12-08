/**
 * Loading Google Maps in the browser for the route map (route-map.md), and
 * the small part of its shape Content touches. Copied from Directory's
 * `src/lib/directory/google-maps.ts` rather than imported, because one app
 * never imports another. The types are written out here rather than pulled
 * from `@types/google.maps`, because `package.json` is a shell file.
 */

export type MapPoint = { lat: number; lng: number }

type GoogleBounds = { extend(point: MapPoint): void }

type Listener = { remove(): void }
type LatLng = { lat(): number; lng(): number }

export type GoogleMap = {
  fitBounds(bounds: GoogleBounds, padding?: number): void
  setCenter(point: MapPoint): void
  setZoom(zoom: number): void
  setOptions(options: { draggableCursor?: string | null }): void
  addListener(event: "click", handler: (event: { latLng?: LatLng | null }) => void): Listener
}

type GoogleMarker = {
  setMap(map: GoogleMap | null): void
  getPosition(): LatLng | null | undefined
  addListener(event: string, handler: () => void): Listener
}

type GooglePolyline = {
  setMap(map: GoogleMap | null): void
  setOptions(options: { strokeWeight?: number; strokeOpacity?: number; zIndex?: number }): void
  addListener(event: "click", handler: () => void): Listener
}

export type GoogleMapsApi = {
  Map: new (
    element: HTMLElement,
    options: {
      center: MapPoint
      zoom: number
      mapTypeControl?: boolean
      streetViewControl?: boolean
      fullscreenControl?: boolean
      clickableIcons?: boolean
    }
  ) => GoogleMap
  Marker: new (options: {
    position: MapPoint
    map?: GoogleMap
    title?: string
    label?: { text: string; color?: string; fontSize?: string }
    draggable?: boolean
  }) => GoogleMarker
  Polyline: new (options: {
    path: MapPoint[]
    map?: GoogleMap
    strokeColor?: string
    strokeOpacity?: number
    strokeWeight?: number
  }) => GooglePolyline
  LatLngBounds: new () => GoogleBounds
}

type MapsWindow = Window & {
  google?: { maps?: GoogleMapsApi }
  [callback: string]: unknown
}

const READY_CALLBACK = "__contentRouteMapReady"
const LOAD_TIMEOUT_MS = 15_000

/** One load per page, shared by everything that asks: Google's script may be on a page once. */
let loading: Promise<GoogleMapsApi> | null = null

export function loadGoogleMaps(apiKey: string): Promise<GoogleMapsApi> {
  if (typeof window === "undefined") return Promise.reject(new Error("Google Maps needs a browser."))
  const maps = (window as unknown as MapsWindow).google?.maps
  if (maps?.Map) return Promise.resolve(maps)
  if (loading) return loading

  loading = new Promise<GoogleMapsApi>((resolve, reject) => {
    const scope = window as unknown as MapsWindow
    const script = document.createElement("script")
    let settled = false
    const timer = window.setTimeout(() => fail(new Error("Google Maps took too long to load.")), LOAD_TIMEOUT_MS)

    function fail(error: Error) {
      if (settled) return
      settled = true
      window.clearTimeout(timer)
      // Forgotten so a later visit can try again.
      loading = null
      script.remove()
      reject(error)
    }

    // Left in place after a failure: a script already fetched still calls it.
    scope[READY_CALLBACK] = () => {
      if (settled) return
      const ready = scope.google?.maps
      if (!ready?.Map) {
        fail(new Error("Google Maps loaded without its map library."))
        return
      }
      settled = true
      window.clearTimeout(timer)
      resolve(ready)
    }

    const parameters = new URLSearchParams({ key: apiKey, v: "weekly", loading: "async", callback: READY_CALLBACK })
    script.src = `https://maps.googleapis.com/maps/api/js?${parameters}`
    script.async = true
    script.onerror = () => fail(new Error("Google Maps could not be loaded."))
    document.head.appendChild(script)
  })
  return loading
}
