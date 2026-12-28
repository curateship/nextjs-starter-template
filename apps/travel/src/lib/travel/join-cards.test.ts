import { describe, expect, it } from "vitest"

import { canJoin, joinCards, type JoinCard } from "@/lib/travel/join-cards"

/** Travel features 9, part 109: copies of one activity made into one repeat. */

const card = (day: number | null, more: Partial<JoinCard> = {}): JoinCard => ({
  id: `c${day}`, day, position: 0, title: "Video", typeId: null, startTime: "13:00", durationMinutes: 120, dayPart: null, nights: null, place: null,
  openingHours: null, website: null, menuUrl: null, phone: null, notes: "", costCents: null, rating: null, goAgain: false, done: false, mustDo: false,
  locked: false, photoUrl: null, photoCredit: null, ...more,
})
const join = (cards: JoinCard[], photos: Record<string, string[]> = {}) =>
  joinCards(cards, (id) => (photos[id] ?? []).map((url) => ({ url, credit: null })), { currency: "CAD", typeName: (id) => id })
const note = (text: string) => JSON.stringify({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] })

describe("Make one repeat", () => {
  it("is offered for two or more of one name on days, and never for a stay or one in Ideas", () => {
    expect(canJoin([card(1), card(2, { title: " video " })])).toBe(true)
    expect(canJoin([card(1)])).toBe(false)
    expect(canJoin([card(1), card(2, { title: "Lunch" })])).toBe(false)
    expect(canJoin([card(1), card(null)])).toBe(false)
    expect(canJoin([card(1), card(2, { nights: 2 })])).toBe(false)
  })

  it("is on exactly their days, one at another time keeping it, each with its Done tick, and takes the first one's id", () => {
    const { repeat, days, first, dropped } = join([card(9, { startTime: "16:00" }), card(3), card(5, { done: true })])
    expect(repeat.rule).toMatchObject({ kind: "days", times: [{ slot: 0, startTime: "13:00", durationMinutes: 120 }] })
    expect(days.map((day) => [day.day, day.added, day.ownTime?.startTime ?? null, day.done])).toEqual([[3, true, null, false], [5, true, null, true], [9, true, "16:00", false]])
    expect([first, dropped]).toEqual(["c3", []])
  })

  it("puts two on one day at two slots", () => {
    const { days } = join([card(2, { id: "late", startTime: "18:00" }), card(2), card(3)])
    expect(days.map((day) => [day.day, day.slot])).toEqual([[2, 0], [2, 1], [3, 0]])
  })

  it("keeps the note most have, and another day's own as that day's", () => {
    const { repeat, days } = join([card(1, { notes: note("Bring the drive") }), card(2, { notes: note("Bring the drive") }), card(3, { notes: note("Call Anna") })])
    expect(repeat.notes).toContain("Bring the drive")
    expect(days.map((day) => day.notes.includes("Call Anna"))).toEqual([false, false, true])
  })

  it("names what only one of can be kept, and what a repeat has none of", () => {
    const place = (name: string) => ({ name, address: "", lat: null, lng: null, placeId: name })
    const { dropped, repeat } = join([
      card(1, { costCents: 1200, place: place("Lawson") as JoinCard["place"], mustDo: true }),
      card(2, { costCents: 1500, place: place("FamilyMart") as JoinCard["place"] }),
      card(4, { startTime: null, dayPart: "morning" }),
    ])
    expect(repeat.costCents).toBe(1200)
    expect(dropped.map((each) => [each.what, each.kept === null ? null : "kept", each.dropped])).toEqual([
      ["Cost", "kept", [expect.stringContaining("15")]],
      ["Place", "kept", ["FamilyMart"]],
      ["Must do", null, ["Day 1"]],
      ["Part of the day", null, ["Day 4"]],
    ])
  })

  it("keeps every photo once", () => {
    const { repeat } = join([card(1, { photoUrl: "/a.png" }), card(2, { photoUrl: "/a.png" })], { c2: ["/b.png"] })
    expect([repeat.photoUrl, repeat.photos.map((photo) => photo.url)]).toEqual(["/a.png", ["/b.png"]])
  })
})
