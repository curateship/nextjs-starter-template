import { PGlite } from "@electric-sql/pglite"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { TRAVEL_ERRORS } from "@/lib/travel/errors"
import { calendarCountLine, calendarSlot } from "@/lib/travel/phone-calendar"
import type { CustomShellDb } from "@/server/db"
import type { CustomShellUser } from "@/server/schema"
import { createTestDatabase, insertUser } from "@/server/test-support"
import {
  buildTripCalendar,
  escapeText,
  foldLine,
  loadCalendarFeed,
  makeCalendarLink,
  resetCalendarLink,
} from "@/server/travel/calendar"
import { createActivity, createTrip, updateActivity, updateTrip } from "@/server/travel/trips"

const AT = new Date("2026-02-01T12:00:00Z")

function activity(overrides: Partial<Parameters<typeof buildTripCalendar>[1][number]> = {}) {
  return {
    id: "a1",
    day: 1,
    position: 0,
    title: "Senso-ji",
    typeId: null,
    startTime: "09:30",
    durationMinutes: null,
    dayPart: null,
    nights: null,
    place: null,
    deletedAt: null,
    updatedAt: AT,
    ...overrides,
  }
}

const TRIP = { id: "t1", name: "Tokyo", days: 5, startDate: "2026-03-04", timeZone: "Asia/Tokyo", timeZoneGuessed: true, repeatsOnPhone: true, phoneTypesOff: [] }

/** The lines of a calendar file with folded lines joined back up. */
function unfolded(calendar: string) {
  return calendar.replace(/\r\n /g, "").split("\r\n")
}

describe("the calendar file", () => {
  it("gives each event the link that opens the trip on its card", () => {
    const lines = unfolded(
      buildTripCalendar(TRIP, [activity(), activity({ id: "a2", startTime: null })], AT, (id) => `https://travel.test/trips/t1?open=${id}`)
    )
    expect(lines).toContain("URL:https://travel.test/trips/t1?open=a1")
    expect(lines).toContain("DESCRIPTION:https://travel.test/trips/t1?open=a1")
    // A card with no start time is still left out.
    expect(lines.join("\n")).not.toContain("open=a2")
  })

  it("puts a time after midnight on the next date (Travel features 9, part 77)", () => {
    const lines = unfolded(buildTripCalendar(TRIP, [activity({ startTime: "24:30" }), activity({ id: "a2", startTime: "00:30" })], AT))
    expect(lines.filter((line) => line.startsWith("DTSTART"))).toEqual([
      "DTSTART;TZID=Asia/Tokyo:20260305T003000",
      "DTSTART;TZID=Asia/Tokyo:20260304T003000",
    ])
  })

  it("escapes the characters the format reserves", () => {
    expect(escapeText("a\\b;c,d\ne")).toBe("a\\\\b\\;c\\,d\\ne")
  })

  it("folds lines at 75 bytes without cutting a character", () => {
    const line = `SUMMARY:${"あ".repeat(60)}`
    const folded = foldLine(line)
    const pieces = folded.split("\r\n")
    expect(pieces.length).toBeGreaterThan(1)
    for (const piece of pieces) expect(new TextEncoder().encode(piece).length).toBeLessThanOrEqual(75)
    for (const piece of pieces.slice(1)) expect(piece.startsWith(" ")).toBe(true)
    expect(folded.replace(/\r\n /g, "")).toBe(line)
    expect(foldLine("SHORT:line")).toBe("SHORT:line")
  })

  it("puts each timed activity at its day and time in the trip's time zone", () => {
    const calendar = buildTripCalendar(
      TRIP,
      [
        activity({
          durationMinutes: 90,
          place: { name: "Senso-ji", address: "2-3-1 Asakusa, Taito City", lat: null, lng: null, placeId: null },
        }),
        activity({ id: "a2", day: 3, startTime: "19:00", title: "Dinner, sushi" }),
      ],
      AT
    )
    expect(calendar.endsWith("\r\n")).toBe(true)
    expect(calendar).not.toMatch(/[^\r]\n/)
    const lines = unfolded(calendar)
    expect(lines).toContain("X-WR-CALNAME:Tokyo")
    expect(lines).toContain("DTSTART;TZID=Asia/Tokyo:20260304T093000")
    expect(lines).toContain("DURATION:PT90M")
    expect(lines).toContain("LOCATION:Senso-ji\\, 2-3-1 Asakusa\\, Taito City")
    expect(lines).toContain("DTSTART;TZID=Asia/Tokyo:20260306T190000")
    expect(lines).toContain("DURATION:PT60M")
    expect(lines).toContain("SUMMARY:Dinner\\, sushi")
    expect(lines).toContain("UID:a1@travel")
    expect(lines).toContain("DTSTAMP:20260201T120000Z")
    expect(lines.filter((line) => line === "BEGIN:VEVENT")).toHaveLength(2)
  })

  it("uses floating times when the trip has no time zone", () => {
    const lines = unfolded(buildTripCalendar({ ...TRIP, timeZone: null }, [activity()], AT))
    expect(lines).toContain("DTSTART:20260304T093000")
    expect(lines.some((line) => line.startsWith("X-WR-TIMEZONE"))).toBe(false)
  })

  it("leaves out ideas, untimed, binned and past-the-end activities", () => {
    const calendar = buildTripCalendar(
      TRIP,
      [
        activity({ id: "idea", day: null }),
        activity({ id: "untimed", startTime: null }),
        activity({ id: "binned", deletedAt: AT }),
        activity({ id: "late", day: 6 }),
      ],
      AT
    )
    expect(calendar).not.toContain("BEGIN:VEVENT")
  })

  it("says how many it shows, the same number as the events in the file (Travel polish 3, part 30)", () => {
    const all = [
      activity(),
      activity({ id: "a2", day: 5 }),
      activity({ id: "idea", day: null }),
      activity({ id: "untimed", startTime: null }),
      activity({ id: "binned", deletedAt: AT }),
      activity({ id: "past", day: 6 }),
    ]
    const count = (trip: typeof TRIP | (Omit<typeof TRIP, "startDate"> & { startDate: null })) => {
      const events = unfolded(buildTripCalendar(trip, all, AT)).filter((line) => line === "BEGIN:VEVENT").length
      expect(all.filter((each) => calendarSlot(trip, each))).toHaveLength(events)
      return events
    }
    expect(count(TRIP)).toBe(2)
    expect(count({ ...TRIP, startDate: null })).toBe(0)
    expect(calendarCountLine(4)).toBe("4 activities will show in your calendar.")
    expect(calendarCountLine(1)).toBe("1 activity will show in your calendar.")
    expect(calendarCountLine(0)).toBe("No activity has a start time yet, so the calendar will be empty.")
  })

  it("has no events for a trip with no start date", () => {
    const calendar = buildTripCalendar({ ...TRIP, startDate: null }, [activity()], AT)
    expect(calendar).toContain("BEGIN:VCALENDAR")
    expect(calendar).not.toContain("BEGIN:VEVENT")
  })
})

