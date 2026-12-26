// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, describe, expect, it } from "vitest"

import { useSlidingPill } from "@/lib/hooks/use-sliding-pill"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

let root: Root | null = null
afterEach(() => {
  act(() => root?.unmount())
  document.body.innerHTML = ""
})

function Row() {
  const { trackRef, trackProps, pillProps } = useSlidingPill<HTMLDivElement>({
    selected: '[aria-pressed="true"]',
    observe: "button",
    attributes: ["aria-pressed"],
  })
  return (
    <div ref={trackRef} {...trackProps}>
      <span data-testid="pill" {...pillProps} />
      <button type="button" aria-pressed>
        One
      </button>
    </div>
  )
}

describe("the sliding pill", () => {
  it("is solid once placed and slides without ever fading, so a row never blinks as it appears", async () => {
    const host = document.createElement("div")
    document.body.append(host)
    root = createRoot(host)
    act(() => root?.render(<Row />))
    // Placed, and not sliding yet: with no transition named, its duration would fade it in.
    const first = document.querySelector("[data-testid=pill]")!.className.split(" ")
    expect(first).toContain("opacity-100")
    expect(first).toContain("transition-none")
    // Sliding is switched on a frame after the first placement.
    await act(async () => {
      await new Promise((done) => requestAnimationFrame(done))
    })
    const classes = document.querySelector("[data-testid=pill]")!.className.split(" ")
    expect(classes).toContain("opacity-100")
    expect(classes).not.toContain("transition-none")
    const moves = classes.find((each) => each.startsWith("transition-["))
    expect(moves).toContain("left")
    expect(moves).not.toContain("opacity")
  })
})
