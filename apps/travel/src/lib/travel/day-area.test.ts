import { describe, expect, it } from "vitest"

import { areasOf, spotsByDay } from "@/lib/travel/day-area"

const TOKYO = { lat: 35.68, lng: 139.76 }
const ASAKUSA = { lat: 35.71, lng: 139.8 }
const KYOTO = { lat: 35.01, lng: 135.77 }

const card = (id: string, day: number | null, patch: object = {}) => ({
  id, day, position: 0, startTime: null, durationMinutes: null, nights: null as number | null, place: null as { lat?: number | null; lng?: number | null } | null, ...patch,
})
const spot = (place: { lat: number; lng: number }) => ({ latitude: place.lat, longitude: place.lng })

describe("where each day's weather is for (Travel features 6, part 12)", () => {
  it("uses the stay covering that night, then the day's first card on the map, then nothing", () => {
    const cards = [
      card("hotel", 1, { nights: 2, place: TOKYO }),
      // Sleeping in Tokyo on Day 2, whatever the day's cards say.
      card("temple", 2, { place: KYOTO }),
      card("unplaced", 3, { startTime: "08:00" }),
      card("later", 3, { startTime: "15:00", place: ASAKUSA }),
      card("earlier", 3, { startTime: "10:00", place: KYOTO }),
      card("idea", null, { place: KYOTO }),
    ]
    expect(spotsByDay(4, cards)).toEqual([spot(TOKYO), spot(TOKYO), spot(KYOTO), null])
  })

  it("passes over a stay with no place on the map", () => {
    const cards = [card("typed", 1, { nights: 1, place: { lat: null, lng: null } }), card("temple", 1, { place: KYOTO })]
    expect(spotsByDay(1, cards)).toEqual([spot(KYOTO)])
  })

  it("puts days near each other in one area, with the destination's first", () => {
    const { areas, areaOfDay } = areasOf([spot(ASAKUSA), spot(KYOTO), null, spot(KYOTO)], spot(TOKYO))
    expect(areas).toEqual([spot(TOKYO), spot(KYOTO)])
    expect(areaOfDay).toEqual([0, 1, 0, 1])
    expect(areasOf([null, spot(KYOTO)], null).areaOfDay).toEqual([null, 0])
  })
})
