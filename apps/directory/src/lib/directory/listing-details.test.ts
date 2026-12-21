import { describe, expect, it } from "vitest"

import {
  cleanListingGallery,
  cleanListingHours,
  coordinatesFromGoogleMapsUrl,
  googleMapsLinkHelp,
  formatListingDayHours,
  listingHoursStatus,
  requireListingCoordinates,
} from "@/lib/directory/listing-details"

describe("listing details", () => {
  it("caps and cleans gallery images", () => {
    expect(
      cleanListingGallery([
        "https://images.example/one.jpg",
        "javascript:alert(1)",
        "https://images.example/one.jpg",
        ...Array.from(
          { length: 20 },
          (_, index) => `https://images.example/${index}.jpg`
        ),
      ])
    ).toHaveLength(12)
  })

  it("keeps valid weekday hours and closes malformed days", () => {
    const hours = cleanListingHours({
      monday: { open: "09:00", close: "17:30" },
      tuesday: { open: "noon", close: "17:00" },
    })
    expect(hours.monday).toEqual({ open: "09:00", close: "17:30" })
    expect(hours.tuesday).toBeNull()
    expect(hours.sunday).toBeNull()
  })

  it("ignores a second stretch saved before the feature was removed", () => {
    const hours = cleanListingHours({
      monday: {
        open: "12:00",
        close: "14:30",
        second: { open: "17:00", close: "22:00" },
      },
    })
    expect(hours.monday).toEqual({ open: "12:00", close: "14:30" })
    expect(formatListingDayHours(hours.monday)).toBe("12 PM–2:30 PM")
  })

  it("says a day that never shuts in words, not 12 AM to 12 AM", () => {
    const hours = cleanListingHours({
      thursday: { open: "00:00", close: "00:00" },
    })
    expect(formatListingDayHours(hours.thursday)).toBe("Open 24 hours")
    // A Thursday afternoon.
    expect(listingHoursStatus(hours, new Date(2026, 8, 17, 15, 0))).toBe(
      "Open now · all day"
    )
  })

  it("says when a place that has not opened yet opens", () => {
    const hours = cleanListingHours({
      wednesday: { open: "17:00", close: "22:00" },
    })
    // A Wednesday afternoon, before opening time.
    const afternoon = new Date(2026, 8, 16, 15, 30)
    expect(listingHoursStatus(hours, afternoon)).toBe(
      "Closed now · opens 5 PM"
    )
    const dinner = new Date(2026, 8, 16, 19, 0)
    expect(listingHoursStatus(hours, dinner)).toBe("Open now · closes 10 PM")
  })

  it("names the next day with hours once today's are over", () => {
    const hours = cleanListingHours({
      wednesday: { open: "17:00", close: "22:00" },
      thursday: { open: "12:00", close: "21:00" },
      saturday: { open: "11:30", close: "23:00" },
    })
    // Wednesday 16 Sep 2026 at 11pm: Thursday is tomorrow.
    expect(listingHoursStatus(hours, new Date(2026, 8, 16, 23, 0))).toBe(
      "Closed now · opens tomorrow 12 PM"
    )
    // Thursday at 10pm: Friday has no hours, so Saturday.
    expect(listingHoursStatus(hours, new Date(2026, 8, 17, 22, 0))).toBe(
      "Closed now · opens Sat 11:30 AM"
    )
    // A Friday, closed all day.
    expect(listingHoursStatus(hours, new Date(2026, 8, 18, 10, 0))).toBe(
      "Closed today · opens tomorrow 11:30 AM"
    )
  })

  it("refuses partial and out-of-range coordinates", () => {
    expect(() => requireListingCoordinates("43.65", "")).toThrow(
      "Add both coordinates"
    )
    expect(() => requireListingCoordinates(91, -79)).toThrow(
      "Add both coordinates"
    )
    expect(requireListingCoordinates("", "")).toBeNull()
    expect(requireListingCoordinates("  ", "\t")).toBeNull()
  })

  it("reads the place's own spot, never where the map was centred", () => {
    const spot = { latitude: 43.8099123, longitude: -79.4574456 }
    const link = "www.google.com/maps/place/Premier+Restaurant/@43.775663,-79.730878,11z/data=!4m6!3m5!1s0x882b:0x1!8m2!3d43.8099123!4d-79.4574456!16s"
    expect(coordinatesFromGoogleMapsUrl(`https://${link}`)).toEqual(spot)
    expect(coordinatesFromGoogleMapsUrl(link)).toEqual(spot)
    expect(coordinatesFromGoogleMapsUrl(`https://${link.replaceAll("!", "%21")}`)).toEqual(spot)
    expect(coordinatesFromGoogleMapsUrl("43.8099123, -79.4574456")).toEqual(spot)
    expect(coordinatesFromGoogleMapsUrl("https://www.google.com/maps/search/?api=1&query=43.8099123%2C-79.4574456")).toEqual(spot)
  })

  it("finds no spot in the other links, and says what to do about each", () => {
    for (const [link, words] of [
      ["https://www.google.com/maps/@43.775663,-79.730878,11z", "click the place"],
      ["https://www.google.com/maps/search/?api=1&query=Archeo&query_place_id=ChIJv1", "click the place"],
      ["https://maps.app.goo.gl/AbCdEf123", "A Share link"],
      ["https://example.com/maps/place/Test/data=!3d43.6!4d-79.3", "isn't a Google Maps link"],
      ["https://www.google.example/maps/place/Test/data=!3d43.6!4d-79.3", "isn't a Google Maps link"],
      ["hello there", "isn't a Google Maps link"],
      ["943.1, -79.4", "isn't a Google Maps link"],
    ]) {
      expect(coordinatesFromGoogleMapsUrl(link)).toBeNull()
      expect(googleMapsLinkHelp(link)).toContain(words)
    }
  })

  it("states whether today's place is open", () => {
    const hours = cleanListingHours({
      monday: { open: "09:00", close: "17:00" },
    })
    expect(listingHoursStatus(hours, new Date(2026, 7, 17, 10, 0))).toContain(
      "Open now"
    )
    expect(listingHoursStatus(hours, new Date(2026, 7, 17, 18, 0))).toContain(
      "Closed now"
    )
  })

  it("keeps an overnight opening open after midnight", () => {
    const hours = cleanListingHours({
      monday: { open: "20:00", close: "02:00" },
    })
    expect(listingHoursStatus(hours, new Date(2026, 7, 18, 1, 0))).toContain(
      "Open now"
    )
  })
})
