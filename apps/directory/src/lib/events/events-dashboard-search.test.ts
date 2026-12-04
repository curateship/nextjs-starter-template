import { describe, expect, it } from "vitest"

import { withoutUnknownEventsSection } from "@/lib/events/events-dashboard-search"

describe("an Events dashboard address naming a row that does not exist", () => {
  it("loses the row name and keeps everything else", () => {
    expect(withoutUnknownEventsSection({ section: "sign-ups", q: "trivia" })).toEqual({ q: "trivia" })
  })

  it("leaves a real row, and no row, alone", () => {
    expect(withoutUnknownEventsSection({ section: "signups" })).toBeNull()
    expect(withoutUnknownEventsSection({ q: "trivia" })).toBeNull()
  })
})
