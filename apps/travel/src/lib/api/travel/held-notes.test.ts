// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from "vitest"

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
vi.mock("@/server/travel/days")
vi.mock("@/server/travel/trips")
vi.mock("@/server/travel/trip-notes")
vi.mock("@/server/travel/saved-places")

import { removeTripDays, saveTripEnd } from "@/lib/api/travel/days"
import { changeSavedPlaceList } from "@/lib/api/travel/saved-places"
import { removeNote } from "@/lib/api/travel/trip-notes"
import { binActivityList, binTripById } from "@/lib/api/travel/trips"
import { heldNote, saveNoteWords } from "@/lib/travel/held-notes"
import { removeDays, setTripEnd } from "@/server/travel/days"

const TRIP = "35c9d5c5-0039-4e89-b3d5-5ec57f5b6e64"
const ITEM = "0b0e9a52-6b1c-4c58-9a0e-3f2f4a6f7c11"

beforeEach(async () => {
  vi.mocked(removeDays).mockResolvedValue([ITEM])
  vi.mocked(setTripEnd).mockResolvedValue([ITEM])
  await saveNoteWords(`${TRIP} ${ITEM}`, "words", async () => false)
  await saveNoteWords("another", "kept", async () => false)
})

// Held words of something deleted would be sent, and refused with a message, each time the signal returns.
it.each([
  ["a trip", () => binTripById(TRIP)],
  ["activities", () => binActivityList([ITEM])],
  ["a day with its activities", () => removeTripDays(TRIP, [2], "bin")],
  ["the last days with their activities", () => saveTripEnd(TRIP, "2027-01-20", "bin")],
  ["a trip's note", () => removeNote(ITEM)],
  ["a saved place", () => changeSavedPlaceList([ITEM], "bin")],
])("deleting %s drops the words held for it, and no others (Travel polish 8, part 14)", async (_name, remove) => {
  await remove()
  expect(heldNote(`${TRIP} ${ITEM}`)).toBeUndefined()
  expect(heldNote("another")).toBe("kept")
})

it("putting a saved place back keeps them", async () => {
  await changeSavedPlaceList([ITEM], "restore")
  expect(heldNote(`${TRIP} ${ITEM}`)).toBe("words")
})
