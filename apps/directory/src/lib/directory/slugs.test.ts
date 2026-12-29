import { expect, it } from "vitest"

import { slugFromTitle, slugProblem } from "@/lib/directory/slugs"

it("makes an address from a title", () => {
  expect(slugFromTitle(" Joe's Diner & Grill ")).toBe("joes-diner-grill")
  expect(slugFromTitle("多伦多")).toBe("")
})

it("never leaves a dash at the end when a long title is cut on one", () => {
  const slug = slugFromTitle(`${"a".repeat(159)} patios`)
  expect(slug).toBe("a".repeat(159))
  expect(slugProblem(slug)).toBeNull()
})
