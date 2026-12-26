import { describe, expect, it } from "vitest"

import {
  EVENTS_LIST_SECTIONS,
  readEventsDashboardSearch,
  withEveryRow,
  withoutUnknownEventsSection,
} from "@/lib/events/events-dashboard-search"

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

describe("a site's own order of the rows", () => {
  it("puts Festivals after Events when the order was dragged before Festivals existed", () => {
    expect(withEveryRow(["fields", "signups", "events", "featured"])).toEqual([
      "fields",
      "signups",
      "events",
      "festivals",
      "featured",
    ])
  })

  it("leaves a full order, and no order, alone", () => {
    const dragged = [...EVENTS_LIST_SECTIONS].reverse()
    expect(withEveryRow(dragged)).toEqual(dragged)
    expect(withEveryRow([])).toEqual([])
  })
})
