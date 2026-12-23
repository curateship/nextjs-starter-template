import { describe, expect, it } from "vitest"

import { refusedFilesLine } from "@/lib/project/refused-files"

const big = "A file can be at most 10 MB."
const full = "This task has room for 2 more files."
const files = (count: number, reason: string) => Array.from({ length: count }, (_, n) => ({ name: `${n + 1}.png`, reason }))

describe("refusedFilesLine", () => {
  it("names every file refused for one reason together", () => {
    expect(refusedFilesLine(files(1, big))).toBe(`"1.png" wasn't added. ${big}`)
    expect(refusedFilesLine(files(3, big))).toBe(`"1.png", "2.png" and "3.png" weren't added. ${big}`)
  })

  it("keeps each reason with its own files", () => {
    expect(refusedFilesLine([{ name: "a.mov", reason: big }, { name: "b.png", reason: full }, { name: "c.mov", reason: big }])).toBe(
      `"a.mov" and "c.mov" weren't added. ${big} "b.png" wasn't added. ${full}`
    )
  })

  it("counts the rest once the list is long", () => {
    expect(refusedFilesLine(files(9, big))).toBe(`"1.png", "2.png", "3.png", "4.png", "5.png" and 4 more weren't added. ${big}`)
  })
})
