// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { loadYourPlaces } from "@/lib/api/travel/saved-places"
import { loadTrip } from "@/lib/api/travel/trips"

/**
 * What the trip page reads after a change (the performance audit of 31 Dec
 * 2026): the trip alone, with his places kept from the last read, unless the
 * change may have changed them.
 */

vi.mock("@/lib/api/travel/trips", () => ({ loadTrip: vi.fn() }))
vi.mock("@/lib/api/travel/saved-places", () => ({ loadYourPlaces: vi.fn() }))

const page = (id: string, name = "Tokyo") => ({ trip: { id, name }, activities: [] })
const places = (title: string) => ({ saved: [{ id: title, title }], past: [] })

/** The file afresh, since what it keeps outlives a test. */
async function open() {
  vi.resetModules()
  return import("@/components/travel/use-caught-up")
}

beforeEach(() => {
  vi.mocked(loadTrip).mockImplementation(async (tripId: string) => page(tripId) as never)
  vi.mocked(loadYourPlaces).mockResolvedValue(places("Cafe") as never)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})

describe("reading the open trip", () => {
  it("reads the trip and his places on opening, and the trip alone after a change to it", async () => {
    const { readOpenTrip } = await open()
    const first = await readOpenTrip("a")
    expect(loadYourPlaces).toHaveBeenCalledTimes(1)
    vi.mocked(loadTrip).mockResolvedValue(page("a", "Renamed") as never)
    const after = await readOpenTrip("a", { tripOnly: true })
    expect(after.page.trip.name).toBe("Renamed")
    // The same places as before, and not read again.
    expect(after.yours).toBe(first.yours)
    expect(loadYourPlaces).toHaveBeenCalledTimes(1)
    expect(loadTrip).toHaveBeenCalledTimes(2)
  })

  it("reads his places again once a change may have changed them, and only that once", async () => {
    const { readOpenTrip, placesMayHaveChanged } = await open()
    await readOpenTrip("a")
    vi.mocked(loadYourPlaces).mockResolvedValue(places("Cafe and bar") as never)
    placesMayHaveChanged()
    expect((await readOpenTrip("a", { tripOnly: true })).yours?.saved[0].title).toBe("Cafe and bar")
    expect(loadYourPlaces).toHaveBeenCalledTimes(2)
    expect((await readOpenTrip("a", { tripOnly: true })).yours?.saved[0].title).toBe("Cafe and bar")
    expect(loadYourPlaces).toHaveBeenCalledTimes(2)
  })

  it("reads his places for a change saved while they were already being read again", async () => {
    const { readOpenTrip, placesMayHaveChanged } = await open()
    await readOpenTrip("a")
    placesMayHaveChanged()
    let answer = (_: never) => {}
    vi.mocked(loadYourPlaces).mockReturnValueOnce(new Promise((resolve) => (answer = resolve)) as never)
    const slow = readOpenTrip("a", { tripOnly: true })
    vi.mocked(loadYourPlaces).mockResolvedValue(places("Cafe and bar") as never)
    // A change to a card is saved before that read is back. The old places must not go beside the trip.
    expect((await readOpenTrip("a", { tripOnly: true })).yours?.saved[0].title).toBe("Cafe and bar")
    answer(places("Cafe and bar") as never)
    await slow
    // Both are back, so the next read takes the trip alone again.
    await readOpenTrip("a", { tripOnly: true })
    expect(loadYourPlaces).toHaveBeenCalledTimes(3)
  })

  it("never puts one trip's places beside another trip", async () => {
    const { readOpenTrip } = await open()
    await readOpenTrip("a")
    await readOpenTrip("b", { tripOnly: true })
    expect(vi.mocked(loadYourPlaces).mock.calls.map(([tripId]) => tripId)).toEqual(["a", "b"])
  })

  it("tries his places again after a read that couldn't get them", async () => {
    const { readOpenTrip } = await open()
    vi.mocked(loadYourPlaces).mockRejectedValueOnce(new Error("no signal"))
    expect((await readOpenTrip("a")).yours).toBeNull()
    expect((await readOpenTrip("a", { tripOnly: true })).yours?.saved[0].title).toBe("Cafe")
  })

  it("puts the newest places beside the trip when they were read again meanwhile", async () => {
    const { readOpenTrip } = await open()
    await readOpenTrip("a")
    let answer = (_: never) => {}
    vi.mocked(loadTrip).mockReturnValueOnce(new Promise((resolve) => (answer = resolve)) as never)
    const slow = readOpenTrip("a", { tripOnly: true })
    vi.mocked(loadYourPlaces).mockResolvedValue(places("Newer") as never)
    // Coming back to the page reads both.
    await readOpenTrip("a")
    answer(page("a") as never)
    expect((await slow).yours?.saved[0].title).toBe("Newer")
  })

  it("keeps nothing on the server, where every account would share it", async () => {
    vi.stubGlobal("window", undefined)
    const { readOpenTrip } = await open()
    await readOpenTrip("a")
    await readOpenTrip("a", { tripOnly: true })
    expect(loadYourPlaces).toHaveBeenCalledTimes(2)
  })
})
