import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import { XIcon } from "lucide-react"

import { DashboardTabs } from "@/components/shared/dashboard-tabs"
import { WidgetHeadingActions } from "@/components/shared/widgets/widget-card"
import { NOT_RATED, StarRow } from "@/components/travel/stars"
import { GoogleMap } from "@/components/travel/google-map"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { ScrollArea } from "@/components/ui/scroll-area"
import { loadPins, loadVisited, type BeforePin, type TripPin, type VisitedPin } from "@/lib/api/travel/trip-admin"
import { useLoad } from "@/lib/hooks/use-load"
import { useRememberedChoice } from "@/lib/remembered-choice"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { TRIPS_MAP_PINS_KEY } from "@/lib/travel/panel-keys"
import { BEFORE_TRAVEL } from "@/lib/travel/trips-lists"
import { sectionSearch } from "@/lib/travel/trips-search"

type Been = VisitedPin | BeforePin

const beenId = (pin: Been) => ("savedPlaceId" in pin ? pin.savedPlaceId : pin.activityId)
const beenWhere = (pin: Been) => ("savedPlaceId" in pin ? BEFORE_TRAVEL : pin.tripName)

const MAP_PINS = ["destinations", "visited"] as const

/**
 * Overview's Map widget, the map above the Trips table until 12 Nov 2026.
 * Destinations (task part 40) pins each trip's destination, and a click
 * shows a small card with the trip and Open trip (Travel trips 4, part 14). Places I've been (Travel features 3, part 12; Tyler, 5 Nov
 * 2026: "Small card on the map") pins every activity marked Done, and a click
 * shows a small card with the place, its trip and its stars, and a way to
 * open the trip, and makes that pin bigger (Travel polish 6, part 29). A saved
 * place ticked Been here has a pin too; its card says Before Travel and opens
 * it in Places (Travel features 7, part 4). The switch sits in the widget's heading and is remembered
 * in this browser. Google Maps loads only while the widget is on Overview.
 */
export function TripsMap() {
  const navigate = useNavigate()
  const [which, setWhich] = useRememberedChoice(TRIPS_MAP_PINS_KEY, "destinations", MAP_PINS)
  const [picked, setPicked] = React.useState<string | null>(null)
  // Both start from the pins of the last visit and read again behind them (Travel polish 7, part 14).
  const pins = useLoad<TripPin[]>(loadPins, getTravelErrorMessage, { remember: "trips-map-pins" })
  // Been is read only while its tab shows. Until then the read is left unanswered: an answer of nothing would take
  // the place of the pins kept from last time.
  const visited = useLoad<Been[]>(() => (which === "visited" ? loadVisited() : new Promise<never>(() => {})), getTravelErrorMessage, {
    keys: [which],
    remember: "trips-map-visited",
  })
  const read = which === "visited" ? visited : pins
  const onTrip = which === "destinations" ? pins.data?.find((pin) => pin.tripId === picked) : undefined
  const shownPin = which === "visited" ? visited.data?.find((pin) => beenId(pin) === picked) : undefined
  return (
    <section
      aria-label={which === "visited" ? "Places visited" : "Trip destinations"}
      className="relative flex min-h-48 flex-1 flex-col @3xl:min-h-0"
    >
      <WidgetHeadingActions>
        {/* Pills or underlined, as Settings → Styling → Dashboard tabs says. `my-0` keeps an underlined row inside the heading. */}
        <DashboardTabs
          className="my-0"
          value={which}
          onValueChange={(next) => {
            setPicked(null)
            setWhich(next as (typeof MAP_PINS)[number])
          }}
          tabs={[
            { value: "destinations", label: "Destinations" },
            { value: "visited", label: "Been" },
          ]}
        />
      </WidgetHeadingActions>
      {/* A failed read says so with Try again on both tabs, never "nothing here" (Travel polish part 2), over the
          pins of the last visit when there are any. */}
      {read.error ? (
        <ErrorRow message={read.error} onRetry={read.retry} className={read.data ? "p-3" : "min-h-48 flex-1 content-center @3xl:min-h-0"} />
      ) : null}
      {!read.data ? (
        read.error ? null : (
          <LoadingRow label={which === "visited" ? "Loading the places you've been…" : "Loading your destinations…"} className="min-h-48 flex-1 justify-center @3xl:min-h-0" />
        )
      ) : which === "visited" ? (
        <GoogleMap
          className="min-h-48 flex-1 @3xl:min-h-0"
          pins={(visited.data ?? []).map((pin) => ({ id: beenId(pin), lat: pin.lat, lng: pin.lng, title: `${pin.title}, ${beenWhere(pin)}` }))}
          openId={shownPin && beenId(shownPin)}
          emptyText="No activity with a place is marked Done yet, and no saved place is ticked Been here."
          onPick={setPicked}
        />
      ) : (
        <GoogleMap
          className="min-h-48 flex-1 @3xl:min-h-0"
          pins={(pins.data ?? []).map((pin) => ({ id: pin.tripId, lat: pin.lat, lng: pin.lng, title: `${pin.name}, ${pin.destination}` }))}
          openId={onTrip?.tripId}
          emptyText="No trip has a destination yet."
          onPick={setPicked}
        />
      )}
      {onTrip ? (
        <PinCard
          title={onTrip.name}
          line={onTrip.destination}
          button="Open trip"
          onOpen={() => void navigate({ to: "/trips/$tripId", params: { tripId: onTrip.tripId } })}
          onClose={() => setPicked(null)}
        />
      ) : shownPin ? (
        <PinCard
          title={shownPin.title}
          line={beenWhere(shownPin)}
          button={"savedPlaceId" in shownPin ? "Open in Places" : "Open trip"}
          onOpen={() =>
            void ("savedPlaceId" in shownPin
              ? navigate({ to: "/trips", search: sectionSearch("places", { open: shownPin.savedPlaceId }) })
              : navigate({ to: "/trips/$tripId", params: { tripId: shownPin.tripId }, search: { open: shownPin.activityId } }))
          }
          onClose={() => setPicked(null)}
        >
          {"savedPlaceId" in shownPin ? null : shownPin.rating ? (
            <StarRow rating={shownPin.rating} />
          ) : (
            <span className="text-xs text-muted-foreground">{NOT_RATED}</span>
          )}
        </PinCard>
      ) : null}
    </section>
  )
}

/** The small card over the map about the pin clicked. It scrolls on a widget dragged shorter than it is. */
function PinCard({
  title,
  line,
  button,
  onOpen,
  onClose,
  children,
}: {
  title: string
  line: string
  button: string
  onOpen: () => void
  onClose: () => void
  children?: React.ReactNode
}) {
  return (
    <Card size="sm" className="absolute bottom-2 left-2 max-h-[calc(100%-1rem)] w-64 max-w-[calc(100%-1rem)]">
      <ScrollArea className="flex min-h-0 flex-col" viewportClassName="h-auto min-h-0">
        <CardContent className="grid gap-1">
          <div className="flex min-w-0 items-start justify-between gap-2">
            <span className="min-w-0 truncate font-medium">{title}</span>
            <Button type="button" variant="ghost" size="icon-xs" aria-label="Close" onClick={onClose}>
              <XIcon className="size-3.5" />
            </Button>
          </div>
          <span className="truncate text-sm text-muted-foreground">{line}</span>
          {children}
          <Button type="button" variant="outline" size="sm" className="mt-1 justify-self-start" onClick={onOpen}>
            {button}
          </Button>
        </CardContent>
      </ScrollArea>
    </Card>
  )
}
