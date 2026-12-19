import { beforeEach, describe, expect, it, vi } from "vitest"

// A server function only runs inside the real server, so here it calls its
// handler straight through its input check.
vi.mock("@tanstack/react-start", async (importOriginal) => {
  type Handler = (ctx: { data: unknown; context: unknown }) => unknown
  const builder = (parse: (value: unknown) => unknown = (value) => value) => ({
    inputValidator: (schema: { parse: (value: unknown) => unknown }) => builder((value) => schema.parse(value)),
    middleware: () => builder(parse),
    handler:
      (fn: Handler) =>
      async (ctx: { data?: unknown } = {}) =>
        fn({ data: parse(ctx.data), context: { user: { id: "anna" } } }),
  })
  return { ...(await importOriginal<typeof import("@tanstack/react-start")>()), createServerFn: () => builder() }
})
vi.mock("@/server/guards", () => ({ userGet: {}, userPost: {} }))
vi.mock("@/server/travel/saved-places", () => ({ addSavedPlaceToTrip: vi.fn(), addGoAgainToTrip: vi.fn() }))

import { addGoAgain, addSavedPlace } from "@/lib/api/travel/saved-places"
import { MAX_TRIP_DAYS } from "@/lib/travel/rules"
import { addGoAgainToTrip, addSavedPlaceToTrip } from "@/server/travel/saved-places"

const TRIP = "35c9d5c5-0039-4e89-b3d5-5ec57f5b6e64"
const PLACE = "0b0e9a52-6b1c-4c58-9a0e-3f2f4a6f7c11"

beforeEach(() => vi.clearAllMocks())

// The check stopped at Day 60 after trips went up to 365 days (19 Dec 2026).
describe("adding a place to a trip's day", () => {
  it.each([
    ["a saved place", addSavedPlace, addSavedPlaceToTrip],
    ["a Go again place", addGoAgain, addGoAgainToTrip],
  ])("takes %s on any day a trip can have, and no later one", async (_name, add, saved) => {
    await add(TRIP, PLACE, MAX_TRIP_DAYS)
    expect(saved).toHaveBeenCalledWith("anna", expect.objectContaining({ tripId: TRIP, day: MAX_TRIP_DAYS }))
    await expect(add(TRIP, PLACE, MAX_TRIP_DAYS + 1)).rejects.toThrow()
    expect(saved).toHaveBeenCalledTimes(1)
  })
})
