import * as React from "react"
import { Link } from "@tanstack/react-router"
import { Loader2Icon, MapIcon, MapPinIcon, SearchIcon } from "lucide-react"

import { CARD_BUTTON, CardNote } from "@/components/content-app/draft-details/draft-card"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
import { Switch } from "@/components/ui/switch"
import { findRoutePlaces, getRouteErrorMessage, loadRoute, makeRoutePictures, saveRoute } from "@/lib/api/video/route"
import { useLoad } from "@/lib/hooks/use-load"
import { showErrorToast } from "@/lib/toast/error-toast"
import { loadGoogleMaps, type GoogleMap, type GoogleMapsApi, type MapPoint } from "@/lib/video/google-maps"
import {
  centsWords,
  GEOCODE_CENTS,
  MAX_NAMES_PER_FIND,
  namesToFind,
  placeKey,
  routePoints,
  routeStops,
  STATIC_MAP_CENTS,
  type RoutePlace,
  type RoutePoint,
  type RouteRecord,
  type RouteStop,
} from "@/lib/video/route"
import type { RouteLaying } from "@/lib/video/route-lanes"
import { formatClock } from "@/lib/video/timeline-utils"
import type { Subtitle } from "@/lib/video/subtitles"

/** The room every tab of the ⋮ but General keeps round its body, as Languages does. */
const BODY = "grid grid-cols-[minmax(0,1fr)] gap-3 px-3 pt-2 pb-2"

/** What the open editor gives the tab, to lay the route on the timeline. Absent on Content. */
export type RouteOnVideo = {
  /** The route's lanes are on the timeline now. */
  onVideo: boolean
  saveFirst: () => Promise<unknown>
  lay: (laying: Pick<RouteLaying, "points" | "corner" | "opening">) => void
  remove: () => void
}

/**
 * A walk's route, the ⋮'s Route tab beside Languages (`workspace/docs/route-map.md`;
 * Tyler, 20 Dec 2026: "Move the route card into a tab here"): the places in
 * its tour subtitles' 📍 lines, found on Google's map, moved there by hand when
 * Google gets one wrong, and laid on the video as a corner map and an opening
 * map. The menu has the tab only for a video whose subtitles have a 📍 line
 * (`routeStops`), and never for a guest: the key is the owner's.
 */
