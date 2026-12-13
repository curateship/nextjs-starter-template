import { describe, expect, it } from "vitest"

import {
  columnHoldsDate,
  csvDateColumn,
  dateOrderOf,
  describeFirstDate,
  importedDate,
  isAddedDateHeading,
  readCsvDate,
} from "@/lib/contacts/csv-date"

/** The clock every test reads against, so "the future" is the same on any day. */
const AT = new Date(2026, 11, 13, 15, 0, 0)

/** A cell as year, month, day, hour and minute on this computer's clock. */
function local(value: string, order: "dmy" | "mdy" = "mdy") {
  const date = readCsvDate(value, order, AT)
  return date
    ? [date.getFullYear(), date.getMonth() + 1, date.getDate(), date.getHours(), date.getMinutes()]
    : null
}

describe("which headings hold the date somebody was added", () => {
  it("knows the usual ones, however they are spelled", () => {
    const headings = [
      "Date",
      "Created At",
      "created_at",
      "Date Added",
      "Added on",
      "Signup Date",
      "Sign up date",
      "Signed up",
      "Subscribed",
      "Subscribe Date",
      "OPTIN_TIME",
      "CONFIRM_TIME",
      "Timestamp",
      "Submitted At",
      "Join date",
      "Joined",
    ]
    for (const heading of headings) {
      const words = heading.trim().toLowerCase().replace(/[^a-z]+/g, " ").trim()
      expect(isAddedDateHeading(words), heading).toBe(true)
    }
  })

  it("leaves other dates and other words alone", () => {
    for (const words of ["last opened", "birthday", "unsubscribed at", "last changed", "subscription", "signup", "notes"]) {
      expect(isAddedDateHeading(words), words).toBe(false)
    }
  })
})

describe("reading one date", () => {
  it("reads a year-first date as noon that day", () => {
    expect(local("2026-03-25")).toEqual([2026, 3, 25, 12, 0])
    expect(local("2026/3/5")).toEqual([2026, 3, 5, 12, 0])
  })

  it("reads a year-first date with a clock time as this computer's time", () => {
    expect(local("2026-03-25 09:30:15")).toEqual([2026, 3, 25, 9, 30])
    expect(local("2026-03-25T21:05")).toEqual([2026, 3, 25, 21, 5])
  })

  it("reads a time with a zone as that exact moment", () => {
    expect(readCsvDate("2026-03-25T09:30:15.000Z", "mdy", AT)?.toISOString()).toBe("2026-03-25T09:30:15.000Z")
    expect(readCsvDate("2026-03-25 09:30:15.123456+00", "mdy", AT)?.toISOString()).toBe("2026-03-25T09:30:15.000Z")
    expect(readCsvDate("2026-03-25 09:30 +05:30", "mdy", AT)?.toISOString()).toBe("2026-03-25T04:00:00.000Z")
    expect(readCsvDate("2026-03-25 09:30:00 UTC", "mdy", AT)?.toISOString()).toBe("2026-03-25T09:30:00.000Z")
  })

  it("reads a date in numbers the way round it is told", () => {
    expect(local("3/4/2026", "mdy")).toEqual([2026, 3, 4, 12, 0])
    expect(local("3/4/2026", "dmy")).toEqual([2026, 4, 3, 12, 0])
    expect(local("03.04.2026", "dmy")).toEqual([2026, 4, 3, 12, 0])
    expect(local("3-4-26", "mdy")).toEqual([2026, 3, 4, 12, 0])
    expect(local("3/4/99", "mdy")).toEqual([1999, 3, 4, 12, 0])
  })

  it("reads am and pm", () => {
    expect(local("12/1/2025 3:45 PM")).toEqual([2025, 12, 1, 15, 45])
    expect(local("12/1/2025 12:05 am")).toEqual([2025, 12, 1, 0, 5])
    expect(local("12/1/2025 12:05 p.m.")).toEqual([2025, 12, 1, 12, 5])
  })

  it("reads a month written as a word", () => {
    expect(local("Mar 25, 2026")).toEqual([2026, 3, 25, 12, 0])
    expect(local("March 25 2026 at 10:15 AM")).toEqual([2026, 3, 25, 10, 15])
    expect(local("25 Mar 2026")).toEqual([2026, 3, 25, 12, 0])
    expect(local("25-Mar-26")).toEqual([2026, 3, 25, 12, 0])
    expect(local("1st September 2026")).toEqual([2026, 9, 1, 12, 0])
    expect(local("Sept. 1, 2026")).toEqual([2026, 9, 1, 12, 0])
    expect(local("Wed, 25 Mar 2026 10:15:00 GMT")).not.toBeNull()
  })

  it("refuses what is not a date", () => {
    for (const value of ["", "yes", "TRUE", "31/02/2026", "13/13/2026", "2026-00-10", "3/4", "25 Marx 2026", "2026-03-25 25:00", "2026-03-25 banana", "12345", "0026-03-25"]) {
      expect(readCsvDate(value, "dmy", AT), value).toBeNull()
    }
  })

  it("refuses a date in the future, and reads one a little ahead as now", () => {
    expect(readCsvDate("2027-01-01", "mdy", AT)).toBeNull()
    expect(readCsvDate("2026-12-15", "mdy", AT)).toBeNull()
    // Today, but at 18:00, three hours after the clock.
    expect(readCsvDate("2026-12-13 18:00", "mdy", AT)?.getTime()).toBe(AT.getTime())
    expect(local("2026-12-13")).toEqual([2026, 12, 13, 12, 0])
  })
})