describe("each event's time zone (Travel features 8, part 5)", () => {
  const PARIS = { lat: 48.8566, lng: 2.3522 }
  const LONDON = { lat: 51.5074, lng: -0.1278 }
  const BRUSSELS = { lat: 50.8503, lng: 4.3517 }
  const at = (spot: { lat: number; lng: number }) => ({ name: "", address: "", placeId: null, ...spot })
  const trip = { id: "t1", name: "Two capitals", days: 5, startDate: "2027-05-04", timeZone: "Europe/Paris", timeZoneGuessed: true, repeatsOnPhone: true, phoneTypesOff: [] }
  const cards = [
    activity({ id: "hotel", startTime: "15:00", nights: 2, place: at(PARIS) }),
    activity({ id: "dinner", position: 1, startTime: "19:00" }),
    // Day 3 wakes up in Paris: the flight has no place, London's cards have theirs, and lunch follows them.
    activity({ id: "flight", day: 3, startTime: "08:00" }),
    activity({ id: "tate", day: 3, position: 1, startTime: "10:00", place: at(LONDON) }),
    activity({ id: "lunch", day: 3, position: 2, startTime: "13:00" }),
    // Nothing says where Day 5 is.
    activity({ id: "last", day: 5, startTime: "09:00" }),
  ]
  /** Each event's start line, by its card. */
  function starts(on: Parameters<typeof buildTripCalendar>[0], from = cards) {
    const lines = unfolded(buildTripCalendar(on, from, AT))
    return Object.fromEntries(
      lines.flatMap((line, index) => (line.startsWith("UID:") ? [[line.slice(4, -7), lines.slice(index).find((each) => each.startsWith("DTSTART"))]] : []))
    )
  }

  it("is its own place's, then the last place before it that day, then last night's, then the trip's", () => {
    expect(starts(trip)).toEqual({
      hotel: "DTSTART;TZID=Europe/Paris:20270504T150000",
      dinner: "DTSTART;TZID=Europe/Paris:20270504T190000",
      flight: "DTSTART;TZID=Europe/Paris:20270506T080000",
      tate: "DTSTART;TZID=Europe/London:20270506T100000",
      lunch: "DTSTART;TZID=Europe/London:20270506T130000",
      last: "DTSTART;TZID=Europe/Paris:20270508T090000",
    })
    expect(unfolded(buildTripCalendar(trip, cards, AT))).toContain("X-WR-TIMEZONE:Europe/Paris")
  })

  it("uses last night's stay for a flight home after a stay across the border", () => {
    const stay = activity({ id: "stay", day: 3, position: 3, startTime: "16:00", nights: 1, place: at(LONDON) })
    expect(starts(trip, [stay, activity({ id: "home", day: 4, startTime: "07:00" })]).home).toBe("DTSTART;TZID=Europe/London:20270507T070000")
  })

  it("is the trip's on every event when it was picked by hand", () => {
    const zones = Object.values(starts({ ...trip, timeZoneGuessed: false }))
    expect(zones).toHaveLength(6)
    expect(zones.every((line) => line!.startsWith("DTSTART;TZID=Europe/Paris:"))).toBe(true)
  })

  it("keeps the trip's name for a zone that reads the same", () => {
    expect(starts(trip, [activity({ id: "waffles", place: at(BRUSSELS) })]).waffles).toBe("DTSTART;TZID=Europe/Paris:20270504T093000")
  })

  it("still has a place's time zone on a trip with none, and passes over a card in the bin", () => {
    const none = { ...trip, timeZone: null, timeZoneGuessed: false }
    // Were it still on the trip, Day 2 would wake up in Paris.
    const binned = activity({ id: "gone", startTime: "08:00", nights: 1, place: at(PARIS), deletedAt: AT })
    const found = starts(none, [binned, activity({ id: "tate", place: at(LONDON) }), activity({ id: "typed", day: 2 })])
    expect(found).toEqual({ tate: "DTSTART;TZID=Europe/London:20270504T093000", typed: "DTSTART:20270505T093000" })
  })
})

