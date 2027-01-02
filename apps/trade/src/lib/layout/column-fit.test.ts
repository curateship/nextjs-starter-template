import { expect, it } from "vitest"

import { columnsThatFit } from "@/lib/layout/column-fit"

it("keeps 220px for the name, then gives the columns what is left, in order", () => {
  expect(columnsThatFit([120, 120, 120], 220 + 80 + 240, 80)).toEqual([0, 1])
  expect(columnsThatFit([120, 120, 120], 220 + 80 + 239, 80)).toEqual([0])
  expect(columnsThatFit([120, 120, 120], 2000, 80)).toEqual([0, 1, 2])
})

it("never lets a later, smaller column jump the one before it", () => {
  expect(columnsThatFit([300, 60], 220 + 250, 0)).toEqual([])
  expect(columnsThatFit([300, 60], 579, 0)).toEqual([0])
})

it("gives the column the list is sorted by its room first, in its own place", () => {
  expect(columnsThatFit([120, 120, 120], 220 + 250, 0, 2)).toEqual([0, 2])
  expect(columnsThatFit([120, 120, 120], 220 + 250, 0, -1)).toEqual([0, 1])
})

it("shows names alone on a phone", () => {
  expect(columnsThatFit([60], 390, 0, 0)).toEqual([])
})
