import { PinMap } from "@/components/directory/public/pin-map"
import { RealEstateCard } from "@/components/real-estate/public/real-estate-cards"
import type { RealEstateMap as RealEstateMapData } from "@/lib/api/real-estate/public"
import { approximateMarkerIcon, priceMarkerIcon, realEstateMapCapNotice } from "@/lib/real-estate/real-estate-map"

/**
 * The Real estate page's properties as price markers (task real-estate/01,
 * Part 17): the same properties as the cards, with the same card behind each
 * marker. The map itself is `PinMap`, which the directory's and the Events
 * page's maps share.
 *
 * A property whose poster hid the exact address is a circle on a spot near
 * its door (Part 19), and its card says the street with no number.
 */
export function RealEstateMap({ map, noMatchText }: { map: RealEstateMapData; noMatchText: string }) {
  const missing =
    map.unplaced === 0
      ? null
      : map.unplaced === 1
        ? "1 property has no place on the map yet, so it is not shown here."
        : `${map.unplaced} properties have no place on the map yet, so they are not shown here.`
  return (
    <div className="flex flex-col gap-2 md:gap-3">
      <PinMap
        apiKey={map.apiKey}
        pins={map.pins}
        notice={realEstateMapCapNotice(map.pins.length, map.total)}
        emptyText={
          map.unplaced
            ? "None of these properties have a place on the map yet. Switch back to the cards to see them."
            : noMatchText
        }
        failedText="The map could not be loaded. Switch back to the cards, or try again in a moment."
        regionLabel="Map of properties"
        groupLabel="Properties on this map"
        pinLabel={(pin) =>
          pin.approximate ? `${pin.title}, ${pin.label}, somewhere in this circle` : `${pin.title}, ${pin.label}`
        }
        pinIcon={(pin) => (pin.approximate ? approximateMarkerIcon(pin.label) : priceMarkerIcon(pin.label))}
        renderCard={(pin) => <RealEstateCard property={pin.card} closeRoom compare />}
      />
      {missing && map.pins.length ? <p className="text-sm text-muted-foreground">{missing}</p> : null}
    </div>
  )
}
