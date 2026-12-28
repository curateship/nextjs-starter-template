import { describe, expect, it } from "vitest"

import { boardRows } from "@/lib/travel/day-parts"
import { dayRows, freeTimes, takenSpan, type DayHours, type Span } from "@/lib/travel/day-times"
import type { DayPart } from "@/lib/travel/rules"

const NINE_TO_TEN: DayHours = { start: 9 * 60, end: 22 * 60, step: 60, gap: 0 }
const card = (id: string, startTime: string | null, durationMinutes: number | null = 60, dayPart: DayPart | null = null) => ({
  id, day: 1, position: 0, startTime, durationMinutes, dayPart,
})

type Options = Partial<Parameters<typeof boardRows>[1]> & { folded?: DayPart[]; edges?: Span }

/** A day in short: "# Morning" for a heading, "> Afternoon 2 3h 1:00" for a folded one, "9-12" for a line, and the hours of its times. */
function draw(cards: ReturnType<typeof card>[], { folded = [], edges, hours = NINE_TO_TEN, ...rest }: Options = {}) {
  const taken = cards.flatMap((each) => takenSpan(each) ?? [])
  const rows = boardRows(dayRows(cards, freeTimes(taken, hours), { byPart: true, edges }), {
    hours, taken, isFolded: (part) => folded.includes(part), ...rest,
  })
  return rows.map((row) => {
    if (row.kind === "card") return row.card.id
    if (row.kind === "times") return row.times.map((minutes) => minutes / 60).join(" ")
    if (row.kind === "edge") return row.edge
    if (row.kind === "blocks") return row.cards.map((each) => each.id).join(" + ")
    return row.folded ? `> ${row.part} ${row.count} ${row.free / 60}h ${row.firstTime === null ? "full" : row.firstTime / 60}` : `# ${row.part}`
  })
}

describe("a day's parts (part 87)", () => {
  it("heads each part that has something, by the app's own hours", () => {
    expect(draw([card("Lunch", "12:00")])).toEqual(["# morning", "9 10 11", "# afternoon", "Lunch", "13 14 15 16", "# evening", "17 18 19 20", "# night", "21"])
  })

  it("has none for a part outside the day's hours with no cards", () => {
    const hours = { ...NINE_TO_TEN, start: 13 * 60, end: 16 * 60 }
    expect(draw([], { hours })).toEqual(["# afternoon", "13 14 15"])
    expect(draw([card("Bar", "23:00")], { hours })).toEqual(["# afternoon", "13 14 15", "# night", "Bar"])
  })

  it("keeps cards with no time and no part on top, over the first heading", () => {
    expect(draw([card("Ideas", null), card("Swim", null, 60, "evening")], { hours: { ...NINE_TO_TEN, end: 11 * 60 } })).toEqual([
      "Ideas", "# morning", "9 10", "# evening", "Swim",
    ])
  })

  it("folds to how many activities and how much is free, and a card let go there gets the first free time", () => {
    const cards = [card("Lunch", "12:00"), card("Walk", "14:00", 90), card("Nap", null, 60, "afternoon")]
    expect(draw(cards, { folded: ["afternoon"] })).toEqual(["# morning", "9 10 11", "> afternoon 3 2.5h 13", "# evening", "17 18 19 20", "# night", "21"])
    expect(draw([card("All of it", "12:00", 300)], { folded: ["afternoon"] })).toContain("> afternoon 1 0h full")
  })

  it("keeps the bars with the part they are beside", () => {
    const edges = NINE_TO_TEN
    const day = draw([], { edges })
    expect([day.slice(0, 3), day.slice(-3)]).toEqual([["# morning", "start", "9 10 11"], ["# night", "21", "end"]])
    expect(draw([], { edges, folded: ["morning", "night"] })).toEqual(["> morning 0 3h 9", "# afternoon", "12 13 14 15 16", "# evening", "17 18 19 20", "> night 0 1h 21"])
  })

  it("stays open while something is typed in it", () => {
    expect(draw([], { folded: ["morning"], keep: [600] }).slice(0, 2)).toEqual(["# morning", "9 10 11"])
  })
})
