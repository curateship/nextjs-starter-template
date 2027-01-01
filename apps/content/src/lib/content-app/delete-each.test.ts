import { describe, expect, it, vi } from "vitest"

import { deleteEach, deleteOneByOne } from "./delete-each"

const words = (error: unknown) => (error instanceof Error ? error.message : "no")

describe("deleting several at once", () => {
  it("asks for them together, and one by one only when that is refused", async () => {
    const remove = vi.fn(async (ids: string[]) => {
      if (ids.includes("b")) throw new Error("A step is being made.")
    })
    expect(await deleteEach(["a", "b", "c"], remove, words)).toEqual({ done: ["a", "c"], same: [], kept: [{ id: "b", reason: "A step is being made" }] })
    expect(remove.mock.calls.map(([ids]) => ids)).toEqual([["a", "b", "c"], ["a"], ["b"], ["c"]])
  })

  it("asks for each once where the server takes one at a time, so one refusal never names a deleted one", async () => {
    const remove = vi.fn(async (id: string) => {
      if (id === "b") throw new Error("Flow not found")
    })
    expect(await deleteOneByOne(["a", "b", "c"], remove, words)).toEqual({ done: ["a", "c"], same: [], kept: [{ id: "b", reason: "Flow not found" }] })
    expect(remove).toHaveBeenCalledTimes(3)
  })

  it("leaves a single one's refusal to whoever asked", async () => {
    await expect(deleteOneByOne(["a"], async () => Promise.reject(new Error("Gone")), words)).rejects.toThrow("Gone")
    await expect(deleteEach(["a"], async () => Promise.reject(new Error("Gone")), words)).rejects.toThrow("Gone")
  })
})
