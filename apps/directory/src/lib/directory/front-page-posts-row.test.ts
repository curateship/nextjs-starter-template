import { describe, expect, it } from "vitest"

import { cleanPostsRowSettings } from "@/lib/directory/front-page-kinds"

describe("a row of posts on the home page", () => {
  it("saved before there were choices is still the newest, as photo cards", () => {
    expect(cleanPostsRowSettings({ count: 3, columns: 0, categoryId: null })).toMatchObject({
      show: "newest",
      postIds: [],
      seriesId: null,
      look: "photo",
      lead: false,
      count: 3,
    })
  })

  it("keeps each picked post once, in order, and drops what isn't one", () => {
    const row = cleanPostsRowSettings({ show: "picked", postIds: ["b", "a", "b", 7, ""], look: "row", lead: true })
    expect(row).toMatchObject({ show: "picked", postIds: ["b", "a"], look: "row", lead: true })
    expect(cleanPostsRowSettings({ show: "best", look: "huge", lead: "yes" })).toMatchObject({ show: "newest", look: "photo", lead: false })
  })
})
