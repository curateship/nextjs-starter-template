import * as React from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { expect, it, vi } from "vitest"

vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, params, children, className }: { to: string; params?: { slug: string } } & React.ComponentProps<"a">) => (
    <a href={params ? to.replace("$slug", params.slug) : to} className={className}>
      {children}
    </a>
  ),
}))
vi.mock("@/lib/branding", () => ({ usePublicHeader: () => ({ sticky: true }) }))

import { PostBody } from "@/components/posts/public/post-body"
import type { PublicListingCard } from "@/lib/api/directory/public"
import { cleanPostDocument } from "@/lib/posts/post-blocks"
import { placesInPost } from "@/lib/posts/post-places"

/** The numbers and the places list follow what a reader can see, not what is in the words. */

const ids = ["a", "b", "c"].map((letter) => letter.repeat(8) + "-1111-4111-8111-111111111111") as [string, string, string]
const place = (id: string, title: string) =>
  ({ id, title, slug: title.toLowerCase(), metaDescription: "", rating: null, featuredImage: "", address: "", category: null }) as PublicListingCard
const card = (listingId: string) => ({ type: "listingCard", attrs: { listingId, size: "small", numbered: true } })
const line = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] })

it("numbers only the places readers can see, and gives each its spot to jump to once", () => {
  const body = cleanPostDocument({ type: "doc", content: [card(ids[0]), card(ids[1]), line("Between."), card(ids[2]), card(ids[0])] })
  // The second place is a draft, so it is not among the cards.
  const cards = [place(ids[2], "Tacos"), place(ids[0], "Pizza")]
  const markup = renderToStaticMarkup(<PostBody body={body} listingCards={cards} />)

  const numbers = [...markup.matchAll(/tabular-nums">(\d+)</g)].map((match) => match[1])
  expect(numbers).toEqual(["1", "2", "3"])
  expect(markup.match(/id="place-pizza"/g)).toHaveLength(1)
  expect(markup.indexOf("Between.")).toBeLessThan(markup.indexOf("place-tacos"))
  expect(placesInPost(body, cards).map((each) => each.title)).toEqual(["Pizza", "Tacos"])
})

it("puts the sign-up box where its block is, and nothing there while the site has none", () => {
  const body = cleanPostDocument({ type: "doc", content: [line("Before."), { type: "postSignUp" }, line("After.")] })
  const markup = renderToStaticMarkup(<PostBody body={body} listingCards={[]} signUp={<i>Join</i>} wordsClassName="big" />)
  expect(markup.indexOf("Before.")).toBeLessThan(markup.indexOf("Join"))
  expect(markup.indexOf("Join")).toBeLessThan(markup.indexOf("After."))
  expect(markup).not.toContain('class="big"><i>')
  expect(renderToStaticMarkup(<PostBody body={body} listingCards={[]} />)).not.toContain("Join")
})
