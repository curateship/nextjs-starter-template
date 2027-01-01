import { expect, it } from "vitest"

import { namedMoney } from "@/lib/directory/named-money"

it("names the currency of every price", () => {
  expect(namedMoney(4000, "cad")).toBe("$40 CAD")
  expect(namedMoney(20050, "usd")).toBe("$200.50 USD")
  // No symbol of its own, so the code is said once.
  expect(namedMoney(500, "chf")).toBe("5 CHF")
})
