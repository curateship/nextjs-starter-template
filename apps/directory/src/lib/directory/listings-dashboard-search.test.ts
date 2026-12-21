import { describe, expect, it } from "vitest"

import { forwardedSearch, listingsTabOrder, LISTINGS_TABS, withNewRows, withoutUnknownSection } from "@/lib/directory/listings-dashboard-search"

/**
 * Old Listings addresses, and the email links that still carry them, land on
 * the same row of the dashboard with the same record open.
 */

const ID = "065b2ed7-e7a4-49c8-b4b9-aeb8da722ee1"

describe("an old address forwarded", () => {
  it("opens a linked queue record under every status, so a decided one is still listed", () => {
    expect(forwardedSearch("claims", { open: ID })).toEqual({ section: "claims", open: ID, status: "all" })
    expect(forwardedSearch("reports", { open: ID })).toEqual({ section: "reports", open: ID, status: "all" })
  })

  it("sends a claims page's request to the Owner changes row", () => {
    expect(forwardedSearch("claims", { request: ID })).toEqual({ section: "changes", open: ID, status: "all" })
  })

  it("keeps a status the link already chose, and adds none without a record", () => {
    expect(forwardedSearch("claims", { open: ID, status: "approved" })).toEqual({ section: "claims", open: ID, status: "approved" })
    expect(forwardedSearch("submissions", {})).toEqual({ section: "submissions" })
    expect(forwardedSearch("guides", { open: ID })).toEqual({ section: "guides", open: ID })
  })
})

describe("a site's dragged row order", () => {
  it("gets a row it has never seen in that row's own place, not last", () => {
    expect(withNewRows(["outreach", "listings", "guides", "claims", "changes", "reports"])).toEqual([
      "outreach",
      "listings",
      "categories",
      "types",
      "fields",
      "guides",
      "promotions",
      "votes",
      "submissions",
      "claims",
      "changes",
      "dealRequests",
      "reports",
      "duplicates",
      "needsWork",
      "placements",
      "saved",
    ])
  })

  it("leaves a site that never dragged its rows on the standard order", () => {
    expect(withNewRows([])).toEqual([])
  })
})

describe("the Listings header's dragged tabs", () => {
  it("start in the standard order, and keep a dragged one with every other tab still there", () => {
    expect(listingsTabOrder([])).toEqual(LISTINGS_TABS)
    const order = listingsTabOrder(["needsWork", "published", "guides"])
    expect(order).toHaveLength(LISTINGS_TABS.length)
    expect(new Set(order)).toEqual(new Set(LISTINGS_TABS))
    expect(order[0]).toBe("needsWork")
    expect(order.indexOf("published")).toBeLessThan(order.indexOf("guides"))
  })
})

describe("an address naming a row that does not exist", () => {
  it("loses the row name and keeps everything else", () => {
    expect(withoutUnknownSection({ section: "needs-work", q: "pizza" })).toEqual({ q: "pizza" })
    expect(withoutUnknownSection({ section: "custom-fields" })).toEqual({})
  })

  it("opens the left page's menu for the old Featured plans row", () => {
    expect(withoutUnknownSection({ section: "plans", open: ID })).toEqual({ menu: "plans" })
    expect(withoutUnknownSection({ menu: "plans" })).toBeNull()
  })

  it("leaves a real row, and no row, alone", () => {
    expect(withoutUnknownSection({ section: "needsWork" })).toBeNull()
    expect(withoutUnknownSection({ section: "listings" })).toBeNull()
    expect(withoutUnknownSection({ q: "pizza" })).toBeNull()
  })
})
