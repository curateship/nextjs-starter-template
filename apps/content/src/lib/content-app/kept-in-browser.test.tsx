// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { forgetKept, isString, keptKey, oneOf, readKept, useKept, useKeptOwner, writeKept } from "@/lib/content-app/kept-in-browser"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

type Shown = { value: string; set: (next: string) => void; forget: () => void; owner: string }
let shown: Shown | null = null
const show = (next: Shown) => {
  shown = next
}

function Box({ name, onShow }: { name: string; onShow: (next: Shown) => void }) {
  const owner = useKeptOwner()
  const [value, set, forget] = useKept(keptKey("words", owner, name), "start", isString)
  onShow({ value, set, forget, owner })
  return null
}

function draw(name = "v1") {
  const host = document.createElement("div")
  const root = createRoot(host)
  act(() => root.render(<Box name={name} onShow={show} />))
  return () => act(() => root.unmount())
}

beforeEach(() => localStorage.clear())
afterEach(() => {
  shown = null
})

describe("kept in this browser", () => {
  it("names what is kept, whose and what it belongs to, leaving out what is missing", () => {
    expect(keptKey("words", "u1", "v1", null, undefined)).toBe("content-kept:words:u1:v1")
  })

  it("keeps a value across the box being drawn again from nothing", () => {
    const close = draw()
    expect(shown?.value).toBe("start")
    act(() => shown?.set("half typed"))
    close()
    draw()
    expect(shown?.value).toBe("half typed")
  })

  it("keeps each video's words apart", () => {
    draw("v1")
    act(() => shown?.set("for v1"))
    draw("v2")
    expect(shown?.value).toBe("start")
  })

  it("forgets once sent, so the start value shows again", () => {
    draw()
    act(() => shown?.set("sent"))
    act(() => shown?.forget())
    expect(shown?.value).toBe("start")
    expect(localStorage.length).toBe(0)
  })

  it("is nobody's but a guest's with no router, and falls back when the kept value no longer reads", () => {
    draw()
    expect(shown?.owner).toBe("guest")
    localStorage.setItem(keptKey("words", "guest", "v1"), "{not json")
    draw()
    expect(shown?.value).toBe("start")
  })

  it("reads, writes and forgets outside a component, checking what it reads", () => {
    const key = keptKey("pick", "u1")
    writeKept(key, "tight")
    expect(readKept(key, oneOf(["gentle", "tight"]))).toBe("tight")
    expect(readKept(key, oneOf(["gentle"]))).toBeUndefined()
    forgetKept(key)
    expect(readKept(key, isString)).toBeUndefined()
  })
})