describe("the calendar link", () => {
  let client: PGlite
  let database: CustomShellDb
  let anna: CustomShellUser
  let ben: CustomShellUser

  beforeEach(async () => {
    const testDb = await createTestDatabase()
    client = testDb.client
    database = testDb.db
    anna = await insertUser(database, { name: "Anna", email: "anna@example.test" })
    ben = await insertUser(database, { name: "Ben", email: "ben@example.test" })
  })

  afterEach(async () => {
    await client.close()
  })

  it("serves the trip for its secret and nothing for a wrong one", async () => {
    const { id: tripId } = await createTrip(
      anna.id,
      { name: "Tokyo", days: 5, currency: "JPY", startDate: "2026-03-04" },
      database
    )
    await updateTrip(anna.id, { tripId, timeZone: "Asia/Tokyo" }, database)
    const { id: activityId } = await createActivity(
      anna.id,
      { tripId, day: 2, title: "Tsukiji breakfast", startTime: "08:00" },
      database
    )

    const link = await makeCalendarLink(anna.id, tripId, database)
    expect(link.webcalUrl.startsWith("webcal://")).toBe(true)
    const token = link.url.split("/").pop()!
    expect(token).toMatch(/^[a-f0-9]{64}$/)
    expect((await makeCalendarLink(anna.id, tripId, database)).url).toBe(link.url)

    const calendar = await loadCalendarFeed(token, database)
    expect(calendar).toContain("DTSTART;TZID=Asia/Tokyo:20260305T080000")
    expect(calendar).toContain(`UID:${activityId}@travel`)

    // A moved card shows at its new time on the next read.
    await updateActivity(anna.id, { activityId, startTime: "10:15" }, database)
    expect(await loadCalendarFeed(token, database)).toContain("DTSTART;TZID=Asia/Tokyo:20260305T101500")

    expect(await loadCalendarFeed("0".repeat(64), database)).toBeNull()
    expect(await loadCalendarFeed("not-a-token", database)).toBeNull()

    const fresh = await resetCalendarLink(anna.id, tripId, database)
    expect(fresh.url).not.toBe(link.url)
    expect(await loadCalendarFeed(token, database)).toBeNull()
  })

  it("is the owner's alone and needs a start date", async () => {
    const { id: tripId } = await createTrip(
      anna.id,
      { name: "Kyoto", days: 3, currency: "JPY", startDate: null },
      database
    )
    await expect(makeCalendarLink(anna.id, tripId, database)).rejects.toThrow(TRAVEL_ERRORS.needsStartDate)
    await updateTrip(anna.id, { tripId, startDate: "2026-04-01" }, database)
    await expect(makeCalendarLink(ben.id, tripId, database)).rejects.toThrow(TRAVEL_ERRORS.tripNotFound)
    await expect(resetCalendarLink(ben.id, tripId, database)).rejects.toThrow(TRAVEL_ERRORS.tripNotFound)
  })
})
