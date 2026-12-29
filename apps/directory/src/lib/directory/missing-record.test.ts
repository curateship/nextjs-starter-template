import { expect, it } from "vitest"

import { missingHead, missingWords } from "@/lib/directory/missing-record"


it("names what is missing in the browser tab, for a missing record only", () => {
  const error = { isNotFound: true, data: { missing: "job", site: "Eat Drink Toronto" } }
  expect(missingHead({ status: "notFound", error })).toEqual({
    meta: [{ title: "That job isn't here · Eat Drink Toronto" }],
  })
  // A page that broke, and a list that is switched off, say nothing of the kind.
  expect(missingHead({ status: "error", error })).toEqual({})
  expect(missingHead({ status: "notFound", error: { isNotFound: true } })).toEqual({})
})

it("has words for the five kinds and no others", () => {
  expect(missingWords({ missing: "promotion" })?.list).toBe("/deals")
  for (const data of [undefined, null, {}, { missing: "post" }, { missing: "toString" }, { missing: 3 }]) {
    expect(missingWords(data)).toBeNull()
  }
})
