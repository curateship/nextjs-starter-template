import { expect, it } from "vitest"

import { comparedText } from "@/lib/real-estate/real-estate-compare"

const home = (ended = "", deal: "sale" | "rent" = "sale") => ({ deal, ended })

it("never calls a home that is gone for sale", () => {
  expect(comparedText([home(), home()])).toBe("2 properties for sale")
  expect(comparedText([home("", "rent")])).toBe("1 property for rent")
  expect(comparedText([home("Sold")])).toBe("1 property, sold")
  expect(comparedText([home(), home("Sold"), home()])).toBe("3 properties, 1 sold")
  expect(comparedText([home("Sold"), home("No longer available"), home("Sold")])).toBe(
    "3 properties, 2 sold, 1 no longer available"
  )
  expect(comparedText([])).toBe("")
})
