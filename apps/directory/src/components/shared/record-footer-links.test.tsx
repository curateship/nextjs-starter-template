// @vitest-environment jsdom

import { act } from "react"
import { ExternalLinkIcon } from "lucide-react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { RecordFooter, type RecordAction } from "@/components/shared/record-footer"
import { TooltipProvider } from "@/components/ui/tooltip"

/** An action that opens a page outside the app is a real link, in the footer and in its ⋮. */

vi.mock("@/components/shell/shell-layout", () => ({ useOptionalShellRuntime: () => null }))
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

let root: Root
beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
  root = createRoot(document.body.appendChild(document.createElement("div")))
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.innerHTML = ""
  vi.unstubAllGlobals()
})

const open: RecordAction = { tick: "open", label: "Open on YouTube", icon: ExternalLinkIcon, href: "https://www.youtube.com/watch?v=1" }
const draw = (action: RecordAction) =>
  act(async () =>
    root.render(
      <TooltipProvider>
        <RecordFooter kind="video" defaults={["open"]} label="More for this video" actions={[action]} />
      </TooltipProvider>
    )
  )
const links = () => [...document.querySelectorAll<HTMLAnchorElement>('a[href="https://www.youtube.com/watch?v=1"]')]

it("is a link in a new tab, in the footer and in the ⋮", async () => {
  await draw(open)
  expect(links()).toHaveLength(1)
  expect(links()[0].target).toBe("_blank")
  expect(links()[0].rel).toContain("noopener")
  await act(async () => document.querySelector<HTMLElement>('[aria-label="More for this video"]')!.click())
  expect(links().map((link) => link.textContent)).toEqual(["Open on YouTube", "Open on YouTube"])
})

it("is a button while it is refused, so a click can say why", async () => {
  await draw({ ...open, refusal: "The video was deleted." })
  expect(links()).toEqual([])
  expect(document.querySelector('button[aria-label="Open on YouTube"]')).not.toBeNull()
})
