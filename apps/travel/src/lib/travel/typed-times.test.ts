import { describe, expect, it } from "vitest"

import { parseClock, readName } from "@/lib/travel/typed-times"

/** Travel features 9, parts 36, 38 and 47. */

const hours = { start: 8 * 60, end: 20 * 60 }
const read = (text: string, more: { dated?: boolean; kept?: { time?: boolean; repeat?: boolean } } = {}) => readName(text, { hours, dated: true, ...more })
const timeOf = (text: string) => {
  const { time } = read(text)
  return time && [time.startTime, time.durationMinutes]
}

describe("a time typed on its own", () => {
  it.each([
    ["9:15", "09:15"], ["915am", "09:15"], ["9:15 PM", "21:15"], ["9 pm", "21:00"], ["9p", "21:00"], ["21:30", "21:30"], ["1330", "13:30"],
    ["12am", "00:00"], ["12 pm", "12:00"], ["03:00", "03:00"], ["7:00 a.m.", "07:00"],
    // The one inside the day's hours, and the morning's when both are.
    ["3:00", "15:00"], ["10", "10:00"], ["8", "08:00"], ["12", "12:00"],
  ])("%s is %s", (typed, time) => expect(parseClock(typed, hours)).toBe(time))

  it.each(["", "lunch", "9:", "9:3", "25:00", "9:75", "13pm", "0am", "m", "9m"])("%s is no time", (typed) => expect(parseClock(typed, hours)).toBeNull())
})

describe("a time in the name (part 38)", () => {
  it.each(["Studio 54", "Terminal 3", "7-Eleven", "Bar 11", "24h gym", "Gate 11-13", "Route 1-3 map", "Matthew 5:3", "Pier 7am-ish"])(
    "%s is a name",
    (name) => expect(read(name)).toEqual({ title: name, time: null, repeat: null })
  )

  it.each([
    ["1pm-3pm Working on video editing", "Working on video editing", "13:00", 120],
    ["1-3pm Editing", "Editing", "13:00", 120],
    ["11-1pm Editing", "Editing", "11:00", 120],
    ["9-5pm Work", "Work", "09:00", 480],
    ["Lunch at 1pm", "Lunch", "13:00", null],
    ["Lunch, 12:30", "Lunch", "12:30", null],
    ["Dinner 7:30", "Dinner", "19:30", null],
    ["13:00-15:00 Museum", "Museum", "13:00", 120],
    ["Museum from 9:00 to 10:30", "Museum", "09:00", 90],
    ["9am – 11 Walk", "Walk", "09:00", 120],
    ["Bar 11 at 10pm-1am", "Bar 11", "22:00", 180],
    ["8:15 PM Studio 54", "Studio 54", "20:15", null],
  ])("%s", (typed, title, startTime, durationMinutes) => {
    expect(read(typed).title).toBe(title)
    expect(timeOf(typed)).toEqual([startTime, durationMinutes])
  })

  it("says which words it used, and leaves them in the name when asked", () => {
    expect(read("1pm-3pm Editing").time!.words).toBe("1pm-3pm")
    expect(read("1pm-3pm Editing", { kept: { time: true } })).toEqual({ title: "1pm-3pm Editing", time: null, repeat: null })
  })
})

describe("a repeat in the name (part 47)", () => {
  it.each([
    ["Every day 1pm-3pm Working on video editing", { kind: "daily", weekdays: [], every: 2 }],
    ["1pm-3pm Working on video editing daily", { kind: "daily", weekdays: [], every: 2 }],
    ["Weekdays 1pm Working on video editing", { kind: "weekdays", weekdays: [1, 2, 3, 4, 5], every: 2 }],
    ["Working on video editing Mondays 1pm", { kind: "weekdays", weekdays: [1], every: 2 }],
    ["Working on video editing 1pm every Monday and Thursday", { kind: "weekdays", weekdays: [1, 4], every: 2 }],
    ["every 3 days 1pm Working on video editing", { kind: "every", weekdays: [], every: 3 }],
  ])("%s", (typed, days) => {
    expect(read(typed).title).toBe("Working on video editing")
    expect(read(typed).repeat?.days).toEqual(days)
  })

  it("needs a time in the same line", () => {
    expect(read("Every Day Cafe")).toEqual({ title: "Every Day Cafe", time: null, repeat: null })
    expect(read("Monday market 1pm").repeat).toBeNull()
  })

  it("goes back in the name when asked, and the time stays read", () => {
    expect(read("Every Day Cafe 1pm", { kept: { repeat: true } })).toMatchObject({ title: "Every Day Cafe", time: { startTime: "13:00" }, repeat: null })
  })

  it("has no weekdays on a trip with no dates", () => {
    expect(read("Mondays 1pm Gym", { dated: false }).repeat).toBeNull()
    expect(read("Every day 1pm Gym", { dated: false }).repeat?.days.kind).toBe("daily")
  })
})
