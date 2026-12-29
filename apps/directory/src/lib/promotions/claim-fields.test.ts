import { expect, it } from "vitest"

import { codesClaimedText } from "@/lib/promotions/claim-fields"

const code = (used = false) => ({ usedAt: used ? new Date() : null })

it("says how many codes are claimed, and how many of those were used", () => {
  expect(codesClaimedText([code(true), code(), code()], 5)).toBe("3 of 5 codes claimed, 1 used")
  expect(codesClaimedText([code(true)], null)).toBe("1 code claimed, 1 used")
  expect(codesClaimedText([], 5)).toBe("0 of 5 codes claimed")
  expect(codesClaimedText([], null)).toBe("No codes claimed yet")
})
