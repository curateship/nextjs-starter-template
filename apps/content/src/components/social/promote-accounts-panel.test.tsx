// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { PromoteAccountsPanel } from "@/components/social/promote-accounts-panel"
import { TooltipProvider } from "@/components/ui/tooltip"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

describe("Promote's right panel with no post open", () => {
  it("lists the project's accounts with where each runs, whether it is signed in and its last post", async () => {
    await act(async () =>
      root.render(
        <TooltipProvider><PromoteAccountsPanel
          network="youtube"
          accounts={[
            { id: "a", name: "YouTube account", where: "Six City", signedIn: false, blockedReason: "", lastPostAt: null },
            { id: "b", name: "@deskfit", where: null, signedIn: true, blockedReason: "Confirm it's you", lastPostAt: "2026-11-28T10:00:00.000Z" },
          ]}
        /></TooltipProvider>
      )
    )
    const words = container.textContent ?? ""
    expect(words).toContain("YouTube accounts")
    expect(words).toContain("Six City")
    expect(words).toContain("Not yet")
    expect(words).toContain("None yet")
    expect(words).toContain("Needs a person")
    expect(words).toContain("Confirm it's you")
  })

  it("says so when the project has no account on the network", async () => {
    await act(async () => root.render(<TooltipProvider><PromoteAccountsPanel network="x" accounts={[]} /></TooltipProvider>))
    expect(container.textContent).toContain("X accounts")
    expect(container.textContent).toContain("This project has no X account yet")
  })
})
