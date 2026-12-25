// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { InstagramEmbed } from "./instagram-embed"

/** The width of the panel the frame is drawn in. */
let panel = 318
let root: Root | null = null
let host: HTMLDivElement

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} })
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(() => panel)
})

afterEach(() => {
  act(() => root?.unmount())
  host.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function draw(width: number) {
  panel = width
  act(() => root?.render(<InstagramEmbed code="DhOsVxiAYZP" kind="reel" title="A reel" />))
  return host.querySelector("iframe")!
}

const say = (frame: HTMLIFrameElement, data: unknown, origin = "https://www.instagram.com", source: Window | null = frame.contentWindow) =>
  act(() => void window.dispatchEvent(new MessageEvent("message", { data, origin, source })))

const measure = (height: number) => JSON.stringify({ type: "MEASURE", details: { height } })

describe("Instagram's embed", () => {
  it("is as tall as Instagram says the post needs", () => {
    const frame = draw(318)
    expect(frame.style.height).toBe("606px")
    say(frame, measure(640))
    expect(frame.style).toMatchObject({ width: "318px", height: "640px", transform: "" })
    expect(frame.parentElement?.style.height).toBe("640px")
  })

  it("shrinks the whole post in a panel narrower than Instagram draws it", () => {
    const frame = draw(125)
    say(frame, measure(520))
    expect(frame.style).toMatchObject({ width: "250px", height: "520px", transform: "scale(0.5)" })
    expect(frame.parentElement?.style.height).toBe("260px")
  })

  it("listens to nobody but its own frame on Instagram", () => {
    const frame = draw(318)
    say(frame, measure(900), "https://example.com")
    say(frame, measure(900), "https://www.instagram.com", window)
    say(frame, "not data")
    say(frame, JSON.stringify({ type: "LOADING", details: {} }))
    say(frame, measure(99_999))
    expect(frame.style.height).toBe("606px")
  })
})
