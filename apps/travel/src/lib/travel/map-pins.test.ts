import { describe, expect, it } from "vitest"

import { pinLifts, timePin } from "@/lib/travel/map-pins"

const at = (label: string, lat: number, lng = 139.7, time = true) => ({ label, lat, lng, time })

describe("the times on a day's pins (Travel features 9, part 140)", () => {
  it("stands the later of two close together higher, and two far apart both low", () => {
    // Two at one hotel, one next door, and one 11 km away.
    const pins = [at("9:00", 35.7), at("10:30", 35.7), at("1:00", 35.7001), at("3:00", 35.8)]
    expect(pinLifts(pins, 12)).toEqual([0, 1, 2, 0])
    // Zoomed in, next door is a place of its own.
    expect(pinLifts(pins, 20)).toEqual([0, 1, 0, 0])
  })

  it("keeps a label off a numbered pin, which stays where it is", () => {
    const pins = [at("9:00", 35.7), at("2", 35.7003, 139.7, false)]
    expect(pinLifts(pins, 16)[1]).toBe(0)
    expect(pinLifts(pins, 16)[0]).toBeGreaterThan(0)
  })

  it("draws a label whose point is on the place, and a bigger one for the open card", () => {
    expect(timePin("9:00", 0)).toMatchObject({ middle: -18, path: expect.stringMatching(/^M0 0L-4 -8H/) })
    expect(timePin("9:00", 1).middle).toBe(-42)
    expect(timePin("9:00", 0, true).middle).toBe(-22)
  })
})
