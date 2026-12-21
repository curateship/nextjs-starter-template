import { describe, expect, it } from "vitest"

import { byStatus } from "./by-status"

describe("the grid's status groups", () => {
  it("runs Draft to Archived, keeps each group's own order, and leaves out a status with nothing in it", () => {
    const rows = [
      { id: "a", status: "posted" as const },
      { id: "b", status: "draft" as const },
      { id: "c", status: "uploaded" as const },
      { id: "d", status: "draft" as const },
    ]
    expect(byStatus(rows, (row) => row.status).map((group) => [group.status, group.rows.map((row) => row.id)])).toEqual([
      ["draft", ["b", "d"]],
      ["uploaded", ["c"]],
      ["posted", ["a"]],
    ])
  })
})
