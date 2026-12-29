import { describe, expect, it } from "vitest"

import { toPostCard } from "@/server/posts/cards"

const post = {
  id: "post-1",
  title: "Best sandwich shops",
  slug: "best-sandwich-shops",
  summary: "",
  coverImage: "",
  readMinutes: 5,
}

describe("the day on a post", () => {
  it("is the site's own, not the day it already was in London", () => {
    // 9 PM on 17 September in Toronto.
    const publishedAt = new Date("2026-09-18T01:00:00Z")
    expect(toPostCard({ ...post, publishedAt }, "America/Toronto")).toMatchObject({
      publishedAt,
      publishedOn: "Sep 17, 2026",
    })
    expect(toPostCard({ ...post, publishedAt }, "Europe/London").publishedOn).toBe("Sep 18, 2026")
  })
})
