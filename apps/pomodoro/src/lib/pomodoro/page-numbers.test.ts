import { describe, expect, it } from "vitest"

import { pageNumbers } from "@/lib/pomodoro/page-numbers"

const shown = (page: number, pages: number) =>
  pageNumbers(page - 1, pages)
    .map((number) => (number === null ? "…" : number + 1))
    .join(" ")

describe("pageNumbers", () => {
  it("shows every page of a short list", () => {
    expect(shown(1, 2)).toBe("1 2")
    expect(shown(4, 7)).toBe("1 2 3 4 5 6 7")
  })

  it("shortens a long list around the page you are on", () => {
    expect(shown(1, 40)).toBe("1 2 3 … 40")
    expect(shown(2, 40)).toBe("1 2 3 … 40")
    expect(shown(20, 40)).toBe("1 … 19 20 21 … 40")
    expect(shown(40, 40)).toBe("1 … 38 39 40")
  })

  it("never leaves out a single page", () => {
    expect(shown(4, 40)).toBe("1 2 3 4 5 … 40")
    expect(shown(37, 40)).toBe("1 … 36 37 38 39 40")
  })
})
