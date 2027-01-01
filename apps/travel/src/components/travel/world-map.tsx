import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import { CheckIcon, HeartIcon, MapPinCheckIcon, PlaneTakeoffIcon, SearchIcon, XIcon } from "lucide-react"

import { PointAnchor } from "@/components/crm/point-anchor"
import { useMarkedRow } from "@/components/travel/use-marked-row"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useLoad } from "@/lib/hooks/use-load"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { COUNTRY_CODES, countryName, flagAndName, plainText, type CountryMark } from "@/lib/travel/countries"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import type { TripListRow } from "@/lib/api/travel/trips"
import { MAP_STATES, upcomingTripsTo, type BeenCountry, type MapState } from "@/lib/travel/trips-lists"
import { cn } from "@/lib/utils"

/** `scripts/world-shapes.mjs` makes these: outlines, the two places with no code, and dots for the places too small to draw. */
type WorldShapes = {
  width: number
  height: number
  shapes: Record<string, string>
  plain: string[]
  dots: Record<string, number[]>
}

const LABEL: Record<MapState, string> = { been: "Been", planned: "Planned", want: "Want to go" }
// Want to go is violet, since blue, amber and green are a trip's status (Tyler, 26 Dec 2026: not amber).
const FILL: Record<MapState, string> = { been: "fill-primary", planned: "fill-primary/45", want: "fill-violet-500" }
const SWATCH: Record<MapState, string> = { been: "bg-primary", planned: "bg-primary/45", want: "bg-violet-500" }
const PLAIN = "fill-muted-foreground/20"

type Spot = { code: string; x: number; y: number }

/**
 * Overview's World map (Travel features 8, parts 3 and 4): every country,
 * with the ones been to in the strong colour, those on upcoming trips lighter
 * (Tyler, 26 Dec 2026: "Been and planned") and the ones marked Want to go in
 * a colour of their own. It needs no Google key, and its shapes load only
 * while it is on Overview.
 *
 * Clicking a country marks it, or opens an upcoming trip there (Travel polish
 * 8, part 21). Find a country does the same from a list, for
 * the keyboard, a phone, and places a pixel wide. `onMark` is null with no
 * signal, and the map only shows.
 */
export function WorldMap({
  been,
  states,
  marks,
  trips,
  onMark,
}: {
  been: readonly BeenCountry[]
  states: ReadonlyMap<string, MapState>
  marks: readonly CountryMark[]
  trips: readonly TripListRow[]
  onMark: ((country: string, mark: CountryMark["mark"] | null) => void) | null
}) {
  const world = useLoad<WorldShapes>(() => import("@/lib/travel/world-shapes.json").then((file) => file.default), getTravelErrorMessage, {
    remember: "world-shapes",
  })
  const [hover, setHover] = React.useState<Spot | null>(null)
  const [menu, setMenu] = React.useState<(Spot & { found: boolean }) | null>(null)
  const findRef = React.useRef<HTMLButtonElement>(null)

  if (!world.data) {
    return world.error ? (
      <ErrorRow message={world.error} onRetry={world.retry} className="p-3" />
    ) : (
      <LoadingRow label="Loading the map…" className="p-3" />
    )
  }
  const { shapes, dots } = world.data
  const count = (state: MapState) =>
    state === "been" ? been.length : [...states.values()].filter((each) => each === state).length
  const named = (state: MapState) =>
    state === "been" ? been.map((country) => country.name) : [...states].filter(([, each]) => each === state).map(([code]) => countryName(code))
  // A country in an address Travel can't match, and an island nobody lives on.
  const notDrawn = been.filter((country) => !country.code).length + [...states.keys()].filter((code) => !shapes[code] && !dots[code]).length
  const places = menu ? (been.find((country) => country.code === menu.code)?.places ?? 0) : 0

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="relative min-h-48 flex-1 @3xl:min-h-0">
        <svg
          viewBox={`-6 -6 ${world.data.width + 12} ${world.data.height + 12}`}
          role="img"
          aria-label={`World map. ${MAP_STATES.map((state) => `${LABEL[state]}: ${named(state).sort().join(", ") || "none"}.`).join(" ")}`}
          className={cn("absolute inset-2 size-[calc(100%-1rem)]", onMark && "[&_[data-country]]:cursor-pointer")}
          onPointerMove={(event) => {
            // A finger has no pointing, and its tap opens the menu.
            const code = event.pointerType === "touch" ? undefined : countryUnder(event)
            if (code !== hover?.code) setHover(code ? { code, x: event.clientX, y: event.clientY } : null)
          }}
          onPointerLeave={() => setHover(null)}
          onClick={(event) => {
            const code = countryUnder(event)
            if (code && onMark) setMenu({ code, x: event.clientX, y: event.clientY, found: false })
          }}
        >
          <Countries world={world.data} states={states} />
        </svg>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 pt-1 pb-2.5 text-xs text-muted-foreground">
        {MAP_STATES.map((state) => (
          <span key={state} className="inline-flex items-center gap-1.5">
            <span aria-hidden className={cn("size-2.5 shrink-0 rounded-full", SWATCH[state])} />
            {LABEL[state]} <span className="tabular-nums">{count(state)}</span>
          </span>
        ))}
        {notDrawn ? <span>{notDrawn} not on the map</span> : null}
        {onMark ? (
          <FindCountry
            buttonRef={findRef}
            states={states}
            onPick={(code) => {
              const box = findRef.current!.getBoundingClientRect()
              setMenu({ code, x: box.left, y: box.bottom, found: true })
            }}
          />
        ) : null}
      </div>
      {hover && !menu ? (
        <Tooltip key={hover.code} open>
          <TooltipTrigger asChild>
            <PointAnchor x={hover.x} y={hover.y} />
          </TooltipTrigger>
          <TooltipContent sideOffset={8} className="pointer-events-none">
            {flagAndName(hover.code)}
            {states.has(hover.code) ? ` · ${LABEL[states.get(hover.code)!]}` : null}
          </TooltipContent>
        </Tooltip>
      ) : null}
      {menu && onMark ? (
        <CountryMenu
          key={`${menu.code}-${menu.x}-${menu.y}`}
          at={menu}
          places={places}
          trips={upcomingTripsTo(menu.code, trips)}
          mark={marks.find((each) => each.country === menu.code)?.mark}
          onMark={(mark) => onMark(menu.code, mark)}
          onClose={() => setMenu(null)}
          onClosed={() => (menu.found ? findRef.current?.focus() : undefined)}
        />
      ) : null}
    </div>
  )
}

