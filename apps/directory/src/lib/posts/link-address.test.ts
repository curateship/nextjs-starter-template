import { expect, it } from "vitest"

import { isSafeWrittenPageLink } from "@/lib/pages/written-page-body"
import { linkAddress } from "@/lib/posts/link-address"

/** Task polish/21, Part 12: what the Link box in a post saves for what was typed. */

it.each([
  ["example.com", "https://example.com"],
  [" www.joes-diner.co.uk/menu?day=1#lunch ", "https://www.joes-diner.co.uk/menu?day=1#lunch"],
  ["example.com:8080", "https://example.com:8080"],
  ["café.example", "https://café.example"],
  ["joe@diner.com", "mailto:joe@diner.com"],
  ["https://example.com/a b", "https://example.com/a b"],
  ["http://192.168.1.1", "http://192.168.1.1"],
  ["mailto:joe@diner.com", "mailto:joe@diner.com"],
  ["tel:+14165550199", "tel:+14165550199"],
  ["/posts/best-bakeries", "/posts/best-bakeries"],
])("saves %s as %s, which a post keeps", (typed, saved) => {
  expect(linkAddress(typed)).toBe(saved)
  expect(isSafeWrittenPageLink(saved)).toBe(true)
})

it.each(["", "   ", "best bakeries", "example", "example.", ".com", "416-555-0199", "https://", "mailto:", "javascript:alert(1)", "javascript:alert(1)//a@b.com", "data:text/html,hi", "ftp://example.com"])(
  "refuses %j",
  (typed) => expect(linkAddress(typed)).toBeNull()
)
