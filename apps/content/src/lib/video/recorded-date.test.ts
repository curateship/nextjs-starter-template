import { describe, expect, it } from "vitest"

import { recordedFromTags } from "@/lib/video/recorded-date"

const TODAY = new Date("2026-12-05T12:00:00Z")

describe("recordedFromTags", () => {
  it("keeps an iPhone's local day over the UTC creation time", () => {
    expect(
      recordedFromTags(
        {
          creation_time: "2026-12-05T01:20:30.000000Z",
          "com.apple.quicktime.creationdate": "2026-12-04T20:20:30-0500",
        },
        TODAY
      )
    ).toEqual({ on: "2026-12-04" })
  })

  it("keeps a photo's EXIF day, written with colons", () => {
    expect(recordedFromTags({ Make: "Apple", "ExifIFD/DateTimeOriginal": "2026:03:03 10:20:30" }, TODAY)).toEqual({ on: "2026-03-03" })
  })

  // A DJI clip filmed at 8pm on Dec 4 in Toronto: its UTC day is Dec 5, so the moment is kept, not the day.
  it("keeps the full moment of a UTC creation time", () => {
    expect(recordedFromTags({ creation_time: "2026-12-05T01:00:00.000000Z", timecode: "11:29:53;09" }, TODAY)).toEqual({
      at: "2026-12-05T01:00:00.000Z",
    })
    expect(recordedFromTags({ creation_time: "2025-07-14 09:00:00" }, TODAY)).toEqual({ at: "2025-07-14T09:00:00.000Z" })
  })

  it("ignores a camera with no clock set, and tries the next tag", () => {
    expect(recordedFromTags({ creation_time: "1970-01-01T00:00:00.000000Z" }, TODAY)).toBeNull()
    expect(recordedFromTags({ "com.apple.quicktime.creationdate": "1904-01-01T00:00:00Z", creation_time: "2026-01-02T00:00:00Z" }, TODAY)).toEqual({
      at: "2026-01-02T00:00:00.000Z",
    })
  })

  it("ignores a zero date, a day that does not exist and a date in the future", () => {
    expect(recordedFromTags({ "ExifIFD/DateTimeOriginal": "0000:00:00 00:00:00" }, TODAY)).toBeNull()
    expect(recordedFromTags({ "ExifIFD/DateTimeOriginal": "2026:02:31 10:00:00" }, TODAY)).toBeNull()
    expect(recordedFromTags({ creation_time: "2027-05-01T00:00:00Z" }, TODAY)).toBeNull()
  })

  it("accepts tomorrow, for a file filmed this evening east of UTC", () => {
    expect(recordedFromTags({ "com.apple.quicktime.creationdate": "2026-12-06T01:00:00+0900" }, TODAY)).toEqual({ on: "2026-12-06" })
  })

  it("takes a sound file's plain date as a day", () => {
    expect(recordedFromTags({ date: "2024-01-02" }, TODAY)).toEqual({ on: "2024-01-02" })
  })

  it("says nothing for a file with no tags", () => {
    expect(recordedFromTags(undefined, TODAY)).toBeNull()
    expect(recordedFromTags({ encoder: "Lavf62" }, TODAY)).toBeNull()
  })
})
