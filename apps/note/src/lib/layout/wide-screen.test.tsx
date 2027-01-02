// @vitest-environment jsdom
import { act } from "react"
import { createRoot, hydrateRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { useWideScreen } from "@/lib/layout/wide-screen"

const WIDE_COOKIE = "custom-shell-wide"

// Vitest has no build step to pick a side, so the test takes the browser's.
vi.mock("@tanstack/react-start", () => ({
  createIsomorphicFn: () => ({ server: () => ({ client: (read: () => boolean) => read }) }),
}))

let root: Root
let host: HTMLElement
let isWide: boolean
let fullscreen: Element | null
let crossed: () => void

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
  vi.useFakeTimers()
  isWide = false
  fullscreen = null
  vi.stubGlobal("matchMedia", () => ({
    get matches() {
      return isWide
    },
    addEventListener: (_: string, listener: () => void) => (crossed = listener),
    removeEventListener: () => undefined,
  }))
  Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => fullscreen })
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  act(() => root.render(<Layout />))
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
  Reflect.deleteProperty(document, "fullscreenElement")
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function Layout() {
  return <p>{useWideScreen() ? "wide" : "narrow"}</p>
}

/** The window crosses 1280px. */
function resizeTo(wide: boolean) {
  isWide = wide
  act(() => crossed())
}

function setFullscreen(element: Element | null) {
  fullscreen = element
  act(() => void document.dispatchEvent(new Event("fullscreenchange")))
}

it("follows the window across 1280px", () => {
  expect(host.textContent).toBe("narrow")
  resizeTo(true)
  expect(host.textContent).toBe("wide")
  resizeTo(false)
  expect(host.textContent).toBe("narrow")
})

it("keeps the narrow layout while a video is full screen and after it", () => {
  // The order a real Chromium does it in: the element first, the width next.
  fullscreen = document.createElement("iframe")
  resizeTo(true)
  setFullscreen(fullscreen)
  expect(host.textContent).toBe("narrow")

  // Coming out, the page is still as wide as the screen for a moment.
  setFullscreen(null)
  expect(host.textContent).toBe("narrow")
  resizeTo(false)
  act(() => void vi.advanceTimersByTime(5000))
  expect(host.textContent).toBe("narrow")
})

it("measures again once full screen is over, for a window that changed behind it", () => {
  setFullscreen(document.createElement("video"))
  resizeTo(true)
  setFullscreen(null)
  act(() => void vi.advanceTimersByTime(5000))
  expect(host.textContent).toBe("wide")
})

it("starts a late part of the page as the server drew it, though an earlier one has measured since", async () => {
  vi.resetModules()
  // A phone's first visit: no cookie, so the server draws every part wide.
  document.cookie = `${WIDE_COOKIE}=; path=/; max-age=0`
  const { useWideScreen: fresh } = await import("@/lib/layout/wide-screen")
  const drawn: string[] = []
  const Part = () => {
    const words = fresh() ? "wide" : "narrow"
    drawn.push(words)
    return <p>{words}</p>
  }
  const wrong = vi.fn()
  const part = () => {
    const at = document.createElement("div")
    at.innerHTML = "<p>wide</p>"
    let started!: Root
    act(() => void (started = hydrateRoot(at, <Part />, { onRecoverableError: wrong })))
    return { at, started }
  }
  const first = part()
  expect(document.cookie).toContain(`${WIDE_COOKIE}=0`)
  drawn.length = 0
  const late = part()
  expect(drawn[0]).toBe("wide")
  expect(late.at.textContent).toBe("narrow")
  expect(wrong).not.toHaveBeenCalled()

  // Something opened afterwards has no server drawing to match, so it is right at once.
  drawn.length = 0
  const opened = createRoot(document.createElement("div"))
  act(() => opened.render(<Part />))
  expect(new Set(drawn)).toEqual(new Set(["narrow"]))
  act(() => [first.started, late.started, opened].forEach((each) => each.unmount()))
})
