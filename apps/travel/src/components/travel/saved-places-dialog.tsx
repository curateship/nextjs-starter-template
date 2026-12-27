import * as React from "react"
import { CheckIcon, Loader2Icon, MapPinIcon, PlusIcon, Trash2Icon } from "lucide-react"

import { CoverImage } from "@/components/travel/cover-image"
import { NoMatchLine } from "@/components/travel/no-match-line"
import { SavedPlaceEditor } from "@/components/travel/saved-place-editor"
import { useTrip } from "@/components/travel/trip-context"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { ErrorRow } from "@/components/ui/error-row"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import {
  addGoAgain,
  addSavedPlace,
  changeSavedPlaceList,
  loadGoAgain,
  loadSavedPlaces,
  type GoAgainPlace,
  type SavedPlace,
} from "@/lib/api/travel/saved-places"
import { getActivityTypes, type ActivityType } from "@/lib/api/travel/types"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { findSamePlace, type PlaceLike } from "@/lib/travel/same-place"
import { TRIP_BIN_DAYS } from "@/lib/travel/trip-bin"
import { countryAt } from "@/lib/travel/trips-lists"

/**
 * Saved places (task part 41) from inside a trip: the person's favourite
 * places, saved from under an activity's Rating, each with "Add to trip",
 * which drops a copy into the trip's Ideas; the copy is its own record from
 * then on. Away from a trip, saved places live in the Trips dashboard's
 * Places section (12 Nov 2026), so this window opens only from a trip.
 *
 * The Go again tab (More Travel features part 14; Tyler: "Tab in Saved
 * places", "Ticked only") lists every place ticked "Would go again" on any
 * trip, each adding a copy to Ideas.
 *
 * Clicking a saved place's name opens it here to change its name, type,
 * picture and notes (Travel features 4, part 11: "Opens in the window").
 *
 * The search box above the tabs narrows both lists by name or address, in the
 * browser, since both are already loaded (Travel polish 4, part 17).
 *
 * A place already on the trip reads "On Day 2" or "In Ideas" where Add to trip
 * would be (Travel polish 6, part 25). `findSamePlace` is the check the server
 * refuses a second copy with, so the two always agree.
 */
