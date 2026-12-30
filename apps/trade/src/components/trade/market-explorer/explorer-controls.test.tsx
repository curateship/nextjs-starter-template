// @vitest-environment jsdom
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { TooltipProvider } from "@/components/ui/tooltip"
import type {
  ExplorerOpening,
  ExplorerVenue,
} from "@/lib/api/trade/market-explorer"
import type { MarketCatalog, ProtocolId } from "@/lib/protocols/contracts"
import { showErrorToast } from "@/lib/toast/error-toast"
import {
  DEFAULT_EXPLORER_VIEW,
  type ExplorerPrefs,
  type ExplorerView,
} from "@/lib/trade/market-explorer"
import { ExplorerControls } from "./explorer-controls"

vi.mock("@/lib/toast/error-toast", () => ({
  showErrorToast: vi.fn(),
  dismissErrorToast: vi.fn(),
}))

let host: HTMLDivElement, root: Root
let prefs: ExplorerPrefs
const changed = vi.fn()

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  )
  Object.assign(HTMLElement.prototype, {
    scrollIntoView: () => {},
    hasPointerCapture: () => false,
  })
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

function venue(
  protocol: ProtocolId,
  protocolLabel: string,
  marketKinds?: false
): ExplorerVenue {
  return {
    protocol,
    protocolLabel,
    hidden: 0,
    orders: true,
    message: null,
    catalog: {
      protocol,
      rows: [
        { category: "crypto" },
        { category: "other" },
      ] as MarketCatalog["rows"],
      picker: {
        categories: "crypto-only",
        hip3: false,
        funding: true,
        openInterest: false,
        marketKinds,
      },
    } as MarketCatalog,
  }
}
const venues = [venue("aster", "Aster"), venue("lighter", "Lighter", false)]

async function draw(
  view: Partial<ExplorerView> = {},
  views: ExplorerPrefs["views"] = [],
  status?: React.ComponentProps<typeof ExplorerControls>["status"]
) {
  function Page() {
    const [held, setHeld] = React.useState<ExplorerPrefs>({
      discoverySound: false,
      lastVisit: 0,
      activeView: views[0]?.id ?? "all",
      current: { ...DEFAULT_EXPLORER_VIEW, ...view },
      views,
    })
    React.useEffect(() => {
      prefs = held
    })
    return (
      <TooltipProvider>
        <ExplorerControls
          prefs={held}
          change={(next) => {
            changed(next)
            setHeld(next)
          }}
          setSearch={(search) =>
            setHeld((now) => ({ ...now, current: { ...now.current, search } }))
          }
          opening={
            { availableVenues: venues, venues: [] } as unknown as ExplorerOpening
          }
          venues={venues}
          status={status}
        />
      </TooltipProvider>
    )
  }
  await act(async () => root.render(<Page />))
}
const button = (name: string) =>
  [...document.querySelectorAll<HTMLElement>("button, [role=menuitem]")].find(
    (one) => (one.getAttribute("aria-label") ?? one.textContent?.trim()) === name
  )!
const box = (label: string) => {
  const found = [...document.querySelectorAll("label")].find(
    (one) => one.textContent === label
  )
  return found
    ? (document.getElementById(found.htmlFor) as HTMLInputElement)
    : null
}
async function click(target: HTMLElement) {
  await act(async () => target.click())
}
async function openMenu(target: HTMLElement) {
  await act(async () => {
    target.focus()
    target.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true })
    )
  })
}
async function pick(label: string, option: string) {
  await openMenu(box(label)!)
  const item = [...document.querySelectorAll<HTMLElement>("[role=option]")].find(
    (one) => one.textContent === option
  )!
  await act(async () => {
    item.focus()
    item.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true })
    )
  })
}
async function type(input: HTMLInputElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value"
    )!.set!.call(input, value)
    input.dispatchEvent(new Event("input", { bubbles: true }))
  })
}
const DOLLARS = "Minimum 24h volume in dollars"

it("shows the dollar box only for Custom, and Custom alone changes nothing", async () => {
  await draw({ minimumVolume: 1e6 })
  await click(button("Filters"))
  expect(box(DOLLARS)).toBeNull()

  await pick("24h volume at least", "Custom")
  expect(changed).not.toHaveBeenCalled()
  expect(box(DOLLARS)?.value).toBe("1000000")

  // Typing through a preset on the way to another number keeps the box.
  await type(box(DOLLARS)!, "10000000")
  expect(prefs.current.minimumVolume).toBe(1e7)
  expect(box(DOLLARS)).not.toBeNull()

  await pick("24h volume at least", "$100m")
  expect(prefs.current.minimumVolume).toBe(1e8)
  expect(box(DOLLARS)).toBeNull()
})

it("opens a saved view with its own amount on Custom, and Clear filters closes the box", async () => {
  await draw({ minimumVolume: 2_500_000 })
  await click(button("Filters"))
  expect(box("24h volume at least")?.textContent).toBe("Custom")
  expect(box(DOLLARS)?.value).toBe("2500000")

  await click(button("Clear filters"))
  expect(prefs.current.minimumVolume).toBe(0)
  expect(box(DOLLARS)).toBeNull()
})

