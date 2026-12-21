// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { ProfileBrowser, ProfileRow } from "@/lib/api/browser/profiles"

const api = vi.hoisted(() => ({
  loadProfileBrowser: vi.fn<(id: string) => Promise<ProfileBrowser>>(),
  profileJob: vi.fn(async () => {}),
}))
vi.mock("@/lib/api/browser/profiles", () => ({ ...api, getProfileErrorMessage: () => "failed" }))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: () => {} }))

import { BrowserWindowDialog } from "@/components/browser/browser-window-dialog"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

const profile = { id: "p1", name: "Persona", accounts: [], closing: false } as unknown as ProfileRow

function browser(patch: Partial<ProfileBrowser>): ProfileBrowser {
  return { state: "opening", windowUrl: null, checking: false, waitingFor: "program", lastError: "", ...patch }
}

/** The profile's browser window: what it says while it waits, and the picture once it is open. */
describe("the browser window", () => {
  let host: HTMLDivElement
  let root: Root

  beforeEach(() => {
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
      root.render(<BrowserWindowDialog profile={profile} onClose={() => {}} onChanged={async () => {}} />)
    })
    await act(async () => {})
    return document.body.textContent ?? ""
  }

  it("says the server is building the browser while it does", async () => {
    const text = await show(browser({ waitingFor: "image" }))
    expect(text).toContain("The server is building the browser after an update.")
    expect(text).not.toContain("Waiting for the browser program")
  })

  it("still says it waits for the browser program", async () => {
    expect(await show(browser({ waitingFor: "program" }))).toContain("Waiting for the browser program to pick this up.")
  })

  it("still says it waits for the container", async () => {
    expect(await show(browser({ waitingFor: "container" }))).toContain("Starting the browser.")
  })

  it("frames the window's address it is handed, Content's own on the live site", async () => {
    await show(browser({ state: "open", waitingFor: null, windowUrl: "/browser-window/s1/?usr=promo&pwd=content" }))
    expect(document.querySelector("iframe")?.getAttribute("src")).toBe("/browser-window/s1/?usr=promo&pwd=content")
    expect(document.querySelector("a[target=_blank]")?.getAttribute("href")).toBe("/browser-window/s1/?usr=promo&pwd=content")
  })
})
