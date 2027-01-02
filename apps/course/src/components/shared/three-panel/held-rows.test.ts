import { expect, it } from "vitest"

import { heldOrder } from "@/components/shared/three-panel/held-rows"

/** A changed row stays where it is until somebody sorts, filters or leaves the list. */
it("keeps every row where it was, however the server now orders them", () => {
  expect(heldOrder(["a", "b", "c"], ["c", "a", "b"], () => false)).toEqual(["a", "b", "c"])
})

it("puts a new row after the one it follows on the server, and first when it is first there", () => {
  expect(heldOrder(["a", "b"], ["a", "new", "b"], () => false)).toEqual(["a", "new", "b"])
  expect(heldOrder(["a", "b"], ["new", "b", "a"], () => false)).toEqual(["new", "a", "b"])
})

it("drops a row that is gone, and keeps one only changed out of the list", () => {
  expect(heldOrder(["a", "b", "c"], ["c"], (id) => id === "b")).toEqual(["b", "c"])
})
