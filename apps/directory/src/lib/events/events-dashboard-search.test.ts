import { describe, expect, it } from "vitest"

import { readEventsDashboardSearch, withoutUnknownEventsSection } from "@/lib/events/events-dashboard-search"

describe("an Events dashboard address naming a row that does not exist", () => {
  it("loses the row name and keeps everything else", () => {
    expect(withoutUnknownEventsSection({ section: "sign-ups", q: "trivia" })).toEqual({ q: "trivia" })
  })

  it("leaves a real row, and no row, alone", () => {
    expect(withoutUnknownEventsSection({ section: "signups" })).toBeNull()
    expect(withoutUnknownEventsSection({ q: "trivia" })).toBeNull()
  })
})

describe("the Festivals row in the address", () => {
  it("keeps its own sort and status", () => {
    expect(readEventsDashboardSearch({ section: "festivals", sort: "dates", direction: "asc", status: "draft" })).toEqual({
      section: "festivals",
      sort: "dates",
      direction: "asc",
      status: "draft",
    })
  })

  it("drops a sort or status that belongs to another row", () => {
    expect(readEventsDashboardSearch({ section: "festivals", sort: "views", status: "live" })).toEqual({ section: "festivals" })
    expect(readEventsDashboardSearch({ sort: "dates", status: "draft" })).toEqual({})
  })
})

describe("Featured events in the address", () => {
  it("keeps the spots' own sort, and no other list's", () => {
    expect(readEventsDashboardSearch({ section: "featured", sort: "paid", spots: "all" })).toEqual({ section: "featured", sort: "paid", spots: "all" })
    expect(readEventsDashboardSearch({ section: "featured", sort: "views" })).toEqual({ section: "featured" })
  })
})

describe("Needs you in the address", () => {
  it("keeps which answers show and how it is sorted, and no other list's", () => {
    expect(readEventsDashboardSearch({ section: "needs", status: "approved", sort: "waited", q: "jazz" })).toEqual({
      section: "needs",
      status: "approved",
      sort: "waited",
      q: "jazz",
    })
    expect(readEventsDashboardSearch({ section: "needs", status: "draft", sort: "views" })).toEqual({ section: "needs" })
    expect(readEventsDashboardSearch({ section: "festivals", status: "approved" })).toEqual({ section: "festivals" })
  })
})

describe("the tab with every event in the address", () => {
  it("keeps it, with the section of fields it is narrowed to", () => {
    expect(readEventsDashboardSearch({ tab: "all", filled: "good_to_know" })).toEqual({ tab: "all", filled: "good_to_know" })
    expect(readEventsDashboardSearch({ tab: "everything", filled: 4 })).toEqual({})
  })
})
