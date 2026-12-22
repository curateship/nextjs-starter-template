// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { ProfileBrowser, ProfileRow } from "@/lib/api/browser/profiles"

const api = vi.hoisted(() => ({
  loadProfileBrowser: vi.fn<(id: string) => Promise<ProfileBrowser>>(),
  profileJob: vi.fn(async () => {}),
  stopWaitingForBrowser: vi.fn(async () => {}),
}))
vi.mock("@/lib/api/browser/profiles", () => ({ ...api, getProfileErrorMessage: () => "failed" }))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: () => {}, useErrorToast: () => {} }))
// The three-panel frame's place reader, which the reopen buttons load with.
vi.mock("@tanstack/react-router", () => ({ getRouteApi: () => ({ useLoaderData: () => ({}) }), Link: () => null, useNavigate: () => () => {} }))

import { BrowserPanel } from "@/components/browser/browser-panel"
import { TooltipProvider } from "@/components/ui/tooltip"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

const profile = { id: "p1", name: "Persona", accounts: [{ id: "a1", platform: "reddit", handle: "", blocked: false }] } as unknown as ProfileRow

function browser(patch: Partial<ProfileBrowser>): ProfileBrowser {
  return { state: "opening", windowUrl: null, closing: false, checking: false, waitingFor: "program", lastError: "", ...patch }
}

/** A profile's browser in the middle panel: what it says while it waits, and the picture once it is open. */
describe("the browser panel", () => {
  let host: HTMLDivElement
  let root: Root
  const onBack = vi.fn()
  const onChanged = vi.fn(async () => {})

  beforeEach(() => {
    vi.clearAllMocks()
    host = document.createElement("div")
    document.body.append(host)
    root = createRoot(host)
  })

  afterEach(() => {
    act(() => root.unmount())
    host.remove()
    document.body.innerHTML = ""
  })

  async function show(state: ProfileBrowser) {
    api.loadProfileBrowser.mockResolvedValue(state)
    await act(async () => {
      root.render(
        <TooltipProvider>
          <BrowserPanel profile={profile} onBack={onBack} onChanged={onChanged} />
        </TooltipProvider>
      )
    })
    await act(async () => {})
    return document.body.textContent ?? ""
  }

  const button = (words: string) =>
    Array.from(document.querySelectorAll("button")).find(
      (one) => one.textContent?.trim() === words || one.getAttribute("aria-label") === words
    )

  it("says the server is building the browser while it does", async () => {
    const text = await show(browser({ waitingFor: "image" }))
    expect(text).toContain("The server is building the browser after an update.")
    expect(text).not.toContain("Waiting for the browser program")
  })

  it("still says it waits for the browser program", async () => {
    expect(await show(browser({ waitingFor: "program" }))).toContain("Waiting for the browser program to pick this up.")
  })

  // Polish/18 Part 4: the spinner turned for good beside "If this stays for more than a few seconds…".
  it("says the browser program is not running, with no spinner, and Stop waiting takes it back to stopped", async () => {
    const text = await show(browser({ waitingFor: "program-stopped" }))
    expect(text).toContain("The browser program is not running. The browser opens when it is back.")
    expect(document.querySelector(".animate-spin")).toBeNull()
    // A stop would only wait behind the open, so the header has none.
    expect(button("Stop the browser")).toBeUndefined()
    api.loadProfileBrowser.mockResolvedValue(browser({ state: "stopped", waitingFor: null }))
    await act(async () => button("Stop waiting")?.click())
    expect(api.stopWaitingForBrowser).toHaveBeenCalledWith("p1")
    expect(api.profileJob).not.toHaveBeenCalled()
    expect(document.body.textContent).toContain("The browser is not running.")
    expect(button("Open browser")).toBeDefined()
  })

  it("says the same of a stop left waiting behind that open, never Stopping", async () => {
    const text = await show(browser({ waitingFor: "program-stopped", closing: true }))
    expect(text).toContain("The browser program is not running.")
    expect(text).not.toContain("Stopping the browser.")
    expect(button("Stop waiting")).toBeDefined()
  })

  it("has a spinner and no Stop waiting while a running browser program has yet to pick it up", async () => {
    const text = await show(browser({ waitingFor: "program" }))
    expect(text).not.toContain("is not running")
    expect(document.querySelector(".animate-spin")).not.toBeNull()
    expect(button("Stop waiting")).toBeUndefined()
    expect(button("Stop the browser")).toBeDefined()
  })

  it("still says it waits for the container", async () => {
    expect(await show(browser({ waitingFor: "container" }))).toContain("Starting the browser.")
  })

  it("frames the window's address it is handed, Content's own on the live site", async () => {
    await show(browser({ state: "open", waitingFor: null, windowUrl: "/browser-window/s1/?usr=promo&pwd=content" }))
    expect(document.querySelector("iframe")?.getAttribute("src")).toBe("/browser-window/s1/?usr=promo&pwd=content")
    expect(document.querySelector("a[target=_blank]")?.getAttribute("href")).toBe("/browser-window/s1/?usr=promo&pwd=content")
  })

  it("says nothing about who is signed in or the keyboard button, and goes back to the list", async () => {
    const text = await show(browser({ state: "open", waitingFor: null, windowUrl: "/w/" }))
    expect(text).not.toContain("Reddit")
    expect(text).not.toContain("keyboard")
    await act(async () => button("Back to the profiles")?.click())
    expect(onBack).toHaveBeenCalledOnce()
  })

  it("takes the picture away as soon as a close is waiting", async () => {
    await show(browser({ state: "open", waitingFor: null, windowUrl: "/w/" }))
    api.loadProfileBrowser.mockResolvedValue(browser({ state: "open", waitingFor: null, windowUrl: "/w/", closing: true }))
    await act(async () => button("Stop the browser")?.click())
    expect(api.profileJob).toHaveBeenCalledWith("p1", "close")
    expect(document.querySelector("iframe")).toBeNull()
    expect(document.body.textContent).toContain("Stopping the browser.")
  })

  it("says why a stopped browser did not open, and opens it from here", async () => {
    expect(await show(browser({ state: "stopped", waitingFor: null, lastError: "The proxy failed its last test." }))).toContain(
      "The browser did not open. The proxy failed its last test."
    )
    api.loadProfileBrowser.mockResolvedValue(browser({}))
    await act(async () => button("Open browser")?.click())
    expect(api.profileJob).toHaveBeenCalledWith("p1", "open")
    expect(document.body.textContent).toContain("Waiting for the browser program")
  })

  it("offers Try again when the browser's state cannot be read", async () => {
    api.loadProfileBrowser.mockRejectedValue(new Error("no"))
    await act(async () => {
      root.render(
        <TooltipProvider>
          <BrowserPanel profile={profile} onBack={onBack} onChanged={onChanged} />
        </TooltipProvider>
      )
    })
    api.loadProfileBrowser.mockResolvedValue(browser({ state: "stopped", waitingFor: null }))
    await act(async () => button("Try again")?.click())
    expect(document.body.textContent).toContain("The browser is not running.")
  })
})
