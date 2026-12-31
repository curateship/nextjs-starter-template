// @vitest-environment jsdom

import { act } from "react"
import { createRoot, hydrateRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { collapseStorageKey, useRememberedCollapse } from "@/lib/remembered-choice"

const KEY = collapseStorageKey.settingsCard("test-band")
let seen: boolean[] = []

function Band() {
  const [open] = useRememberedCollapse(KEY)
  seen.push(open)
  return <p>{open ? "open" : "folded"}</p>
}

describe("a remembered fold", () => {
  let box: HTMLDivElement
  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    window.localStorage.setItem(KEY, "closed")
    seen = []
    box = document.body.appendChild(document.createElement("div"))
  })
  afterEach(() => {
    box.remove()
    window.localStorage.clear()
  })

  it("is folded from the first frame when it is drawn after the page loaded, such as a dropdown's tab", () => {
    const root = createRoot(box)
    act(() => root.render(<Band />))
    expect(seen).not.toContain(true)
    expect(box.textContent).toBe("folded")
    act(() => root.unmount())
  })

  it("starts as the server drew it on a page load, then folds", () => {
    box.innerHTML = renderToString(<Band />)
    expect(box.textContent).toBe("open")
    seen = []
    const problems: unknown[] = []
    let root!: ReturnType<typeof hydrateRoot>
    act(() => {
      root = hydrateRoot(box, <Band />, { onRecoverableError: (error) => problems.push(error) })
    })
    expect(seen[0]).toBe(true)
    expect(box.textContent).toBe("folded")
    expect(problems).toEqual([])
    act(() => root.unmount())
  })
})
