import { describe, expect, it } from "vitest"

import { hasPlate, inUnit, unusualPlates, USUAL_PLATES } from "@/lib/fitness/plates"
import { toKg } from "@/lib/fitness/weights"

describe("the plates somebody has (Tyler, 1 Jan 2027, pick 76)", () => {
  const kg = { unit: "kg" as const, barKg: 20, stepKg: 2.5, platesKg: [25, 20, 15, 10, 5, 2.5, 1.25] }

  it("swaps the usual bar, jump and plates with the unit, there and back", () => {
    const pounds = { ...kg, ...inUnit(kg, "lb") }
    expect(pounds.barKg).toBeCloseTo(toKg(45, "lb"))
    expect(pounds.platesKg).toHaveLength(6)
    expect(unusualPlates(pounds.platesKg, "lb")).toEqual([])
    expect({ ...pounds, ...inUnit(pounds, "kg") }).toEqual(kg)
  })

  it("keeps what was typed on purpose", () => {
    expect(inUnit({ ...kg, barKg: 15, platesKg: [20, 7.5] }, "lb")).toEqual({ unit: "lb", stepKg: toKg(5, "lb") })
    expect(inUnit(kg, "kg")).toEqual({})
  })

  it("knows a pound plate kept in kilograms, rounded or not", () => {
    expect(hasPlate([20.41], 45, "lb")).toBe(true)
    expect(hasPlate([20], 45, "lb")).toBe(false)
    expect(unusualPlates([25, 7.5], "kg")).toEqual([7.5])
    expect(USUAL_PLATES.kg.every((plate) => unusualPlates([plate], "kg").length === 0)).toBe(true)
  })
})
