import { describe, expect, it } from "vitest"

import {
  festivalDatesText,
  festivalDeleteWords,
  festivalMatchesText,
  festivalParagraphs,
  festivalQuestion,
  festivalShownText,
} from "@/lib/events/festivals"

/** The words written about a festival (task events/38). */

describe("a festival's dates", () => {
  const read = (startDate: string, endDate: string) => festivalDatesText({ startDate, endDate }, "2026-07-04")

  it("reads as one day, as days of a month, and as two months", () => {
    expect(read("2026-07-03", "2026-07-03")).toBe("Jul 3")
    expect(read("2026-07-03", "2026-07-05")).toBe("Jul 3 to 5")
    expect(read("2026-07-30", "2026-08-02")).toBe("Jul 30 to Aug 2")
  })

  it("names the year only when it does not end in this one", () => {
    expect(read("2025-07-03", "2025-07-05")).toBe("Jul 3 to 5, 2025")
    expect(read("2026-12-30", "2027-01-02")).toBe("Dec 30 to Jan 2, 2027")
    expect(read("2025-12-30", "2026-01-02")).toBe("Dec 30 to Jan 2")
  })
})

it("writes its numbers in full, and as a part once the list is narrowed", () => {
  expect(festivalMatchesText(12, 12, false)).toBe("12 events")
  expect(festivalMatchesText(2, 12, true)).toBe("2 of 12 events")
  expect(festivalMatchesText(1, 1, true)).toBe("1 of 1 event")
  expect(festivalShownText(12, 12)).toBe("12")
  expect(festivalShownText(10, 12)).toBe("10 of 12 shown")
})

it("starts a paragraph at an empty line and nowhere else", () => {
  expect(festivalParagraphs("One\nstill one\n\n  \nTwo\n")).toEqual(["One\nstill one", "Two"])
  expect(festivalParagraphs("  \n\n ")).toEqual([])
})

describe("the question before events join", () => {
  const festival = { title: "Harbour Lights" }

  it("names both festivals for one event that moves", () => {
    expect(
      festivalQuestion({
        festival,
        joining: [{ title: "Jazz night" }],
        moving: [{ title: "Jazz night", from: "Winter Fest" }],
        repeats: [],
      })
    ).toEqual({
      title: "Move Jazz night to Harbour Lights?",
      words: ["Jazz night is in Winter Fest now. An event is in one festival at a time, so it leaves that one."],
      confirm: "Move it",
    })
  })

  it("groups the events that move by the festival each one leaves", () => {
    const asked = festivalQuestion({
      festival,
      joining: [{ title: "A" }, { title: "B" }, { title: "C" }, { title: "D" }],
      moving: [
        { title: "A", from: "Winter Fest" },
        { title: "B", from: "Food Week" },
        { title: "C", from: "Winter Fest" },
      ],
      repeats: [],
    })
    expect(asked.title).toBe("Add 4 events to Harbour Lights?")
    expect(asked.confirm).toBe("Add 4 events")
    expect(asked.words).toEqual([
      "A and C are in Winter Fest now. An event is in one festival at a time, so they leave that one.",
      "B is in Food Week now. An event is in one festival at a time, so it leaves that one.",
    ])
  })

  it("says why a repeating event is left out, and adds the rest", () => {
    const asked = festivalQuestion({
      festival,
      joining: [{ title: "Jazz night" }],
      moving: [],
      repeats: [{ title: "Trivia" }],
    })
    expect(asked).toMatchObject({ title: "Add Jazz night to Harbour Lights?", confirm: "Add 1 event" })
    expect(asked.words).toEqual([
      "Trivia repeats, so it is left out. Each of its dates joins by itself: open the festival and use Add an event.",
    ])
  })

  it("adds nothing when only repeating events were ticked", () => {
    expect(
      festivalQuestion({ festival, joining: [], moving: [], repeats: [{ title: "Trivia" }] })
    ).toMatchObject({ title: "Nothing was added", confirm: "Open the festival" })
  })
})

it("says what a delete takes and what it leaves", () => {
  expect(festivalDeleteWords([{ title: "Winter Fest", events: 0 }])).toBe(
    "Winter Fest goes for good, and its page stops existing."
  )
  expect(festivalDeleteWords([{ title: "Winter Fest", events: 1 }])).toContain("The event in it stays, and goes back")
  expect(
    festivalDeleteWords([
      { title: "Winter Fest", events: 3 },
      { title: "Food Week", events: 2 },
    ])
  ).toBe(
    "2 festivals go for good, and their pages stop existing. The 5 events in them stay, and go back to being listed on their own."
  )
})