it("says which exchange gives no kinds, only when a ticked kind hides it", async () => {
  const words = "Lighter gives no kind for its markets. Tick other to see them."
  const shown = () => document.body.textContent?.includes(words)
  await draw({ categories: ["crypto"] })
  await click(button("Filters"))
  expect(shown()).toBe(true)
  expect(document.body.textContent).not.toContain("Aster gives no kind")

  const kind = (name: string) =>
    [...document.querySelectorAll("label")]
      .find((one) => one.textContent === name)!
      .querySelector<HTMLElement>("[role=checkbox]")!
  await click(kind("other"))
  expect(shown()).toBe(false)
  await click(kind("other"))
  await click(kind("Lighter"))
  expect(shown()).toBe(false)
})

async function nameWindow(item: "Save view" | "Rename view") {
  await click(button("View"))
  await click(button(item))
}
const nameBox = () =>
  document.querySelector<HTMLInputElement>(
    '[data-slot="popover-content"] form input'
  )!
const submit = () => act(async () => nameBox().form!.requestSubmit())
const saved = (id: string, name: string) => ({
  id,
  name,
  view: DEFAULT_EXPLORER_VIEW,
})

it("says what is wrong with a new view's name and keeps the box red until it changes", async () => {
  await draw({}, [saved("one", "Big coins")])
  await nameWindow("Save view")
  expect(button("Create view").getAttribute("type")).toBe("submit")

  await submit()
  expect(showErrorToast).toHaveBeenLastCalledWith("Type a name for the view.")
  expect(nameBox().getAttribute("aria-invalid")).toBe("true")

  await type(nameBox(), "big COINS")
  expect(nameBox().getAttribute("aria-invalid")).toBeNull()
  await submit()
  expect(showErrorToast).toHaveBeenLastCalledWith(
    "You already have a view with that name."
  )
  expect(changed).not.toHaveBeenCalled()

  await type(nameBox(), "Small coins")
  await submit()
  expect(prefs.views.map((one) => one.name)).toEqual([
    "Big coins",
    "Small coins",
  ])
  expect(nameBox()).toBeNull()
})

it("renames a view with Save changes, and its own name is not a repeat", async () => {
  await draw({}, [saved("one", "Big coins"), saved("two", "Mine")])
  await nameWindow("Rename view")
  expect(button("Save changes").getAttribute("type")).toBe("submit")
  await type(nameBox(), "BIG coins")
  await submit()
  expect(showErrorToast).not.toHaveBeenCalled()
  expect(prefs.views[0].name).toBe("BIG coins")
})

it("refuses a 21st view, and asks before throwing a typed name away", async () => {
  await draw(
    {},
    Array.from({ length: 20 }, (_, at) => saved(`v${at}`, `View ${at}`))
  )
  await nameWindow("Save view")
  await type(nameBox(), "One more")
  await submit()
  expect(showErrorToast).toHaveBeenLastCalledWith(
    "You can save up to 20 views. Delete a view before adding another."
  )
  expect(changed).not.toHaveBeenCalled()
  // Still there, so a view can be deleted first and the name is not lost.
  expect(nameBox().value).toBe("One more")
  await click(button("Save view"))
  expect(document.body.textContent).toContain("Discard changes?")
  await click(button("Discard changes"))
  expect(nameBox()).toBeNull()
  expect(document.activeElement).toBe(button("Save view"))
})

it("moves a column with the keyboard, keeps the keyboard on it, and leaves a column no exchange gives where it was", async () => {
  // jsdom lays nothing out, and the drag works from where the rows are.
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    function (this: Element) {
      const handles = [...document.querySelectorAll('[aria-label^="Move "]')]
      const at = handles.findIndex(
        (one) => one === this || one.parentElement === this
      )
      const top = Math.max(at, 0) * 32
      return {
        x: 0, y: top, left: 0, top, width: 200, height: 32,
        right: 200, bottom: top + 32, toJSON: () => ({}),
      }
    }
  )
  await draw({ columns: ["price", "openInterestUsd", "volume24hUsd"] })
  await click(button("View"))
  await click(button("Show Columns"))
  // No exchange here gives open interest, so its column is not in the list.
  expect(button("Move Open interest")).toBeUndefined()

  const key = (target: Element, code: string) =>
    act(async () => {
      target.dispatchEvent(
        new KeyboardEvent("keydown", { code, key: code, bubbles: true })
      )
      await new Promise((done) => setTimeout(done, 30))
    })
  const handle = button("Move Price")
  handle.focus()
  await key(handle, "Space")
  await key(handle, "ArrowDown")
  await key(handle, "Space")
  expect(prefs.current.columns).toEqual([
    "volume24hUsd",
    "openInterestUsd",
    "price",
  ])
  expect(document.activeElement).toBe(button("Move Price"))
  vi.restoreAllMocks()
})

it("marks the View button when something needs attention", async () => {
  await draw({}, [], {
    summary: "2 exchanges",
    attention: true,
    content: <p>Aster did not answer.</p>,
  })
  await click(button("View, status needs attention"))
  const card = document.querySelector('[data-slot="popover-content"]')!
  expect(card.textContent).toContain("Needs attention")
  expect(card.textContent).toContain("Aster did not answer.")
})
