import { describe, expect, it } from "vitest"

import type { BusinessData } from "./business"
import { memberComingUp, ownerComingUp } from "./coming-up"
import type { MemberNeed } from "./needs-you"

/** The dated lists on both Overviews (task directory/52, Part 33). */

const TODAY = "2027-01-02"
const ids = (rows: { id: string }[]) => rows.map(({ id }) => id)

describe("what comes up for a member", () => {
  const seat = (id: string, startDate: string, over = {}) => ({ id, title: id, slug: id, startDate, startTime: "18:00", endDate: null, endTime: null, status: "confirmed", ...over })
  const code = (id: string, endDate: string | null, over = {}) => ({ id, code: id, dealTitle: id, endDate, opens: true, usedAt: null, ended: false, ...over })
  const found = {
    signUps: [seat("later", "2027-01-20"), seat("queue", "2027-01-05", { status: "waiting" }), seat("gone", "2027-01-01"), seat("far", "2027-03-01")],
    codes: [code("soon", "2027-01-04"), code("next", "2027-01-10"), code("used", "2027-01-10", { usedAt: new Date() }), code("open", null)],
    viewings: [{ id: "v", propertyTitle: "Loft", propertySlug: "loft", day: "2027-01-09", when: "Sat, Jan 9, 2 PM" }],
  } as unknown as Parameters<typeof memberComingUp>[0]

  it("is their seats, viewings and codes of the next 30 days, soonest first", () => {
    expect(ids(memberComingUp(found, [], TODAY))).toEqual(["code:soon", "viewing:v", "code:next", "seat:later"])
  })

  it("leaves out a date Needs you has", () => {
    const needs = [{ id: "code:soon" }] as unknown as MemberNeed[]
    expect(ids(memberComingUp(found, needs, TODAY))).toEqual(["viewing:v", "code:next", "seat:later"])
  })
})

describe("what comes up for an owner", () => {
  const NOW = Date.parse("2027-01-02T12:00:00Z")
  const listing = (listingId: string, featured: object, open: object[] = []) => ({ listingId, title: listingId, siteId: "alpha", featured, awards: { open } })
  const event = (id: string, startDate: string, over = {}) => ({ id, title: id, eventSlug: id, startDate, startTime: "18:00", endTime: null, ended: false, ...over })
  const spot = { active: true, endsAt: new Date("2027-01-21T02:00:00Z"), monthly: null }
  const data = (endingSpots: object[] = [], eventsOn = true) =>
    ({
      listings: [
        listing("bar", spot, [{ awardTitle: "Best bar", closesDay: "2027-01-15", closesText: "Jan 15", voteUrl: "/awards/best" }]),
        listing("diner", { ...spot, monthly: { renewal: "on" } }),
      ],
      events: { events: { bar: [event("waits", "2027-01-08", { eventSlug: null }), event("quiz", "2027-01-08")], diner: [event("brunch", "2027-01-03")] }, sites: { alpha: { eventsOn, today: TODAY } } },
      desk: { endingSpots, timeZone: "America/Toronto" },
    }) as unknown as BusinessData

  it("is the events on the site, an award's closing and a spot's end on the site's own day", () => {
    const rows = ownerComingUp(data(), "bar", NOW)
    expect(ids(rows)).toEqual(["event:quiz", "award:bar:/awards/best", "spot:bar"])
    expect(rows.at(-1)!.day).toBe("2027-01-20")
  })

  it("has no event while the site's Events page is off", () => {
    expect(ids(ownerComingUp(data([], false), "bar", NOW))).toEqual(["award:bar:/awards/best", "spot:bar"])
  })

  it("adds up every listing, without a spot that renews or one Needs you has", () => {
    expect(ids(ownerComingUp(data([{ listingId: "bar" }]), null, NOW))).toEqual(["event:brunch", "event:quiz", "award:bar:/awards/best"])
  })
})
