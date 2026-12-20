import { describe, expect, it } from "vitest"

import { weatherRow, type TripWeather } from "@/lib/travel/weather"

const none: TripWeather = { forecast: [], typical: [], holidays: [] }

describe("the Weather line in an activity's details (task Misc 3)", () => {
  it("puts the high and low first, then a forecast's chance of rain from 30 out of 100", () => {
    const forecast = (rain: number | null) => ({ ...none, forecast: [{ day: 1, area: 0, kind: "rain" as const, high: 18, low: 9, rain, hourlyRain: [] }] })
    expect(weatherRow(forecast(70), 1)).toEqual({ kind: "rain", main: "18° / 9°", more: "70% rain" })
    expect(weatherRow(forecast(20), 1)).toEqual({ kind: "rain", main: "18° / 9°", more: null })
  })

  it("past the forecast, gives what the day is usually like, as Tyler drew it", () => {
    const typical = { ...none, typical: [{ day: 3, high: 9, low: 0, rainDays: 5 }] }
    expect(weatherRow(typical, 3)).toEqual({ kind: null, main: "9° / 0°", more: "rain 5 of 30 days" })
  })

  it("is nothing for a day with neither, even on a holiday, which has its own line", () => {
    expect(weatherRow({ ...none, holidays: [{ day: 2, name: "Culture Day" }] }, 2)).toBeNull()
  })
})
