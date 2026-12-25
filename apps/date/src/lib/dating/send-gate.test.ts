import { describe, expect, it } from "vitest"

import { chatLink, wholeNumber } from "./chat-address"
import { moveWarnings } from "./move-check"
import { automaticGate, isBusy, theirNightEnds, type GateFacts } from "./send-gate"
import { theirZone } from "./their-zone"

/** The rules for when something goes out by itself, and for who a lead is after the move (task "features/12"). */

const NOON = new Date("2026-12-24T12:00:00Z")
const LEAD: GateFacts["lead"] = { theirName: "Noor", starredAt: null, dateAt: null, dateOutcome: null, otherDayAt: null, draftKind: "reply", draftNamesDay: false, draftWaits: false }
const gate = (facts: Partial<GateFacts>, now = NOON) => automaticGate({ lead: LEAD, newNumber: false, readAt: null, quietUntil: null, zone: "UTC", onADateUntil: null, ...facts }, now)

describe("when something may go out by itself", () => {
  it("part 26, waits through their night and goes at 8:00 AM where they are", () => {
    expect(gate({})).toEqual({ go: true })
    // Noon in London is 7:00 PM in Hanoi, and 4:00 PM is 11:00 PM there.
    expect(gate({ zone: "Asia/Ho_Chi_Minh" })).toEqual({ go: true })
    const evening = new Date("2026-12-24T16:00:00Z")
    expect(gate({ zone: "Asia/Ho_Chi_Minh" }, evening)).toMatchObject({ go: false, until: new Date("2026-12-25T01:00:00Z") })
    // A zone half an hour off still ends on their hour.
    expect(theirNightEnds("Asia/Kolkata", new Date("2026-12-24T17:00:00Z"))).toEqual(new Date("2026-12-25T02:30:00Z"))
  })

  it("holds one to a new number, a starred lead, and one whose date has started", () => {
    expect(gate({ newNumber: true })).toMatchObject({ go: false, until: null })
    expect(gate({ lead: { ...LEAD, starredAt: NOON } })).toMatchObject({ go: false, until: null })
    expect(gate({ lead: { ...LEAD, dateAt: NOON } })).toMatchObject({ go: false, until: null })
    expect(gate({ lead: { ...LEAD, dateAt: NOON, dateOutcome: "well" } })).toEqual({ go: true })
  })

  it("part 27, knows the busy hours, one past midnight included", () => {
    const work = [{ days: [1, 2, 3, 4, 5], start: 9, end: 17 }]
    expect([isBusy(work, 4, 9), isBusy(work, 4, 17), isBusy(work, 6, 12)]).toEqual([true, false, false])
    const night = [{ days: [5], start: 22, end: 2 }]
    expect([isBusy(night, 5, 23), isBusy(night, 6, 1), isBusy(night, 5, 1)]).toEqual([true, true, false])
  })
})

describe("who and where a lead is", () => {
  it("takes their clock from the pick, what they said, the card, then the number, and the phone's for a country with several", () => {
    const lead = { zonePicked: "", zoneSaid: "", livesIn: "", number: "" }
    expect(theirZone({ ...lead, zonePicked: "Asia/Tokyo", livesIn: "Paris" }, "UTC")).toEqual({ zone: "Asia/Tokyo", from: "picked" })
    expect(theirZone({ ...lead, zoneSaid: "Europe/Berlin", livesIn: "Paris" }, "UTC")).toEqual({ zone: "Europe/Berlin", from: "said" })
    expect(theirZone({ ...lead, livesIn: "Lives in Hanoi", number: "+33612345678" }, "UTC")).toEqual({ zone: "Asia/Ho_Chi_Minh", from: "card" })
    expect(theirZone({ ...lead, number: "+33612345678" }, "UTC")).toEqual({ zone: "Europe/Paris", from: "number" })
    expect(theirZone({ ...lead, livesIn: "Toronto", number: "+33612345678" }, "America/Toronto")).toEqual({ zone: "America/Toronto", from: "phone" })
  })

  it("part 16, warns about a number from elsewhere and another name, and about nothing it can't tell", () => {
    const chat = { app: "whatsapp" as const, address: "+2348012345678", shownName: "", shownPhotoId: null, shownPhotoSame: null, itsThem: null }
    expect(moveWarnings({ theirName: "Noor", livesIn: "Toronto" }, [chat])).toEqual([expect.stringContaining("Nigeria")])
    expect(moveWarnings({ theirName: "Noor", livesIn: "" }, [chat])).toEqual([])
    const here = { ...chat, address: "+14165550134" }
    expect(moveWarnings({ theirName: "Noor", livesIn: "Toronto" }, [{ ...here, shownName: "Noor K" }])).toEqual([])
    expect(moveWarnings({ theirName: "Noor", livesIn: "Toronto" }, [{ ...here, shownName: "🌸" }])).toEqual([])
    expect(moveWarnings({ theirName: "Noor", livesIn: "Toronto" }, [{ ...here, shownName: "Bob" }])).toEqual([expect.stringContaining("Bob")])
  })

  it("stops asking once they said It's them, until the number, the name or the photo there is another (features/13, part 6)", () => {
    const lead = { theirName: "Noor", livesIn: "Toronto" }
    const seen = { address: "+2348012345678", shownName: "Bob", shownPhotoId: "p1" }
    const chat = { app: "whatsapp" as const, ...seen, shownPhotoSame: false, itsThem: seen }
    expect(moveWarnings(lead, [{ ...chat, itsThem: null }])).toHaveLength(2)
    expect(moveWarnings(lead, [chat])).toEqual([])
    expect(moveWarnings(lead, [{ ...chat, address: "+447911123456" }])).toHaveLength(2)
    expect(moveWarnings(lead, [{ ...chat, shownName: "Carl" }])).toHaveLength(2)
    expect(moveWarnings(lead, [{ ...chat, shownPhotoId: "p2" }])).toHaveLength(2)
    // What the phone reads after the answer is no news when it is their own name, or a picture on their card.
    expect(moveWarnings(lead, [{ ...chat, shownName: "Noor K" }])).toEqual([])
    expect(moveWarnings(lead, [{ ...chat, shownPhotoId: "p2", shownPhotoSame: true }])).toEqual([])
  })

  it("writes a number whole before it goes in a link, and never guesses a country", () => {
    expect(wholeNumber("(416) 555-0134", "+16475550100")).toBe("+14165550134")
    expect(wholeNumber("0912 345 678", "")).toBeNull()
    expect(chatLink("whatsapp", "+14165550134")).toBe("https://wa.me/14165550134")
    expect(chatLink("text", "+14165550134")).toBe("smsto:+14165550134")
  })
})
