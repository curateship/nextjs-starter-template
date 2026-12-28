import { describe, expect, it } from "vitest"

import { filterActivities, filterCount, OTHER_TYPES, readTripSearch } from "@/lib/travel/trip-search"
import { describeTripView, keptTripFilters } from "@/lib/travel/trip-views"

const card = (id: string, patch: Record<string, unknown> = {}) => ({
  id,
  typeId: null,
  title: id,
  place: null as { name: string; address: string; placeId?: string | null } | null,
  done: false,
  startTime: null as string | null,
  dayPart: null as "morning" | "afternoon" | "evening" | "night" | null,
  costCents: null as number | null,
  mustDo: false, locked: false, overlapOk: null,
  ...patch,
})

const cards = [
  card("breakfast", { startTime: "08:30", costCents: 1200, done: true }),
  card("temple", { dayPart: "morning", place: { name: "Senso-ji", address: "2-3-1 Asakusa", placeId: "ChIJ" } }),
  card("dinner", { startTime: "19:00", mustDo: true }),
  card("typed", { place: { name: "Somewhere", address: "Somewhere", placeId: null } }),
]
const ids = (search: Parameters<typeof filterActivities>[1]) => filterActivities(cards, search).map((item) => item.id)

describe("more filters (More Travel features part 11)", () => {
  it("filters by done, part of the day (timed cards by their hour), no place, cost and must do", () => {
    expect(ids({ done: "done" })).toEqual(["breakfast"])
    expect(ids({ done: "todo" })).toEqual(["temple", "dinner", "typed"])
    expect(ids({ part: "morning" })).toEqual(["breakfast", "temple"])
    expect(ids({ part: "evening" })).toEqual(["dinner"])
    expect(ids({ place: "none" })).toEqual(["breakfast", "dinner"])
    expect(ids({ cost: "yes" })).toEqual(["breakfast"])
    expect(ids({ cost: "no" })).toEqual(["temple", "dinner", "typed"])
    expect(ids({ must: "yes" })).toEqual(["dinner"])
    expect(ids({ done: "todo", part: "morning" })).toEqual(["temple"])
  })

  it("reads only known values from the address, and counts each filter set", () => {
    const search = readTripSearch({ done: "todo", part: "night", place: "none", cost: "maybe", must: "yes", view: "list", q: "x" })
    expect(search).toEqual({ done: "todo", part: "night", place: "none", must: "yes", view: "list", q: "x" })
    expect(filterCount(search)).toBe(4)
    expect(readTripSearch({ part: "dawn", must: "no" })).toEqual({})
  })

  it("keeps every filter in a saved view, and says what it shows", () => {
    const kept = keptTripFilters({ type: "t1", done: "done", part: "evening", place: "none", cost: "no", must: "yes", q: " ramen ", junk: "x" })
    expect(kept).toEqual({ type: "t1", done: "done", part: "evening", place: "none", cost: "no", must: "yes", q: "ramen" })
    expect(describeTripView(kept, { type: "Food" })).toBe('Food · Done · Evening · No place yet · No cost · Must do · "ramen"')
  })
})

describe("Other or no type (Travel features 6, part 14)", () => {
  it("is every card the Budget block counts under Other: no type, a removed one, or the person's Other", () => {
    const types = [
      { id: "food", builtin: "food" },
      { id: "mine", builtin: null },
      { id: "misc", builtin: "other" },
    ]
    const typed = [card("a", { typeId: "food" }), card("b", { typeId: "misc" }), card("c"), card("d", { typeId: "gone" }), card("e", { typeId: "mine" })]
    expect(filterActivities(typed, { type: OTHER_TYPES }, types).map((item) => item.id)).toEqual(["b", "c", "d"])
    expect(describeTripView(keptTripFilters({ type: OTHER_TYPES, cost: "yes" }), {})).toBe("Other or no type · Has a cost")
  })
})

it("reads, counts and describes Empty days, on the Board and the List alone (Travel features 8, part 8)", () => {
  const search = readTripSearch({ empty: "hide", done: "todo" })
  expect(search.empty).toBe("hide")
  expect(readTripSearch({ empty: "yes" }).empty).toBeUndefined()
  expect([filterCount(search, "board"), filterCount(search, "list"), filterCount(search, "calendar"), filterCount(search)]).toEqual([2, 2, 1, 1])
  expect(describeTripView(keptTripFilters({ empty: "hide" }), {})).toBe("Empty days hidden")
})
