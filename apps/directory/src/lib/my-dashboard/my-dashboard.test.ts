import { describe, expect, it } from "vitest"

import { businessEntries, pickedListing, type BusinessData } from "./business"
import { BUSINESS_ENTRY_PATHS, entryForOldSearch, readBusinessSearch } from "./entries"

const at = (search: Record<string, unknown>) => BUSINESS_ENTRY_PATHS[entryForOldSearch(readBusinessSearch(search))]

describe("an old My listings address", () => {
  it.each([
    [{}, "/my/business"],
    [{ applicants: "job-1" }, "/my/business/jobs"],
    [{ enquiries: "home-1" }, "/my/business/properties"],
    [{ viewings: "home-1" }, "/my/business/properties"],
    [{ applications: "home-1" }, "/my/business/properties"],
    [{ featured_session: "cs_test_abc123" }, "/my/business/promote"],
    [{ featured_checkout: "cancelled" }, "/my/business/promote"],
  ])("with %j opens %s", (search, path) => expect(at(search)).toBe(path))

  it("drops anything that is not what it says it is", () => {
    expect(readBusinessSearch({ applicants: "<b>", featured_session: "nope", featured_checkout: "paid", listing: 7 })).toEqual({})
  })
})

const listing = (listingId: string) => ({ listingId, siteId: "alpha", title: listingId })
const data = (more: Partial<BusinessData> = {}) =>
  ({
    listings: [listing("bar"), listing("diner")],
    deals: { deals: {}, sites: {} },
    events: { events: {}, sites: {} },
    jobs: { jobs: { diner: [{ id: "cook" }] }, sites: {} },
    properties: { properties: { diner: [{ id: "flat" }] }, mayPost: [], sites: {} },
    people: { pages: [], claimable: [] },
    desk: { help: false },
    ...more,
  }) as unknown as BusinessData

describe("the listing the dashboard opens on", () => {
  it.each([
    [{}, "bar"],
    [{ listing: "diner" }, "diner"],
    [{ listing: "somebody-elses" }, "bar"],
    [{ applicants: "cook" }, "diner"],
    [{ viewings: "flat" }, "diner"],
    [{ applicants: "gone" }, "bar"],
  ])("for %j is %s", (search, id) => expect(pickedListing(data(), search)?.listingId).toBe(id))

  it("is none for somebody with only a page about themselves", () => {
    expect(pickedListing(data({ listings: [] }), {})).toBeNull()
  })
})

describe("the business left list", () => {
  const [bar, diner] = data().listings

  it("leaves off a page the site has switched off, unless the listing has something in it", () => {
    expect(businessEntries(data(), bar!)).toEqual(["overview", "listing", "messages", "promote"])
    expect(businessEntries(data(), diner!)).toEqual(["overview", "listing", "jobs", "properties", "messages", "promote"])
  })

  it("has every entry where the site offers it", () => {
    const all = data({
      deals: { deals: {}, sites: { alpha: { dealsOn: true } } } as unknown as BusinessData["deals"],
      events: { events: {}, sites: { alpha: { eventsOn: true } } } as unknown as BusinessData["events"],
      jobs: { jobs: {}, sites: { alpha: { jobsOn: true } } } as unknown as BusinessData["jobs"],
      properties: { properties: {}, mayPost: ["bar"], sites: {} } as unknown as BusinessData["properties"],
      people: { pages: [], claimable: [{}] } as unknown as BusinessData["people"],
    })
    expect(businessEntries(all, bar!)).toEqual(["overview", "listing", "deals", "events", "jobs", "properties", "people", "messages", "promote"])
  })

  it("is People and the messages to it with no listing", () =>
    expect(businessEntries(data({ listings: [] }), null)).toEqual(["people", "messages"]))

  it("has only the pages about every listing under All listings", () => {
    expect(pickedListing(data(), { listing: "all" })).toBeNull()
    expect(businessEntries(data(), null)).toEqual(["overview", "messages"])
    expect(businessEntries(data({ desk: { help: true } as BusinessData["desk"] }), null)).toEqual(["overview", "messages", "help"])
    // With one listing there is nothing to add up, so the address falls back to it.
    expect(pickedListing(data({ listings: [diner!] }), { listing: "all" })?.listingId).toBe("diner")
  })
})
