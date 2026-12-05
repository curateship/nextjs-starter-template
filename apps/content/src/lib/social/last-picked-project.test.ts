// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest"

import { comeBackStep, readLastPickedProject, rememberPickedProject } from "@/lib/social/last-picked-project"

afterEach(() => {
  window.localStorage.clear()
  vi.restoreAllMocks()
})

describe("the Projects table's last picked project", () => {
  it("keeps one per person in this browser", () => {
    rememberPickedProject("tyler", "six-city")
    rememberPickedProject("guest", "flowfly")
    rememberPickedProject("tyler", "eating-pov")
    expect(readLastPickedProject("tyler")).toBe("eating-pov")
    expect(readLastPickedProject("guest")).toBe("flowfly")
    expect(readLastPickedProject("nobody")).toBeNull()
  })

  it("starts on the first row when the browser blocks storage", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked")
    })
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked")
    })
    expect(() => rememberPickedProject("tyler", "six-city")).not.toThrow()
    expect(readLastPickedProject("tyler")).toBeNull()
  })
})

describe("coming back to the Projects table", () => {
  const ids = ["eating-pov", "flowfly", "six-city"]

  it("asks for the remembered project over a stale open one, until it shows", () => {
    expect(comeBackStep("six-city", "eating-pov", ids)).toEqual({ ask: "six-city", comingBack: "six-city" })
    expect(comeBackStep("six-city", undefined, ids)).toEqual({ ask: "six-city", comingBack: "six-city" })
    expect(comeBackStep("six-city", "six-city", ids)).toEqual({ ask: null, comingBack: null })
  })

  it("stops asking once it has shown, so picking another row sticks", () => {
    expect(comeBackStep(null, "flowfly", ids)).toEqual({ ask: null, comingBack: null })
  })

  it("opens the first row when the remembered project is gone", () => {
    expect(comeBackStep("deleted", undefined, ids)).toEqual({ ask: "eating-pov", comingBack: null })
    expect(comeBackStep("deleted", "flowfly", ids)).toEqual({ ask: null, comingBack: null })
  })

  it("keeps the open project when nothing is remembered, and asks nothing of an empty list", () => {
    expect(comeBackStep(null, "flowfly", ids)).toEqual({ ask: null, comingBack: null })
    expect(comeBackStep(null, undefined, [])).toEqual({ ask: null, comingBack: null })
  })
})
