import * as React from "react"
import { ImagesIcon, ListIcon, MapIcon } from "lucide-react"

import {
  DashboardToolbarButton,
  dashboardToolbarButtonActiveClassName,
  dashboardToolbarButtonGroupClassName,
  dashboardToolbarButtonGroupItemClassName,
} from "@/components/shared/dashboard-toolbar"
import { GoogleMap, type MapPin } from "@/components/travel/google-map"
import { holdMark } from "@/components/travel/hold-rows"
import { ActivityTypeIcon } from "@/components/travel/type-icon"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import type { ActivityType } from "@/lib/api/travel/types"
import { cityOf } from "@/lib/travel/city"
import { typePinColor } from "@/lib/travel/day-colors"
import { placeFacts, type PlaceRow } from "@/lib/travel/trips-lists"
import { PLACE_VIEWS, type PlaceView } from "@/lib/travel/trips-search"
import { cn } from "@/lib/utils"

const VIEWS: Record<PlaceView, { name: string; label: string; icon: React.ReactNode }> = {
  list: { name: "List", label: "Show as a list", icon: <ListIcon className="size-4" /> },
  pictures: { name: "Pictures", label: "Show as pictures", icon: <ImagesIcon className="size-4" /> },
  map: { name: "Map", label: "Show on a map", icon: <MapIcon className="size-4" /> },
}

/**
 * Places' List, Pictures and Map switch (Travel features 5, part 2), drawn as the Admin
 * dashboard's Media tab draws its List and Gallery pair: one control with the
 * header's light grey line round it, the one showing solid.
 */
export function PlaceViewSwitch<View extends PlaceView>({
  value,
  views = PLACE_VIEWS as readonly PlaceView[] as readonly View[],
  onChange,
}: {
  value: View
  /** Left out, every one. A trip's own lists have no Map here, since the trip has a Map tab. */
  views?: readonly View[]
  onChange: (next: View) => void
}) {
  return (
    <div className={cn(dashboardToolbarButtonGroupClassName, "border-zinc-200/60 bg-background dark:border-zinc-700/60")}>
      {views.map((view) => (
        <Tooltip key={view}>
          <TooltipTrigger asChild>
            <DashboardToolbarButton
              type="button"
              variant={value === view ? "default" : "ghost"}
              className={cn(dashboardToolbarButtonGroupItemClassName, value === view && dashboardToolbarButtonActiveClassName)}
              onClick={() => onChange(view)}
              aria-label={VIEWS[view].label}
              aria-pressed={value === view}
            >
              {VIEWS[view].icon}
            </DashboardToolbarButton>
          </TooltipTrigger>
          <TooltipContent>{VIEWS[view].name}</TooltipContent>
        </Tooltip>
      ))}
    </div>
  )
}

/**
 * Places on a map (Travel features 5, part 2): the rows the list would show,
 * with the same tab, search and Type filter, as pins in their type's colour. Clicking a pin opens
 * the place on the right, as clicking its row does. Places with no map
 * position are listed under the map so none is lost, as on a trip's Map tab.
 * Google Maps loads only while this view is showing, and a search with no
 * match keeps the map, since drawing it again is a paid load (Travel polish 6,
 * part 1).
 */
export function PlacesMap({
  rows,
  types,
  openId,
  empty,
  narrowed,
  onPick,
  onRightClick,
}: {
  rows: readonly PlaceRow[]
  types: readonly ActivityType[]
  openId: string | undefined
  /** The list's loading, failed or empty line, shown in place of the map. */
  empty: React.ReactNode
  /** The tab has places and the search or filter hides them all: the line goes over the map, which stays. */
  narrowed: boolean
  onPick: (id: string) => void
  /** Opens the place's own menu from the list under the map, as its row in the list does (Travel trips 4, part 19). */
  onRightClick: (at: { id: string; x: number; y: number }) => void
}) {
  if (empty && !narrowed) return <div className="p-3 text-sm text-muted-foreground">{empty}</div>

  const pins: MapPin[] = []
  const unplaced: PlaceRow[] = []
  for (const row of rows) {
    const { title, place, typeId } = placeFacts(row)
    if (typeof place?.lat === "number" && typeof place.lng === "number") {
      pins.push({ id: row.id, lat: place.lat, lng: place.lng, title: place.address ? `${title}, ${place.address}` : title, color: typePinColor(types.find((type) => type.id === typeId)) })
    } else {
      unplaced.push(row)
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 p-3">
      {empty ? <div className="shrink-0 text-sm text-muted-foreground">{empty}</div> : null}
      <GoogleMap
        className="min-h-64 flex-1"
        pins={pins}
        openId={openId}
        onPick={onPick}
        emptyText={empty ? "" : "None of these places has an address from Google yet."}
      />
      {unplaced.length ? (
        <div className="grid shrink-0 gap-1">
          <p className="text-xs font-medium text-muted-foreground">Not on the map, with no address picked from Google</p>
          <ScrollArea viewportClassName="max-h-40">
            <ul className="grid gap-0.5">
              {unplaced.map((row) => {
                const facts = placeFacts(row)
                const { title, typeId } = facts
                const city = cityOf(facts)
                const type = typeId ? (types.find((each) => each.id === typeId) ?? null) : null
                return (
                  <li key={row.id}>
                    <button
                      type="button"
                      {...holdMark(row.id)}
                      onClick={() => onPick(row.id)}
                      onContextMenu={(event) => {
                        event.preventDefault()
                        onRightClick({ id: row.id, x: event.clientX, y: event.clientY })
                      }}
                      className={cn(
                        "flex w-full min-w-0 items-center gap-2 rounded px-1 py-0.5 text-left text-sm hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                        row.id === openId && "bg-accent"
                      )}
                    >
                      <ActivityTypeIcon type={type} />
                      <span className="min-w-0 flex-1 truncate">{title}</span>
                      {city ? <span className="max-w-1/2 shrink-0 truncate text-xs text-muted-foreground">{city.name}</span> : null}
                    </button>
                  </li>
                )
              })}
            </ul>
          </ScrollArea>
        </div>
      ) : null}
    </div>
  )
}
