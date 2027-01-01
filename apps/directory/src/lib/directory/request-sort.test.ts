import { expect, it } from "vitest"

import { requestSortOf, sortRequests } from "@/lib/directory/request-sort"

const need = (id: string, name: string, day: number) => ({ id, name, waitingSince: new Date(`2099-01-0${day}T12:00:00Z`) })

it("keeps the most urgent first until a heading is clicked, then sorts what was already read", () => {
  const needs = [need("a", "Zoe", 4), need("b", "Abe", 9), need("c", "Moe", 1)]
  const ids = (sort?: "name" | "waited", direction?: "asc" | "desc") => sortRequests(needs, { sort, direction }).map((each) => each.id).join("")
  expect([ids(), ids("name"), ids("name", "desc"), ids("waited"), ids("waited", "desc")]).toEqual(["abc", "bca", "acb", "cab", "bac"])
})

it("starts with the longest wait, or the newest once answered ones show", () => {
  expect(requestSortOf({})).toEqual({ sort: "waited", direction: "asc" })
  expect(requestSortOf({}, true)).toEqual({ sort: "waited", direction: "desc" })
  // A column of another list, left in the address.
  expect(requestSortOf({ sort: "views", direction: "desc" })).toEqual({ sort: "waited", direction: "desc" })
})