function countryUnder(event: React.MouseEvent) {
  return event.target instanceof Element ? (event.target.closest<SVGElement>("[data-country]")?.dataset.country ?? undefined) : undefined
}

/** The countries themselves, drawn again only when one changes colour. */
const Countries = React.memo(function Countries({ world, states }: { world: WorldShapes; states: ReadonlyMap<string, MapState> }) {
  const look = (code: string) => {
    const state = states.get(code)
    return { "data-country": code, "data-state": state, className: cn(state ? FILL[state] : PLAIN, "hover:opacity-75") }
  }
  return (
    <g className="stroke-[var(--widget-body,var(--card))] [stroke-width:0.5]">
      {world.plain.map((outline) => (
        <path key={outline} d={outline} className={PLAIN} vectorEffect="non-scaling-stroke" />
      ))}
      {Object.entries(world.shapes).map(([code, outline]) => (
        <path key={code} d={outline} vectorEffect="non-scaling-stroke" {...look(code)} />
      ))}
      {Object.entries(world.dots).map(([code, [x, y]]) => (
        // Bigger once it says something, since a dot is all there is to see.
        <circle key={code} cx={x} cy={y} r={states.has(code) ? 7 : 3.5} vectorEffect="non-scaling-stroke" {...look(code)} />
      ))}
    </g>
  )
})

