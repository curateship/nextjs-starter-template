import * as React from "react"

import { useShutRightPanel } from "@/components/shared/three-panels"
import { ErrorRow } from "@/components/ui/error-row"
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"
import type { ProjectRoute } from "@/lib/api/video/route"
import { loadGoogleMaps, type GoogleMap, type GoogleMapsApi } from "@/lib/video/google-maps"

/** One colour per walk, in turn, so neighbouring walks tell apart: two share one only past sixteen. */
const WALK_COLOURS = [
  "#ef4444", "#2563eb", "#16a34a", "#d97706", "#9333ea", "#0891b2", "#db2777", "#4b5563",
  "#84cc16", "#1e3a8a", "#f9a8d4", "#7c2d12", "#2dd4bf", "#facc15", "#c084fc", "#7dd3fc",
]

/**
 * Every walk of a project on one Google map (`workspace/docs/route-map.md`),
 * the Map choice beside Grid and List on its Content list. Each walk is its
 * route's line in its own colour, with its name in the list under the map.
 * Pressing a line or a name picks that video, as pressing its card does. With
 * the right panel shut, pressing the walk already picked opens the panel
 * (Tyler, 27 Dec 2026). The map does it itself, since the frame hears no click
 * on a line Google drew.
 */
export function WalksMap({
  routes,
  mapsKey,
  pickedId,
  onPick,
}: {
  routes: ProjectRoute[]
  mapsKey: string
  pickedId: string | null
  onPick: (videoId: string) => void
}) {
  const element = React.useRef<HTMLDivElement>(null)
  const [maps, setMaps] = React.useState<{ api: GoogleMapsApi; map: GoogleMap } | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [tries, setTries] = React.useState(0)
  const openRight = useShutRightPanel()
  const press = (videoId: string) => (openRight && videoId === pickedId ? openRight() : onPick(videoId))
  const pressed = React.useRef(press)
  React.useEffect(() => {
    pressed.current = press
  })

  React.useEffect(() => {
    let cancelled = false
    loadGoogleMaps(mapsKey)
      .then((api) => {
        if (cancelled || !element.current) return
        setMaps({
          api,
          map: new api.Map(element.current, {
            center: { lat: 20, lng: 0 },
            zoom: 2,
            mapTypeControl: false,
            streetViewControl: false,
            fullscreenControl: false,
            clickableIcons: false,
          }),
        })
      })
      .catch((failure: unknown) => {
        if (!cancelled) setError(failure instanceof Error ? failure.message : "Google Maps could not be loaded.")
      })
    return () => {
      cancelled = true
    }
  }, [mapsKey, tries])

  // Fit every walk once the map is up or the walks change; picking one does not move the view.
  const routesKey = routes.map((route) => `${route.videoId}:${route.points.length}`).join("|")
  React.useEffect(() => {
    if (!maps || !routes.length) return
    const bounds = new maps.api.LatLngBounds()
    for (const route of routes) for (const point of route.points) bounds.extend(point)
    maps.map.fitBounds(bounds, 32)
    // routesKey stands for routes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [maps, routesKey])

  React.useEffect(() => {
    if (!maps) return
    const lines = routes.map((route, index) => {
      const picked = route.videoId === pickedId
      const line = new maps.api.Polyline({
        path: route.points,
        map: maps.map,
        strokeColor: WALK_COLOURS[index % WALK_COLOURS.length],
        strokeOpacity: picked || !pickedId ? 0.95 : 0.5,
        strokeWeight: picked ? 7 : 4,
      })
      line.setOptions({ zIndex: picked ? 2 : 1 })
      line.addListener("click", () => pressed.current(route.videoId))
      return line
    })
    return () => {
      for (const line of lines) line.setMap(null)
    }
  }, [maps, routes, pickedId])

  return (
    <div className="grid gap-3 p-3">
      {error ? (
        <ErrorRow
          message={error}
          onRetry={() => {
            setError(null)
            setTries((count) => count + 1)
          }}
        />
      ) : (
        <div ref={element} className="h-[min(65vh,560px)] w-full overflow-hidden rounded-md border bg-muted" aria-label="Walks map" />
      )}
      <ul className="flex flex-wrap gap-x-4 gap-y-2">
        {routes.map((route, index) => (
          <li key={route.videoId}>
            <button
              type="button"
              className={cn("flex items-center gap-2 rounded-sm text-sm", focusRing, route.videoId === pickedId ? "font-medium" : "text-muted-foreground")}
              onClick={() => press(route.videoId)}
              aria-pressed={route.videoId === pickedId}
            >
              <span className="size-2.5 shrink-0 rounded-full" style={{ background: WALK_COLOURS[index % WALK_COLOURS.length] }} />
              {route.name}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
