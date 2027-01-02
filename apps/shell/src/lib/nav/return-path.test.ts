import { expect, it } from "vitest"

import { toLinkProps } from "@/lib/nav/nav-href"
import { safeRedirectPath } from "@/lib/nav/redirect-path"
import { withReturnPath } from "@/lib/nav/return-path"

it("carries the whole address of the page, and survives the trip", () => {
  const here = "/events?when=this-week&q=a%26b#map"
  const link = toLinkProps(withReturnPath("/login", here))
  expect(link.to).toBe("/login")
  expect(safeRedirectPath((link.search as { redirect: string }).redirect)).toBe(here)
  expect(withReturnPath("/register", "/")).toBe("/register?redirect=%2F")
})

it("never goes back to a signed-out page", () => {
  expect(withReturnPath("/login", "/reset-password?token=abc")).toBe("/login")
  expect(withReturnPath("/register", "/login")).toBe("/register")
})

it("leaves every other saved address alone", () => {
  for (const href of ["/join", "https://example.com/login", "/login?redirect=/plans"]) {
    expect(withReturnPath(href, "/events")).toBe(href)
  }
})