describe("which comes first in a column of dates", () => {
  it("is settled by one date that fits only one way", () => {
    expect(dateOrderOf(["1/2/2026", "25/3/2026"], "mdy")).toBe("dmy")
    expect(dateOrderOf(["1/2/2026", "3/25/2026"], "dmy")).toBe("mdy")
  })

  it("is the fallback when every date fits both ways, or none is in numbers", () => {
    expect(dateOrderOf(["1/2/2026", "3/4/2026"], "dmy")).toBe("dmy")
    expect(dateOrderOf(["2026-03-25", "Mar 25, 2026", ""], "mdy")).toBe("mdy")
  })

  it("reads a whole column the same way round", () => {
    const rows = [["a@example.test", "1/2/2026"], ["b@example.test", "25/3/2026"]]
    const read = csvDateColumn(rows, 1, "mdy", AT)
    expect(read("1/2/2026")?.getMonth()).toBe(1)
    expect(read("25/3/2026")?.getMonth()).toBe(2)
  })
})

describe("the import window's helpers", () => {
  it("knows a column with a date in it from one without", () => {
    const rows = [["yes", ""], ["no", "2026-03-25"]]
    expect(columnHoldsDate(rows, 0)).toBe(false)
    expect(columnHoldsDate(rows, 1)).toBe(true)
  })

  it("says how the first row's date was read", () => {
    expect(describeFirstDate([["2026-03-25"]], 0)).toBe("2026-03-25, read as Mar 25, 2026")
    expect(describeFirstDate([["25/3/2026"]], 0)).toBe("25/3/2026, read as Mar 25, 2026")
    expect(describeFirstDate([["soon"]], 0)).toBe("soon, which is not a date")
    expect(describeFirstDate([[" "]], 0)).toBeNull()
  })
})

describe("the server's check of an imported date", () => {
  const timestamp = new Date("2026-12-13T20:00:00.000Z")

  it("keeps a past date, reads a future one as now, and drops a broken one", () => {
    const past = new Date("2026-03-25T12:00:00.000Z")
    expect(importedDate(past, timestamp)).toBe(past)
    expect(importedDate(new Date("2027-01-01T00:00:00.000Z"), timestamp)).toBe(timestamp)
    expect(importedDate(new Date("not a date"), timestamp)).toBeNull()
    expect(importedDate(null, timestamp)).toBeNull()
    expect(importedDate(undefined, timestamp)).toBeNull()
  })
})
