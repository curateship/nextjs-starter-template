import { PersonRow } from "@/components/directory-people/public/person-cards"
import { PinMap } from "@/components/directory/public/pin-map"
import { Card, CardContent } from "@/components/ui/card"
import { ScrollArea } from "@/components/ui/scroll-area"
import type { PeopleMap as PeopleMapData } from "@/lib/api/directory-people/public"
import { peopleMapCapNotice, peopleMarkerIcon, peopleWithNoPlace } from "@/lib/directory-people/people-map"

/**
 * The People page's people on a map (task people/01, Part 27): one pin per
 * place, with a number on it when several people share the place, and their
 * names and photos behind it. The map itself is `PinMap`, which the
 * directory's, the Events page's and Real estate's maps share.
 */
export function PeopleMap({ map, noMatchText }: { map: PeopleMapData; noMatchText: string }) {
  const missing = peopleWithNoPlace(map.unplaced)
  return (
    <div className="flex flex-col gap-2 md:gap-3">
      <PinMap
        apiKey={map.apiKey}
        pins={map.pins}
        notice={peopleMapCapNotice(map.shown, map.total)}
        emptyText={
          map.unplaced ? "None of these people have a place on the map. Switch back to the cards to see them." : noMatchText
        }
        failedText="The map could not be loaded. Switch back to the cards, or try again in a moment."
        regionLabel="Map of people"
        groupLabel="Places on this map"
        pinLabel={(pin) => (pin.people.length === 1 ? `${pin.people[0]!.name} at ${pin.title}` : `${pin.people.length} people at ${pin.title}`)}
        pinIcon={(pin) => peopleMarkerIcon(pin.people.length)}
        renderCard={(pin) => (
          <Card className="gap-0 py-0">
            <p className="py-3 pr-12 pl-4 text-sm font-semibold wrap-anywhere">{pin.title}</p>
            <ScrollArea viewportClassName="max-h-56">
              <CardContent className="grid gap-3 pb-4">
                {pin.people.map((person) => (
                  <PersonRow key={person.id} person={person} showRole showPlace={false} />
                ))}
              </CardContent>
            </ScrollArea>
          </Card>
        )}
      />
      {missing && map.pins.length ? <p className="text-sm text-muted-foreground">{missing}</p> : null}
    </div>
  )
}
