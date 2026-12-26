import { describe, expect, it } from "vitest"

import { festivalSchedule, readFestivalScheduleSearch } from "@/lib/events/festival-schedule"

/** The two filters over a festival's schedule (task events/38, Part 5). */

const music = { name: "Live music", slug: "live-music" }
const food = { name: "Food", slug: "food" }
const show = (title: string, startDate: string, placeSlug: string, ...categories: { name: string; slug: string }[]) => ({
  title,
  startDate,
  categories,
  placeSlug,
  placeName: placeSlug === "the-rex" ? "The Rex" : placeSlug ? "Bar Two" : "",
})
const events = [
  show("Jazz", "2026-07-03", "the-rex", music),
  show("Oysters", "2026-07-03", "bar-two", food),
  show("Brunch", "2026-07-04", "the-rex", food, music),
  show("Parade", "2026-07-05", ""),
]
const titles = (search: { category?: string; place?: string }) =>
  festivalSchedule(events, search).days.map((day) => [day.date, day.events.map((event) => event.title)])

describe("a festival's schedule", () => {
  it("puts each day's events under that day", () => {
    expect(titles({})).toEqual([
      ["2026-07-03", ["Jazz", "Oysters"]],
      ["2026-07-04", ["Brunch"]],
      ["2026-07-05", ["Parade"]],
    ])
  })

  it("narrows by category, by place and by both, and drops an empty day", () => {
    expect(titles({ category: "live-music" })).toEqual([
      ["2026-07-03", ["Jazz"]],
      ["2026-07-04", ["Brunch"]],
    ])
    expect(titles({ place: "bar-two" })).toEqual([["2026-07-03", ["Oysters"]]])
    expect(titles({ category: "live-music", place: "bar-two" })).toEqual([])
  })

  it("counts each choice as what picking it would show, under the other filter", () => {
    const all = festivalSchedule(events, {})
    expect(all.categories).toEqual([
      { ...food, count: 2 },
      { ...music, count: 2 },
    ])
    expect(all.places).toEqual([
      { slug: "bar-two", name: "Bar Two", count: 1 },
      { slug: "the-rex", name: "The Rex", count: 2 },
    ])
    const atBarTwo = festivalSchedule(events, { place: "bar-two" })
    expect(atBarTwo.categories).toEqual([{ ...food, count: 1 }])
    expect([atBarTwo.allCategories, atBarTwo.allPlaces]).toEqual([1, 4])
  })

  it("ignores a name this festival does not have, and offers no menu of one", () => {
    expect(titles({ category: "comedy", place: "nowhere" })).toEqual(titles({}))
    const one = festivalSchedule([events[0]!, events[3]!], { place: "the-rex" })
    expect([one.places, one.categories, one.place]).toEqual([[], [], undefined])
    expect(one.days).toHaveLength(2)
  })
})

it("reads only real addresses out of the link", () => {
  expect(readFestivalScheduleSearch({ category: "live-music", place: "Not A Slug!", other: 1 })).toEqual({
    category: "live-music",
    place: undefined,
  })
  expect(readFestivalScheduleSearch({ category: ["x"], place: "a".repeat(200) })).toEqual({
    category: undefined,
    place: undefined,
  })
})
