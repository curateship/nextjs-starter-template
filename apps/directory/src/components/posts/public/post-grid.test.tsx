import * as React from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

// A real Link needs a router, and this is about the card's own layout.
vi.mock("@tanstack/react-router", () => ({
  Link: ({
    to,
    params,
    children,
    ...rest
  }: {
    to: string
    params: { slug: string }
  } & React.ComponentProps<"a">) => (
    <a href={to.replace("$slug", params.slug)} {...rest}>
      {children}
    </a>
  ),
}))

import { PostGrid } from "@/components/posts/public/post-grid"
import type { PublicPostCard } from "@/lib/api/posts/public"

const base: PublicPostCard = {
  id: "post-1",
  title: "Toronto's Best Sandwich Shops",
  slug: "best-sandwich-shops",
  summary: "Where to find the city's best sandwiches.",
  coverImage: "https://media.test/sandwich.jpg",
  publishedAt: new Date("2026-09-18T01:00:00.000Z"),
  publishedOn: "Sep 17, 2026",
  readMinutes: 5,
  coverFocus: { x: 50, y: 50 },
  kind: null,
  category: { name: "Best of", slug: "best-of" },
  tag: null,
}

function markupOf(post: PublicPostCard) {
  return renderToStaticMarkup(
    <PostGrid posts={[post]} siteName="Eat Drink Toronto" emptyMessage="none" />
  )
}

describe("post card", () => {
  it("puts the category, the read time and the site name on the photo", () => {
    const markup = markupOf(base)

    expect(markup).toContain("Best of")
    expect(markup).toContain("5 min read")
    expect(markup).toContain("Eat Drink Toronto")
    expect(markup).toContain("Sep 17, 2026")
    expect(markup).toContain("/api/v1/media/resized?src=")
  })

  it("keeps both chips above the title when a post has no photo", () => {
    const markup = markupOf({ ...base, coverImage: "" })

    expect(markup).not.toContain("<img")
    expect(markup).toContain("Best of")
    expect(markup).toContain("5 min read")
    expect(markup).toContain("Eat Drink Toronto")
  })

  it("drops the category pill when a post is in no category", () => {
    const markup = markupOf({ ...base, category: null })

    expect(markup).not.toContain("Best of")
    expect(markup).toContain("5 min read")
  })

  it("names the kind before the category, and says New", () => {
    const markup = markupOf({ ...base, kind: { name: "Opening", slug: "opening", color: "red" }, tag: "new" })

    expect(markup).toContain("Opening")
    expect(markup).not.toContain("Best of")
    expect(markup).toContain(">New<")
  })

  it("draws rows with a photo, and titles with none", () => {
    const grid = (look: "row" | "title") =>
      renderToStaticMarkup(<PostGrid posts={[base]} siteName="Eat Drink Toronto" emptyMessage="none" look={look} />)

    expect(grid("row")).toContain("<img")
    expect(grid("title")).not.toContain("<img")
    expect(grid("title")).toContain("Best of")
  })

  it("draws the first post large once, and numbers the parts of a series", () => {
    const second = { ...base, id: "post-2", slug: "second", title: "Second" }
    const lead = renderToStaticMarkup(<PostGrid posts={[base, second]} siteName="Site" emptyMessage="none" lead />)
    expect(lead.match(/best-sandwich-shops/g)).toHaveLength(1)
    expect(lead).toContain("Second")

    const parts = renderToStaticMarkup(<PostGrid posts={[base, second]} siteName="Site" emptyMessage="none" look="row" parts />)
    expect(parts).toContain("Part 1")
    expect(parts).toContain("Part 2")
  })

  it("keeps the picked spot of a cover in view", () => {
    expect(markupOf({ ...base, coverFocus: { x: 20, y: 80 } })).toContain("object-position:20% 80%")
    expect(markupOf(base)).not.toContain("object-position")
  })

  it("says what it was given when there is nothing to draw", () => {
    const markup = renderToStaticMarkup(
      <PostGrid posts={[]} siteName="Eat Drink Toronto" emptyMessage="none" />
    )

    expect(markup).toContain("none")
  })
})
