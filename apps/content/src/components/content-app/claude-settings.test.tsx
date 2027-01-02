// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { ClaudeKeyStatus } from "@/lib/content-app/claude-key"

/** The ⋮ of Projects, under Claude (`workspace/docs/claude-key.md`): the key shown once, and the two buttons that ask first, in the view's footer. */

const site = vi.hoisted(() => ({ status: null as ClaudeKeyStatus | null, made: 0, off: 0 }))

vi.mock("@/lib/api/content-app/claude-key", () => ({
  getClaudeKeyErrorMessage: (error: unknown) => String(error),
  loadClaudeKeyStatus: async () => site.status,
  makeClaudeKey: async () => {
    site.made += 1
    site.status = { made_at: new Date().toISOString(), last_used_at: null }
    return { key: `cck_key-number-${site.made}`, status: site.status }
  },
  switchOffClaudeKey: async () => {
    site.off += 1
    site.status = null
  },
}))

import ClaudeSettings from "@/components/content-app/claude-settings"
import { TooltipProvider } from "@/components/ui/tooltip"

let host: HTMLDivElement
let root: Root

async function show() {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () =>
    root.render(
      <TooltipProvider>
        <ClaudeSettings frame={{ title: "Claude", onLeave: () => undefined }} />
      </TooltipProvider>
    )
  )
}
async function leave() {
  await act(async () => root.unmount())
  host.remove()
}
async function click(name: string, within: ParentNode | null = host) {
  const found = [...(within?.querySelectorAll("button") ?? [])].find((button) => button.textContent?.trim() === name)
  if (!found) throw new Error(`no ${name} button`)
  await act(async () => found.click())
}
const asked = () => document.querySelector('[role="dialog"]')
const shownKey = () => host.querySelector<HTMLInputElement>("#content-claude-key-value")?.value

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  Object.assign(site, { status: null, made: 0, off: 0 })
  window.localStorage.clear()
})
afterEach(leave)

describe("the Claude tab", () => {
  it("makes a key at the first click and shows it, and not again once the tab is left", async () => {
    await show()
    expect(host.textContent).toContain("No key yet")
    // In the view's footer, which stays in sight, never in the part that scrolls.
    const make = [...host.querySelectorAll("button")].find((button) => button.textContent?.trim() === "Make a key")
    expect(make?.closest("[data-slot=scroll-area]")).toBeNull()
    expect(host.querySelector("[data-slot=scroll-area]")?.textContent).toContain("No key yet")
    await click("Make a key")
    expect(shownKey()).toBe("cck_key-number-1")
    expect(host.textContent).toContain("Made just now. Not used yet.")
    await leave()
    await show()
    expect(shownKey()).toBeUndefined()
    expect(host.textContent).toContain("Make a new key")
  })

  it("asks before a new key, and changes nothing on Cancel", async () => {
    site.status = { made_at: new Date().toISOString(), last_used_at: new Date().toISOString() }
    await show()
    expect(host.textContent).toContain("Made just now. Last used just now.")
    await click("Make a new key")
    await click("Cancel", asked())
    expect(asked()).toBeNull()
    expect(site.made).toBe(0)
    await click("Make a new key")
    await click("Make a new key", asked())
    expect(shownKey()).toBe("cck_key-number-1")
    expect(asked()).toBeNull()
  })

  it("asks before Switch off, and takes the key off the page", async () => {
    await show()
    await click("Make a key")
    await click("Switch off")
    expect(site.off).toBe(0)
    await click("Switch off", asked())
    expect(site.off).toBe(1)
    expect(shownKey()).toBeUndefined()
    expect(host.textContent).toContain("Make a key")
  })
})
