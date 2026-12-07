import * as React from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

// A real Link needs a router, and this is about the card's own marks.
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

import { DealGrid } from "@/components/promotions/public/deal-grid"
import type { DealCardView } from "@/lib/promotions/deal-content"

const pasta: DealCardView = {
  id: "deal-1",
  slug: "two-for-one-pasta-tuesdays",
  title: "Two-for-one pasta Tuesdays",
  headline: "2 for 1",
  coverImage: "https://media.test/pasta.jpg",
  listingTitle: "43 Down",
  listingImage: "",
  daysText: "No end date",
  nowText: null,
  badge: { tone: "now", text: "On now" },
}

describe("a deal card's Featured badge", () => {
  it("shows on a deal the Deals page pins, beside its On now tag", () => {
    const markup = renderToStaticMarkup(
      <DealGrid deals={[{ ...pasta, featured: true }]} />
    )
    expect(markup).toContain("Featured")
    expect(markup).toContain("On now")
  })

  it("is absent on any other deal, and wherever nothing says featured", () => {
    expect(
      renderToStaticMarkup(<DealGrid deals={[{ ...pasta, featured: false }]} />)
    ).not.toContain("Featured")
    expect(renderToStaticMarkup(<DealGrid deals={[pasta]} />)).not.toContain(
      "Featured"
    )
  })
})
