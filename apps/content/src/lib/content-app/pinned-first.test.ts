import { expect, it } from "vitest"

import { pinnedFirst } from "@/lib/content-app/pinned-first"

it("puts the pinned rows on top and keeps the table's order in both halves", () => {
  const sorted = ["e", "d", "c", "b", "a"]
  const pins = new Set(["a", "d"])
  expect(pinnedFirst(sorted, (row) => pins.has(row))).toEqual(["d", "a", "e", "c", "b"])
  expect(sorted).toEqual(["e", "d", "c", "b", "a"])
})
