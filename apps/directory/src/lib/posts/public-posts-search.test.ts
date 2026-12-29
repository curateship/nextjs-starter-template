import { describe, expect, it } from "vitest"

import { publicPostsHref, readPublicPostsSearch } from "@/lib/posts/public-posts-search"

describe("the Posts page's address", () => {
  it("leaves out anything it doesn't know", () => {
    expect(readPublicPostsSearch({ q: "pizza", category: "Bad Slug!", kind: "guides", sort: "cheapest", page: "2" })).toEqual({
      page: 2,
      q: "pizza",
      category: undefined,
      kind: "guides",
      sort: undefined,
    })
    expect(readPublicPostsSearch({ sort: "newest", page: -1 })).toEqual({})
  })

  it("keeps what narrows the list from page to page", () => {
    expect(publicPostsHref("/posts", { q: "pizza & beer", kind: "guides", page: 3 })).toBe("/posts?q=pizza+%26+beer&kind=guides&page=3")
    expect(publicPostsHref("/posts/kind/guides", { page: 1 })).toBe("/posts/kind/guides")
  })
})
