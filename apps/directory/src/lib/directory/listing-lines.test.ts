import { describe, expect, it } from "vitest"

import type { MenuLink, MenuLinkType } from "@/lib/directory/contact-links"
import { featuredLineWords, firstLinkOfKind, todaysHoursWords, whatThePlaceIs, writeUpStart } from "@/lib/directory/listing-lines"
import { blankListingHours } from "@/lib/directory/listing-details"

/** The words on the open listing's lines. */

describe("the Write-up line", () => {
  it("reads the first words, across paragraphs and past a bold word", () => {
    const text = (words: string, bold = false) => ({ type: "text" as const, text: words, ...(bold ? { marks: [{ type: "bold" as const }] } : {}) })
    expect(
      writeUpStart({
        type: "doc",
        content: [
          { type: "heading", attrs: { level: 2 }, content: [text("About")] },
          { type: "paragraph", content: [text("Slow "), text("smoked", true), text(", over oak.")] },
        ],
      })
    ).toBe("About Slow smoked, over oak.")
  })
})

describe("the Hours line", () => {
  const hours = {
    ...blankListingHours(),
    monday: { open: "11:00", close: "21:00" },
    tuesday: { open: "08:30", close: "08:30" },
  }

  it("reads the site's own day, not the server's or the reader's", () => {
    // Tuesday 02:00 in London is still Monday evening in Toronto.
    const at = new Date("2099-01-06T02:00:00Z")
    expect(todaysHoursWords(hours, "America/Toronto", at)).toBe("11 AM to 9 PM")
    expect(todaysHoursWords(hours, "Europe/London", at)).toBe("Open 24 hours")
  })

  it("says closed on a day off, and nothing at all with no hours", () => {
    const wednesday = new Date("2099-01-07T17:00:00Z")
    expect(todaysHoursWords(hours, "America/Toronto", wednesday)).toBe("Closed today")
    expect(todaysHoursWords(blankListingHours(), "America/Toronto", wednesday)).toBeNull()
  })
})

describe("the Phone, Website and Email lines", () => {
  const link = (type: MenuLinkType, value: string, label = ""): MenuLink => ({ id: `${type}-${value}`, type, label, value })

  it("read the first of each kind and count the rest", () => {
    const links = [
      link("directions", "1 King St"),
      link("phone", "  "),
      link("phone", "4165550100", "Call us"),
      link("website", "https://www.example.com/menu"),
      link("phone", "4165550101"),
      link("email", "hello@example.com"),
    ]
    expect(firstLinkOfKind(links, "phone")).toEqual({ words: "(416) 555-0100", more: 1 })
    expect(firstLinkOfKind(links, "website")).toEqual({ words: "example.com", more: 0 })
    expect(firstLinkOfKind(links, "email")).toEqual({ words: "hello@example.com", more: 0 })
    expect(firstLinkOfKind([], "phone")).toBeNull()
  })
})

describe("the Featured line", () => {
  it("says a monthly spot renews and any other ends", () => {
    const at = new Date("2099-01-12T17:00:00Z")
    expect(featuredLineWords({ renews: false, at })).toMatch(/^Until .*2099/)
    expect(featuredLineWords({ renews: true, at })).toMatch(/^Renews .*2099/)
  })
})

describe("the header's grey line", () => {
  const cuisine = { id: "c", name: "Portuguese", parentId: "cuisines" }
  const area = { id: "n", name: "Dovercourt Village", parentId: "areas" }

  it("names the primary category, then the neighbourhood", () => {
    expect(whatThePlaceIs([area, cuisine], "c", "areas")).toBe("Portuguese · Dovercourt Village")
    expect(whatThePlaceIs([area, cuisine], "c", null)).toBe("Portuguese")
    expect(whatThePlaceIs([cuisine], null, "areas")).toBeNull()
  })

  it("says a neighbourhood that is also the primary category once", () => {
    expect(whatThePlaceIs([area], "n", "areas")).toBe("Dovercourt Village")
  })
})
