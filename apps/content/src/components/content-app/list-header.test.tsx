// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-router")>()),
  useNavigate: () => vi.fn(),
}))
vi.mock("@/components/shell/shell-layout", () => {
  const runtime = { config: { styling: { dashboardTabs: "pills" } } }
  return { useShellRuntime: () => runtime, useOptionalShellRuntime: () => runtime }
})

const { HeaderChoice, ListHeader } = await import("./list-header")
const { TooltipProvider } = await import("@/components/ui/tooltip")

/**
 * The header of a list the shared `RecordsList` does not draw (Tyler, 31 Dec
 * 2026: "31 Dec shape"): the search box, Select, Filter, its own dropdown, New.
 */
describe("the list header", () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    container = document.createElement("div")
    document.body.append(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
  })

  async function draw(node: React.ReactNode) {
    await act(async () => {
      root.render(<TooltipProvider>{node}</TooltipProvider>)
    })
  }
  const labels = () => Array.from(container.querySelectorAll("button")).map((one) => one.getAttribute("aria-label") || one.textContent?.trim())

  it("draws the search box, Select, Filter, the list's dropdown and New in that order, wherever the dropdown is written", async () => {
    const onToggle = vi.fn()
    await draw(
      <ListHeader
        tabs={
          <span>
            Lead
            <HeaderChoice>
              <button type="button">Which list</button>
            </HeaderChoice>
          </span>
        }
        filter={<button type="button">Filter</button>}
        primary={<button type="button">New thing</button>}
        menuLabel="More for things"
        search={{ name: "thing-search", label: "Search things", placeholder: "Search things", value: "", onChange: () => {} }}
        massSelect={{ on: false, onToggle }}
      />
    )
    expect(container.querySelector("input")?.getAttribute("aria-label")).toBe("Search things")
    const order = ["Mass select", "Filter", "Which list", "New thing"].map((name) => labels().indexOf(name))
    expect(order[0]).toBeGreaterThan(-1)
    expect(order).toEqual([...order].sort((a, b) => a - b))
    // Nothing but the list's own rows would make a ⋮, and it has none.
    expect(labels()).not.toContain("More for things")
  })

  it("draws a dropdown in place outside a list header", async () => {
    await draw(
      <HeaderChoice>
        <button type="button">Which list</button>
      </HeaderChoice>
    )
    expect(labels()).toEqual(["Which list"])
  })
})