/** What to do with one country: open an upcoming trip there, Been, Want to go, and Clear for one marked by hand. */
function CountryMenu({
  at,
  places,
  trips,
  mark,
  onMark,
  onClose,
  onClosed,
}: {
  at: Spot
  /** How many places say Been, which nothing here can take back. */
  places: number
  /** The upcoming trips that go there, the soonest first. */
  trips: readonly TripListRow[]
  mark: CountryMark["mark"] | undefined
  onMark: (mark: CountryMark["mark"] | null) => void
  onClose: () => void
  onClosed: () => void
}) {
  const navigate = useNavigate()
  const tick = <CheckIcon className="ml-auto size-4 text-muted-foreground" aria-label="Marked" />
  return (
    // Not modal, so a click on another country moves the menu there in one go.
    <DropdownMenu open onOpenChange={(open) => (open ? undefined : onClose())} modal={false}>
      <DropdownMenuTrigger asChild>
        <PointAnchor x={at.x} y={at.y} />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="w-52"
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          onClosed()
        }}
      >
        <DropdownMenuLabel className="truncate">{flagAndName(at.code)}</DropdownMenuLabel>
        {places ? (
          <p className="px-2 pb-1.5 text-sm text-muted-foreground">
            Been, from {places} {places === 1 ? "place" : "places"}
          </p>
        ) : null}
        {trips.map((trip) => (
          <DropdownMenuItem
            key={trip.id}
            aria-label={`Open ${trip.name}`}
            onSelect={() => void navigate({ to: "/trips/$tripId", params: { tripId: trip.id } })}
          >
            <PlaneTakeoffIcon className="size-4" />
            <span className="min-w-0 truncate">{trip.name}</span>
          </DropdownMenuItem>
        ))}
        {places ? null : (
          <>
            {trips.length ? <DropdownMenuSeparator /> : null}
            <DropdownMenuItem onSelect={() => onMark("been")}>
              <MapPinCheckIcon className="size-4" />
              Been
              {mark === "been" ? tick : null}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onMark("want")}>
              <HeartIcon className="size-4" />
              Want to go
              {mark === "want" ? tick : null}
            </DropdownMenuItem>
            {mark ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => onMark(null)}>
                  <XIcon className="size-4" />
                  Clear
                </DropdownMenuItem>
              </>
            ) : null}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Every country in a list to type into; the one picked opens the same menu under the button. */
function FindCountry({
  buttonRef,
  states,
  onPick,
}: {
  buttonRef: React.RefObject<HTMLButtonElement | null>
  states: ReadonlyMap<string, MapState>
  onPick: (code: string) => void
}) {
  const [open, setOpen] = React.useState(false)
  const picked = React.useRef<string | null>(null)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button ref={buttonRef} type="button" variant="outline" size="sm" className="ml-auto">
          <SearchIcon />
          Find a country
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-64 p-0"
        // The menu opens once the list has gone, or the list closing would take the cursor from it and shut it.
        onCloseAutoFocus={(event) => {
          const code = picked.current
          picked.current = null
          if (!code) return
          event.preventDefault()
          onPick(code)
        }}
      >
        <CountryChoices
          states={states}
          onPick={(code) => {
            picked.current = code
            setOpen(false)
          }}
        />
      </PopoverContent>
    </Popover>
  )
}

/** The search box and the list, as the time zone picker has them. Enter takes the marked match. */
function CountryChoices({ states, onPick }: { states: ReadonlyMap<string, MapState>; onPick: (code: string) => void }) {
  const [search, setSearch] = React.useState("")
  const [rows] = React.useState(() =>
    COUNTRY_CODES.map((code) => ({ code, name: countryName(code) })).sort((a, b) => a.name.localeCompare(b.name))
  )
  const needle = plainText(search)
  // A name that starts with the words comes first, so "Oman" then Enter is Oman and not Romania.
  const shown = needle
    ? rows
        .filter((row) => plainText(row.name).includes(needle))
        .sort((a, b) => Number(plainText(b.name).startsWith(needle)) - Number(plainText(a.name).startsWith(needle)))
    : rows
  const { marked, searched, boxProps, listProps, rowProps } = useMarkedRow(shown.length)
  return (
    <>
      <div className="flex items-center gap-2 border-b px-3">
        <SearchIcon className="size-4 shrink-0 text-muted-foreground" />
        <input
          value={search}
          autoFocus
          onChange={(event) => {
            setSearch(event.target.value)
            searched(event.target.value)
          }}
          {...boxProps((index) => onPick(shown[index].code))}
          placeholder="Search countries"
          aria-label="Search countries"
          className="h-9 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
        />
      </div>
      {shown.length === 0 ? (
        <p className="px-3 py-6 text-center text-sm break-words text-muted-foreground">No countries match &ldquo;{search.trim()}&rdquo;.</p>
      ) : (
        <ScrollArea className="min-h-0" viewportClassName="max-h-60">
          <div {...listProps} aria-label="Countries" className="grid gap-0.5 p-1">
            {shown.map(({ code }, index) => {
              const state = states.get(code)
              return (
                <button
                  key={code}
                  type="button"
                  {...rowProps(index)}
                  aria-selected={index === marked}
                  onClick={() => onPick(code)}
                  className={cn(
                    "flex cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors",
                    index === marked && "bg-accent text-accent-foreground",
                    focusRingInset
                  )}
                >
                  <span className="min-w-0 flex-1 break-words">{flagAndName(code)}</span>
                  {state ? <span className="shrink-0 text-xs text-muted-foreground">{LABEL[state]}</span> : null}
                </button>
              )
            })}
          </div>
        </ScrollArea>
      )}
    </>
  )
}
