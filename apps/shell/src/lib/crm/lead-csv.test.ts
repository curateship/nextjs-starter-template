import { describe, expect, it } from "vitest"

import { guessLeadImportField, readLeadImportRows } from "@/lib/crm/lead-csv"

describe("reading a leads CSV file", () => {
  it("guesses the usual headings", () => {
    expect(
      ["Email", "Name", "First name", "Surname", "Company", "Mobile phone", "Date", "Created at", "Notes"].map(
        guessLeadImportField
      )
    ).toEqual(["email", "name", "firstName", "lastName", "company", "phone", "added", "added", "skip"])
  })

  it("joins first and last name, and leaves out a row with no real address", () => {
    const read = readLeadImportRows(
      [
        ["ADA@Example.com", "Ada", "Lovelace", "Engines Ltd", "0123"],
        ["not an address", "Bob", "", "", ""],
      ],
      ["email", "firstName", "lastName", "company", "phone"]
    )
    expect(read).toEqual({
      rows: [{ email: "ada@example.com", name: "Ada Lovelace", company: "Engines Ltd", phone: "0123", addedAt: null }],
      invalid: 1,
      undated: 0,
    })
  })

  it("reads a Date added column, and counts a row whose date cannot be read", () => {
    const read = readLeadImportRows(
      [
        ["ada@example.com", "2025-03-25T09:30:00Z"],
        ["bob@example.com", "soon"],
        ["cara@example.com", ""],
        ["not an address", "also not a date"],
      ],
      ["email", "added"]
    )
    expect(read.rows.map((row) => row.addedAt)).toEqual(["2025-03-25T09:30:00.000Z", null, null])
    expect(read).toMatchObject({ invalid: 1, undated: 1 })
  })

  it("reads a column of dates in numbers one way round, settled by the date that fits only one way", () => {
    const read = readLeadImportRows(
      [
        ["ada@example.com", "1/2/2025"],
        ["bob@example.com", "25/3/2025"],
      ],
      ["email", "added"],
      "mdy"
    )
    expect(read.rows.map((row) => new Date(row.addedAt ?? "").getMonth() + 1)).toEqual([2, 3])
    expect(read.undated).toBe(0)
  })
})
