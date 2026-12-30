// @vitest-environment jsdom

import { act } from "react"
import { createRoot } from "react-dom/client"
import { describe, expect, it, vi } from "vitest"

import { useRowSaves } from "@/lib/hooks/use-row-saves"

type Fields = { subdomain: string; customDomain: string }

function mounted() {
  let save!: ReturnType<typeof useRowSaves<Fields>>
  function Table() {
    save = useRowSaves<Fields>()
    return null
  }
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
  act(() => createRoot(document.createElement("div")).render(<Table />))
  return save
}

describe("two quick changes to one row", () => {
  it("saves in order, the second with what the first changed", async () => {
    const save = mounted()
    const sent: Partial<Fields>[] = []
    const send = async (changed: Partial<Fields>) => {
      await Promise.resolve()
      sent.push(changed)
    }
    await Promise.all([save("a", { subdomain: "new" }, send), save("a", { customDomain: "new.com" }, send)])
    expect(sent).toEqual([{ subdomain: "new" }, { subdomain: "new", customDomain: "new.com" }])

    // Both are in the row on screen by now, so a later change carries neither.
    await save("a", { subdomain: "later" }, send)
    expect(sent.at(-1)).toEqual({ subdomain: "later" })
  })

  it("does not carry one that failed, or one from another row", async () => {
    const save = mounted()
    const send = vi.fn(async () => {})
    const taken = save("a", { subdomain: "taken" }, async () => {
      throw new Error("taken")
    })
    const after = save("a", { customDomain: "new.com" }, send)
    const other = save("b", { subdomain: "b" }, send)
    await expect(taken).rejects.toThrow("taken")
    await Promise.all([after, other])
    expect(send.mock.calls).toEqual(expect.arrayContaining([[{ customDomain: "new.com" }], [{ subdomain: "b" }]]))
  })
})