export function SavedPlacesDialog({
  open,
  onClose,
  tripId,
  onAdded,
}: {
  open: boolean
  onClose: () => void
  tripId: string
  onAdded?: (activityId: string) => void
}) {
  const { page, refresh } = useTrip()
  const [places, setPlaces] = React.useState<SavedPlace[] | null>(null)
  const [goAgain, setGoAgain] = React.useState<GoAgainPlace[] | null>(null)
  // A failed load says why, with Try again, rather than looking like an empty list (UI standard, loading states).
  const [goAgainFailed, setGoAgainFailed] = React.useState<string | null>(null)
  const [goAgainAsk, setGoAgainAsk] = React.useState(0)
  const [tab, setTab] = React.useState<"saved" | "again">("saved")
  const [editingId, setEditingId] = React.useState<string | null>(null)
  const [types, setTypes] = React.useState<ActivityType[] | null>(null)
  // Each list says why a load failed, with Try again, rather than waiting for good.
  const [placesFailed, setPlacesFailed] = React.useState<string | null>(null)
  const [placesAsk, setPlacesAsk] = React.useState(0)
  const [typesFailed, setTypesFailed] = React.useState<string | null>(null)
  const [typesAsk, setTypesAsk] = React.useState(0)
  const editing = editingId ? places?.find((place) => place.id === editingId) : undefined
  const [run, busy] = useAsyncAction(getTravelErrorMessage)
  const [working, setWorking] = React.useState<string | null>(null)
  // Places added since the window opened read "Added" until it closes (Travel polish 3, part 23).
  const [added, setAdded] = React.useState<ReadonlySet<string>>(new Set())
  const [q, setQ] = React.useState("")
  const needle = q.trim().toLowerCase()
  const matches = (row: { title: string; place: { address?: string | null } | null }) =>
    // The country by its English name too, as on Places (Travel polish 8, part 23).
    [row.title, row.place?.address, countryAt(row.place?.address)?.name].join(" ").toLowerCase().includes(needle)
  const noMatch = <NoMatchLine onClear={() => setQ("")}>No places match that search.</NoMatchLine>

  // Each opening starts on Saved, with nothing searched.
  const [wasOpen, setWasOpen] = React.useState(open)
  if (wasOpen !== open) {
    setWasOpen(open)
    if (open) {
      setTab("saved")
      setGoAgain(null)
      setGoAgainFailed(null)
      setEditingId(null)
      setAdded(new Set())
      setQ("")
    }
  }

  React.useEffect(() => {
    if (!open || tab !== "again") return
    let alive = true
    loadGoAgain()
      .then((loaded) => {
        if (alive) setGoAgain(loaded)
      })
      .catch((error: unknown) => {
        if (alive) setGoAgainFailed(getTravelErrorMessage(error))
      })
    return () => {
      alive = false
    }
  }, [open, tab, goAgainAsk])

  // The person's types, for a saved place's Type, read the first time one is opened.
  React.useEffect(() => {
    if (!editingId || types) return
    let alive = true
    getActivityTypes()
      .then((loaded) => {
        if (!alive) return
        setTypesFailed(null)
        setTypes(loaded)
      })
      .catch((error: unknown) => {
        if (alive) setTypesFailed(getTravelErrorMessage(error))
      })
    return () => {
      alive = false
    }
  }, [editingId, types, typesAsk])

  /** Where the trip already has this place: "On Day 2" or "In Ideas". Null when it doesn't. */
  function whereOnTrip(place: PlaceLike) {
    const same = findSamePlace(place, page.activities)
    if (!same) return null
    return same.day !== null && same.day <= page.trip.days ? `On Day ${same.day}` : "In Ideas"
  }

  /** A copy of a saved or Go again place into the trip's Ideas, made by `copy`. */
  async function add(placeId: string, copy: (tripId: string, placeId: string) => Promise<{ id: string }>) {
    setWorking(placeId)
    let id = ""
    const ok = await run(async () => {
      id = (await copy(tripId, placeId)).id
    })
    setWorking(null)
    if (!ok) return
    setAdded((was) => new Set(was).add(placeId))
    onAdded?.(id)
  }

  React.useEffect(() => {
    if (!open) return
    let alive = true
    loadSavedPlaces()
      .then((loaded) => {
        if (!alive) return
        setPlacesFailed(null)
        setPlaces(loaded)
      })
      .catch((error: unknown) => {
        if (alive) setPlacesFailed(getTravelErrorMessage(error))
      })
    return () => {
      alive = false
    }
  }, [open, placesAsk])

  async function binPlace(place: SavedPlace) {
    setWorking(place.id)
    // Into Places' bin on the Trips dashboard, where it can be put back.
    const ok = await run(async () => {
      await changeSavedPlaceList([place.id], "bin")
      // Its activity's "Saved" goes back to Save to saved places.
      await refresh()
    })
    setWorking(null)
    if (ok) setPlaces((was) => (was ?? []).filter((item) => item.id !== place.id))
  }

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent variant="admin" className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Saved places</DialogTitle>
          <DialogDescription>
            Add one to this trip's Ideas column. The copy is its own from then on. Click a place's name to change it.
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          {/* Neither changes an open place, so both wait for Back to saved places (Travel polish 5, part 17). */}
          {editing ? null : (
            <>
              <div className="grid gap-2">
                <Label htmlFor="saved-places-search" className="sr-only">
                  Search saved places by name, address or country
                </Label>
                <Input
                  id="saved-places-search"
                  type="search"
                  value={q}
                  placeholder="Search saved places"
                  onChange={(event) => setQ(event.target.value)}
                />
              </div>
              <Tabs value={tab} onValueChange={(next) => setTab(next as "saved" | "again")}>
                <TabsList aria-label="Which places">
                  <TabsTrigger value="saved">Saved</TabsTrigger>
                  <TabsTrigger value="again">Go again</TabsTrigger>
                </TabsList>
              </Tabs>
            </>
          )}
          {tab === "again" ? (
            <Card size="sm">
              <CardContent>
                {goAgainFailed ? (
                  <ErrorRow
                    message={goAgainFailed}
                    onRetry={() => {
                      setGoAgainFailed(null)
                      setGoAgainAsk((was) => was + 1)
                    }}
                    className="py-4"
                  />
                ) : goAgain === null ? (
                  <LoadingRow label="Loading places to go again…" />
                ) : goAgain.length === 0 ? (
                  <p className="py-2 text-sm text-muted-foreground">
                    Nothing here yet. Once an activity is done, tick Would go again under its Rating.
                  </p>
                ) : !goAgain.some(matches) ? (
                  noMatch
                ) : (
                  <ul className="grid grid-cols-[minmax(0,1fr)] divide-y">
                    {goAgain.filter(matches).map((place) => (
                      <li key={place.id} className="flex min-w-0 items-center gap-3 py-2">
                        <PlacePicture url={place.photoUrl} />
                        <span className="grid min-w-0 flex-1">
                          <span className="truncate text-sm font-medium">{place.title}</span>
                          <span className="truncate text-xs text-muted-foreground">
                            {place.tripName} · {place.day === null ? "Ideas" : `Day ${place.day}`}
                          </span>
                        </span>
                        <AddButton
                          added={added.has(place.id)}
                          where={whereOnTrip(place)}
                          working={working === place.id}
                          busy={busy}
                          onAdd={() => void add(place.id, addGoAgain)}
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          ) : (
          <Card size="sm">
            <CardContent>
              {editing ? (
                types ? (
                  <SavedPlaceEditor
                    place={editing}
                    types={types}
                    onChange={(id, change) => setPlaces((was) => (was ?? []).map((item) => (item.id === id ? { ...item, ...change } : item)))}
                    onBack={() => setEditingId(null)}
                  />
                ) : typesFailed ? (
                  <ErrorRow message={typesFailed} onRetry={() => {
                    setTypesFailed(null)
                    setTypesAsk((was) => was + 1)
                  }} className="py-4" />
                ) : (
                  <LoadingRow label="Loading the place…" />
                )
              ) : placesFailed ? (
                <ErrorRow message={placesFailed} onRetry={() => {
                  setPlacesFailed(null)
                  setPlacesAsk((was) => was + 1)
                }} className="py-4" />
              ) : places === null ? (
                <LoadingRow label="Loading saved places…" />
              ) : places.length === 0 ? (
                <p className="py-2 text-sm text-muted-foreground">
                  No saved places yet. Right-click an activity, or open its ⋮, and pick Save to saved places.
                </p>
              ) : !places.some(matches) ? (
                noMatch
              ) : (
                <ul className="grid grid-cols-[minmax(0,1fr)] divide-y">
                  {places.filter(matches).map((place) => (
                    <li key={place.id} className="flex min-w-0 items-center gap-3 py-2">
                      <PlacePicture url={place.photoUrl} />
                      <button
                        type="button"
                        className="grid min-w-0 flex-1 rounded-md text-left hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                        onClick={() => setEditingId(place.id)}
                      >
                        <span className="truncate text-sm font-medium">{place.title}</span>
                        {place.place?.address ? (
                          <span className="truncate text-xs text-muted-foreground">{place.place.address}</span>
                        ) : null}
                      </button>
                      <AddButton
                        added={added.has(place.id)}
                        where={whereOnTrip(place)}
                        working={working === place.id}
                        busy={busy}
                        onAdd={() => void add(place.id, addSavedPlace)}
                      />
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`Delete ${place.title}`}
                            disabled={busy}
                            onClick={() => void binPlace(place)}
                          >
                            <Trash2Icon className="size-4" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>Delete. Waits {TRIP_BIN_DAYS} days in the Bin under Places.</TooltipContent>
                      </Tooltip>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
          )}
        </DialogBody>
        <DialogFooter>
          <Button type="button" onClick={onClose}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** "Add to trip", then "Added" with a tick, when a click does nothing more. A place the trip had before says where. */
function AddButton({
  added,
  where,
  working,
  busy,
  onAdd,
}: {
  added: boolean
  where: string | null
  working: boolean
  busy: boolean
  onAdd: () => void
}) {
  // While its copy is on the way, the button stays rather than turning into words for a moment.
  if (where && !added && !working) return <span className="shrink-0 px-2 text-sm text-muted-foreground">{where}</span>
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={busy}
      aria-disabled={added || undefined}
      onClick={() => {
        if (!added) onAdd()
      }}
    >
      {working ? <Loader2Icon className="size-4 animate-spin" /> : added ? <CheckIcon className="size-4" /> : <PlusIcon className="size-4" />}
      {added ? "Added" : "Add to trip"}
    </Button>
  )
}

/** A place's small picture, or a pin when it has none. */
function PlacePicture({ url }: { url: string | null }) {
  return (
    <CoverImage
      url={url}
      className="size-10 shrink-0 rounded-md object-cover"
      fallback={
        <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-muted">
          <MapPinIcon className="size-4 text-muted-foreground" aria-hidden />
        </span>
      }
    />
  )
}
