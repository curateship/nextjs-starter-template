import { renderToStaticMarkup } from "react-dom/server"
import { expect, it } from "vitest"

import { ContactLink, contactHref } from "@/components/directory/contact-link"

/** What a stranger typed becomes a link only when it is one email or one phone number (task polish/38, Part 13). */

it("links one email and one phone number", () => {
  expect(contactHref(" ana@x.com ")).toBe("mailto:ana@x.com")
  expect(contactHref("o'neil+shop@x.co.uk")).toMatch(/^mailto:.*@x\.co\.uk$/)
  expect(contactHref("(416) 555-0134")).toBe("tel:4165550134")
  expect(contactHref("+1 416.555.0134 ext. 22")).toBe("tel:+14165550134;ext=22")
})

it.each([
  "ana@x.com,ben@x.com",
  "ana@x.com?bcc=ben@x.com",
  "ana@x.com&subject=hi",
  "javascript:alert(1)",
  "https://x.com",
  "ask for Ana",
  "12345",
  "416 555 0134 or 416 555 0199",
  "",
])("leaves %j as plain words", (typed) => {
  expect(contactHref(typed)).toBeNull()
})

it("says Not given for an empty one, and escapes the rest", () => {
  expect(renderToStaticMarkup(<ContactLink value="" />)).toBe("Not given")
  expect(renderToStaticMarkup(<ContactLink value="<b>Ana</b>" />)).toBe("&lt;b&gt;Ana&lt;/b&gt;")
  expect(renderToStaticMarkup(<ContactLink value="ana@x.com" />)).toContain('href="mailto:ana@x.com"')
})
