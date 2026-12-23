import { describe, expect, it } from "vitest"

import { siteSearchTabTitle } from "@/lib/pages/site-search"

describe("siteSearchTabTitle", () => {
  it("is plain Search before anything is searched", () => {
    expect(siteSearchTabTitle(undefined)).toBe("Search")
    expect(siteSearchTabTitle("   ")).toBe("Search")
  })

  it("puts the searched word first", () => {
    expect(siteSearchTabTitle(" pasta ")).toBe("pasta · Search")
  })

  it("cuts a long word so the tab stays readable", () => {
    const title = siteSearchTabTitle("a".repeat(120))
    expect(title).toBe(`${"a".repeat(60)}… · Search`)
  })
})