export function RouteTab({ videoId, subtitles, onVideo }: { videoId: string; subtitles: Subtitle[]; onVideo?: RouteOnVideo }) {
  const stops = React.useMemo(() => routeStops(subtitles), [subtitles])
  const [route, setRoute] = React.useState<RouteRecord | null>(null)
  const [city, setCity] = React.useState("")
  const [cityMissing, setCityMissing] = React.useState(false)
  const cityRef = React.useRef<HTMLInputElement>(null)
  const loaded = useLoad(() => loadRoute(videoId), getRouteErrorMessage, {
    keys: [videoId],
    onLoad: (data) => {
      setRoute(data.route)
      setCity(data.route.city)
    },
  })
  const [moving, setMoving] = React.useState<string | null>(null)
  const [running, setRunning] = React.useState<"find" | "lay" | null>(null)

  // Esc stops a Move without placing anything, and is kept from the menu, which would close on it. The menu
  // listens on the document, so this hears the key first, on its way down.
  React.useEffect(() => {
    if (!moving) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return
      event.stopPropagation()
      setMoving(null)
    }
    window.addEventListener("keydown", onKey, true)
    return () => window.removeEventListener("keydown", onKey, true)
  }, [moving])

  if (loaded.error) {
    return (
      <div className={BODY}>
        <ErrorRow message={loaded.error} onRetry={loaded.retry} />
      </div>
    )
  }
  if (!loaded.data || !route) {
    return (
      <div className={BODY}>
        <LoadingRow label="Reading the route" />
      </div>
    )
  }

  const mapsKey = loaded.data.mapsKey
  const canLookUp = loaded.data.canLookUp
  // One press looks up at most this many; the button says the number it will.
  const findCount = Math.min(toFindCount(stops, route), MAX_NAMES_PER_FIND)
  const points = routePoints(stops, route.places)
  const toFind = namesToFind(stops, route.places)
  const places = uniquePlaces(stops)
  const pictures = (route.corner ? 1 : 0) + (route.opening ? 1 : 0)

  async function save(next: RouteRecord) {
    const before = route
    setRoute(next)
    try {
      setRoute(await saveRoute(videoId, next))
    } catch (error) {
      setRoute(before)
      showErrorToast(getRouteErrorMessage(error))
    }
  }

  async function find() {
    // A bare name can be found in another country, and a found place is never looked up again.
    if (!city.trim()) {
      setCityMissing(true)
      cityRef.current?.focus()
      return
    }
    setRunning("find")
    try {
      const found = await findRoutePlaces(videoId, city, toFind.slice(0, MAX_NAMES_PER_FIND).map((stop) => stop.name))
      setRoute(found)
    } catch (error) {
      showErrorToast(getRouteErrorMessage(error))
    } finally {
      setRunning(null)
    }
  }

  async function lay() {
    if (!onVideo) return
    setRunning("lay")
    try {
      // The server reads the saved subtitles, so the editor's waiting save goes first.
      await onVideo.saveFirst()
      const made = await makeRoutePictures(videoId)
      onVideo.lay({ points, corner: made.corner, opening: made.opening })
    } catch (error) {
      showErrorToast(getRouteErrorMessage(error))
    } finally {
      setRunning(null)
    }
  }

  function place(key: string, point: MapPoint) {
    setMoving(null)
    void save({ ...route!, places: { ...route!.places, [key]: { lat: point.lat, lng: point.lng, by: "hand" } } })
  }

  const movingName = moving ? places.find((stop) => placeKey(stop.name) === moving)?.name : null
  return (
    <div className={BODY}>
      {!mapsKey || !canLookUp ? (
        <CardNote>
          Paste {!mapsKey && !canLookUp ? "the two Google Maps keys" : !canLookUp ? "the Google Maps key for the server" : "the Google Maps key for the page"} on{" "}
          <Link to="/admin/settings/$tab" params={{ tab: "youtube" }} className="underline underline-offset-2">
            Settings → YouTube
          </Link>{" "}
          {!canLookUp ? "to find these places." : "to see them on the map."}
        </CardNote>
      ) : null}

      <div className="grid gap-1.5">
        <Label htmlFor={`route-city-${videoId}`}>City</Label>
        <Input
          id={`route-city-${videoId}`}
          ref={cityRef}
          value={city}
          placeholder="Toronto"
          maxLength={120}
          aria-invalid={cityMissing || undefined}
          onChange={(event) => {
            setCity(event.target.value)
            setCityMissing(false)
          }}
          onBlur={() => {
            if (city.trim() !== route.city) void save({ ...route, city: city.trim() })
          }}
        />
        {cityMissing ? <p className="text-xs text-destructive">Type the city first.</p> : null}
      </div>

      {mapsKey && (points.length || moving) ? (
        <RouteMap mapsKey={mapsKey} points={points} moving={moving} onPlace={place} />
      ) : null}
      {movingName ? (
        <div className="flex flex-wrap items-center justify-between gap-2" role="status">
          <CardNote>Click the map where {movingName} is.</CardNote>
          <Button type="button" variant="ghost" size="sm" onClick={() => setMoving(null)}>
            Stop
          </Button>
        </div>
      ) : null}

      <ol className="grid gap-2">
        {places.map((stop, index) => {
          const key = placeKey(stop.name)
          return (
            // The name keeps the whole row, and Move sits on the line under it.
            <li key={key} className="flex min-w-0 items-start gap-2">
              <span className="w-5 shrink-0 pt-0.5 text-right text-xs text-muted-foreground tabular-nums">{index + 1}</span>
              <div className="min-w-0 flex-1">
                <p className="text-sm leading-snug break-words">{stop.name}</p>
                <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
                  <span>
                    {formatClock(stop.atMs)} · {placeWords(route.places[key])}
                  </span>
                  {mapsKey ? (
                    <Button
                      type="button"
                      variant="link"
                      size="sm"
                      className="h-auto gap-1 p-0 text-xs"
                      aria-pressed={moving === key}
                      onClick={() => setMoving(moving === key ? null : key)}
                    >
                      <MapPinIcon className="size-3" />
                      {moving === key ? "Moving" : "Move"}
                    </Button>
                  ) : null}
                </p>
              </div>
            </li>
          )
        })}
      </ol>

      {canLookUp && findCount ? (
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" className={CARD_BUTTON} disabled={running !== null} onClick={() => void find()}>
            {running === "find" ? <Loader2Icon className="animate-spin" /> : <SearchIcon />}
            Find {findCount} {findCount === 1 ? "place" : "places"} · {centsWords(findCount * GEOCODE_CENTS)}
          </Button>
        </div>
      ) : null}

      <div className="grid gap-2">
        <SwitchRow
          id={`route-corner-${videoId}`}
          label="Map in the corner"
          checked={route.corner}
          onChange={(on) => void save({ ...route, corner: on })}
        />
        <SwitchRow
          id={`route-opening-${videoId}`}
          label="Route map at the start"
          checked={route.opening}
          onChange={(on) => void save({ ...route, opening: on })}
        />
      </div>

      {onVideo && canLookUp ? (
        <div className="grid gap-2">
          {points.length < 2 ? (
            <CardNote>Two places on the map are needed before the route can go on the video.</CardNote>
          ) : !pictures ? (
            <CardNote>Turn on the corner map or the route map at the start to put the route on the video.</CardNote>
          ) : onVideo.onVideo ? (
            <CardNote>After a cut or a moved place, put it on again so the dot keeps up.</CardNote>
          ) : null}
          <div className="flex flex-wrap gap-2">
            {points.length >= 2 && pictures ? (
              <Button type="button" variant="outline" size="sm" className={CARD_BUTTON} disabled={running !== null} onClick={() => void lay()}>
                {running === "lay" ? <Loader2Icon className="animate-spin" /> : <MapIcon />}
                {onVideo.onVideo ? "Put on again" : "Put on the video"} · {centsWords(pictures * STATIC_MAP_CENTS)}
              </Button>
            ) : null}
            {onVideo.onVideo ? (
              <Button type="button" variant="ghost" size="sm" className={CARD_BUTTON} onClick={onVideo.remove}>
                Take off the video
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  )
}

function SwitchRow({ id, label, checked, onChange }: { id: string; label: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <Label htmlFor={id} className="text-sm font-normal">
        {label}
      </Label>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </div>
  )
}

function toFindCount(stops: RouteStop[], route: RouteRecord) {
  return namesToFind(stops, route.places).length
}

/** Each place once, at the first time it comes up. */
function uniquePlaces(stops: RouteStop[]) {
  const seen = new Set<string>()
  return stops.filter((stop) => {
    const key = placeKey(stop.name)
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

function placeWords(place: RoutePlace | undefined) {
  if (!place) return "Not looked up"
  if ("missing" in place) return "Not found, move it by hand"
  return place.by === "hand" ? "Placed by hand" : "Found"
}

/**
 * Google's map of the route: the places in time order joined by a line, each
 * numbered as the list is. A pin dragged to a new spot is placed by hand, and
 * while a place is being moved, a press on the map puts it there.
 */
function RouteMap({
  mapsKey,
  points,
  moving,
  onPlace,
}: {
  mapsKey: string
  points: RoutePoint[]
  moving: string | null
  onPlace: (key: string, point: MapPoint) => void
}) {
  const element = React.useRef<HTMLDivElement>(null)
  const [maps, setMaps] = React.useState<{ api: GoogleMapsApi; map: GoogleMap } | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [tries, setTries] = React.useState(0)
  const latest = React.useRef({ moving, onPlace })
  React.useEffect(() => {
    latest.current = { moving, onPlace }
  })

  React.useEffect(() => {
    let cancelled = false
    loadGoogleMaps(mapsKey)
      .then((api) => {
        if (cancelled || !element.current) return
        const map = new api.Map(element.current, {
          center: { lat: 20, lng: 0 },
          zoom: 2,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: false,
          clickableIcons: false,
        })
        map.addListener("click", (event) => {
          const at = event.latLng
          const { moving: key, onPlace: put } = latest.current
          if (key && at) put(key, { lat: at.lat(), lng: at.lng() })
        })
        setMaps({ api, map })
      })
      .catch((failure: unknown) => {
        if (!cancelled) setError(failure instanceof Error ? failure.message : "Google Maps could not be loaded.")
      })
    return () => {
      cancelled = true
    }
  }, [mapsKey, tries])

  React.useEffect(() => {
    maps?.map.setOptions({ draggableCursor: moving ? "crosshair" : null })
  }, [maps, moving])

  // The pins and line are drawn again whenever a place changes, and the view fits them.
  const pointsKey = points.map((point) => `${point.name}:${point.lat},${point.lng}`).join("|")
  React.useEffect(() => {
    if (!maps) return
    const { api, map } = maps
    const line = new api.Polyline({ path: points, map, strokeColor: "#ef4444", strokeOpacity: 0.9, strokeWeight: 4 })
    const numbers = new Map<string, number>()
    for (const point of points) if (!numbers.has(placeKey(point.name))) numbers.set(placeKey(point.name), numbers.size + 1)
    const markers = [...numbers.entries()].map(([key, number]) => {
      const point = points.find((each) => placeKey(each.name) === key)!
      const marker = new api.Marker({
        position: point,
        map,
        title: point.name,
        draggable: true,
        label: { text: String(number), color: "#ffffff", fontSize: "11px" },
      })
      marker.addListener("dragend", () => {
        const at = marker.getPosition()
        if (at) latest.current.onPlace(key, { lat: at.lat(), lng: at.lng() })
      })
      return marker
    })
    if (points.length > 1) {
      const bounds = new api.LatLngBounds()
      for (const point of points) bounds.extend(point)
      map.fitBounds(bounds, 24)
    } else if (points.length === 1) {
      map.setCenter(points[0])
      map.setZoom(15)
    }
    return () => {
      line.setMap(null)
      for (const marker of markers) marker.setMap(null)
    }
    // pointsKey stands for points.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [maps, pointsKey])

  if (error) {
    return (
      <ErrorRow
        message={error}
        onRetry={() => {
          setError(null)
          setTries((count) => count + 1)
        }}
      />
    )
  }
  // Google draws into the box itself, so the loading row sits over it until the map is made. It is words for a
  // screen reader only: no circle or "Loading" in a card's body (loading-row.tsx, Tyler, 7 Nov 2026).
  return (
    <div className="relative">
      <div ref={element} role="region" className="h-48 w-full overflow-hidden rounded-md border bg-muted" aria-label="Route map" />
      {maps ? null : <LoadingRow label="Loading the map" className="absolute inset-0 py-0" />}
    </div>
  )
}
