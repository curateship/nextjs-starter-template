// @vitest-environment jsdom

import * as React from "react"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { CrmTable, CrmTableRow, MainCell } from "@/components/crm/crm-table"
import { ThreePanels, useShutRightPanel } from "@/components/shared/three-panels"
import { TooltipProvider } from "@/components/ui/tooltip"
import { asksForOpenRecord, SHOWS_RECORD } from "@/lib/layout/right-panel-opens"

const place = vi.hoisted(() => ({ onQuietOpen: (_id: string) => undefined as void }))
const screen = vi.hoisted(() => ({ wide: true }))
/** Whether each side is shut, as the panel library would answer. */
const shut = vi.hoisted(() => ({ left: false, right: false }))

vi.mock("@/lib/layout/dashboard-place", () => ({
  useDashboardPlace: ({ onQuietOpen }: { onQuietOpen: (id: string) => void }) => {
    place.onQuietOpen = onQuietOpen
  },
}))
vi.mock("@/lib/layout/wide-screen", () => ({ useWideScreen: () => screen.wide }))
vi.mock("@/components/shell/shell-layout", () => ({ useOptionalShellRuntime: () => null }))
vi.mock("@/lib/layout/panel-layout", async (original) => ({
  ...(await original<object>()),
  useRememberedPanelLayout: () => ({ groupRef: undefined, elementRef: { current: null }, onLayoutChanged: undefined }),
}))
// jsdom gives every box no width, so the real panels can't tell shut from open.
vi.mock("@/components/ui/resizable", () => ({
  ResizablePanelGroup: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  ResizableHandle: () => null,
  PanelReopenTab: () => null,
  WorkspacePanel: ({ collapsed: _collapsed, ...props }: React.ComponentProps<"div"> & { collapsed?: boolean }) => <div {...props} />,
  ResizablePanel: ({
    id,
    panelRef,
    onResize,
    children,
  }: {
    id: "left" | "middle" | "right"
    panelRef?: React.RefObject<unknown>
    onResize?: () => void
    children: React.ReactNode
  }) => {
    const side = id === "middle" ? null : id
    React.useImperativeHandle(panelRef, () => {
      const set = (to: boolean) => {
        if (side) shut[side] = to
        onResize?.()
      }
      return { isCollapsed: () => (side ? shut[side] : false), expand: () => set(false), collapse: () => set(true) }
    })
    return <div data-panel-id={id}>{children}</div>
  },
}))

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame"] })
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: () => undefined, removeEventListener: () => undefined }))
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
  window.history.replaceState(null, "", "/admin")
  screen.wide = true
  shut.left = false
  shut.right = true
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  document.body.innerHTML = ""
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const settle = () => act(() => void vi.advanceTimersByTime(1000))

function RightShut() {
  const openRight = useShutRightPanel()
  return <i data-right-shut={String(openRight !== null)} onClick={() => openRight?.()} />
}

/** A dashboard whose list holds Ana, Ben and Cy, with `open` showing. */
function show({
  open,
  ready,
  ticking = false,
  right = true,
  onOpen = () => undefined,
}: {
  open?: string
  ready?: boolean
  ticking?: boolean
  right?: boolean
  onOpen?: (id: string) => void
}) {
  act(() =>
    root.render(
      <TooltipProvider>
        <ThreePanels
          layoutKey="test"
          place={{ key: "test", search: {}, ids: ["ana", "ben", "cy"], ready }}
          showRightFor={open}
          left={{ label: "Page", showLabel: "Show the page", content: null }}
          middle={{
            label: "People",
            content: (
              <>
                <RightShut />
                <CrmTable columns={[{ key: "name", label: "Name", column: "main" }]} sort="name" direction="asc" onSort={() => undefined}>
                  {["ana", "ben", "cy"].map((id) => (
                    <CrmTableRow
                      key={id}
                      open={id === open}
                      label={id}
                      onOpen={() => onOpen(id)}
                      cog={{ label: `Open ${id}`, onPress: () => onOpen(id) }}
                      onDelete={() => undefined}
                      buttons={[{ label: `Copy ${id}`, icon: null, onPress: () => undefined }]}
                      tick={ticking ? { shown: true, ticked: false, onToggle: () => undefined } : null}
                    >
                      <MainCell name={id} />
                    </CrmTableRow>
                  ))}
                </CrmTable>
              </>
            ),
          }}
          right={right ? { label: "Person", showLabel: "Show the person", content: <p>{open}</p> } : undefined}
        />
      </TooltipProvider>
    )
  )
}

const nameOf = (id: string) => [...host.querySelectorAll<HTMLElement>("[data-row-name]")].find((each) => each.textContent === id)!
const named = (label: string) => host.querySelector<HTMLElement>(`button[aria-label="${label}"]`)!
function click(target: HTMLElement) {
  act(() => target.click())
  settle()
}

/**
 * Tyler, 27 Dec 2026: "if the right panel is collapsed and I click on the
 * middle table item then the right panel should open up and not stay hidden.
 * This is a problem for shell and all apps."
 */
describe("a record clicked while the right panel is shut", () => {
  it("opens the panel for another record", () => {
    show({ open: "ana" })
    settle()
    expect(shut.right).toBe(true)
    show({ open: "ben" })
    settle()
    expect(shut.right).toBe(false)
  })

  it("opens the panel for the record already open, from its row or its cog", () => {
    show({ open: "ana" })
    click(nameOf("ana"))
    expect(shut.right).toBe(false)

    shut.right = true
    click(named("Open ana"))
    expect(shut.right).toBe(false)
  })

  it("never shuts a panel that is open", () => {
    shut.right = false
    show({ open: "ana" })
    click(nameOf("ana"))
    show({ open: "ben" })
    settle()
    expect(shut.right).toBe(false)
  })

  it("stays shut for the row's other buttons, and while a click ticks the row", () => {
    show({ open: "ana" })
    click(named("Copy ana"))
    click(named("Delete ana"))
    expect(shut.right).toBe(true)

    show({ open: "ana", ticking: true })
    click(nameOf("ana"))
    expect(shut.right).toBe(true)
  })

  it("stays shut when the click goes to a page of the row's own", () => {
    show({ open: "ana", onOpen: () => window.history.pushState(null, "", "/admin/pages/ana") })
    click(nameOf("ana"))
    expect(shut.right).toBe(true)
  })

  it("tells the middle whether the panel is shut", () => {
    const said = () => host.querySelector<HTMLElement>("[data-right-shut]")!.dataset.rightShut
    show({ open: "ana" })
    expect(said()).toBe("true")
    click(nameOf("ana"))
    expect(said()).toBe("false")
  })

  it("lets something the frame can't hear open a shut panel, and never shut an open one", () => {
    const line = () => host.querySelector<HTMLElement>("[data-right-shut]")!
    show({ open: "ana" })
    click(line())
    expect(shut.right).toBe(false)
    click(line())
    expect(shut.right).toBe(false)
  })
})

describe("a record nobody clicked", () => {
  it("leaves the panel shut on a reload, whichever render brings it", () => {
    show({ open: "ana" })
    settle()
    expect(shut.right).toBe(true)
  })

  it("leaves the panel shut when a section says what it shows a moment later", () => {
    show({ ready: false })
    show({ open: "ana", ready: true })
    settle()
    expect(shut.right).toBe(true)
    // A click after that still counts.
    show({ open: "ben", ready: true })
    settle()
    expect(shut.right).toBe(false)
  })

  it("leaves the panel shut for the first row a dashboard opens by itself, until it is clicked", () => {
    show({})
    act(() => place.onQuietOpen("ana"))
    show({ open: "ana" })
    settle()
    expect(shut.right).toBe(true)
    click(nameOf("ana"))
    expect(shut.right).toBe(false)
    // Once another has been open, the first row is a record like any other.
    show({ open: "ben" })
    settle()
    shut.right = true
    show({ open: "ana" })
    settle()
    expect(shut.right).toBe(false)
  })

  it("does nothing where there is no right panel", () => {
    show({ open: "ana", right: false })
    click(nameOf("ana"))
    expect(shut.right).toBe(true)
  })
})

describe("on a narrow screen", () => {
  const shown = () => host.querySelector("[role=tab][data-state=active]")?.textContent

  it("goes to the right panel for the record that opened by itself, once it is clicked", () => {
    screen.wide = false
    show({})
    act(() => place.onQuietOpen("ana"))
    show({ open: "ana" })
    settle()
    expect(shown()).toBe("People")
    click(nameOf("ana"))
    expect(shown()).toBe("Person")
  })
})

describe("on a tablet on its side", () => {
  // jsdom has no widths, so what the 1000px rule shows is read from its classes.
  const beside = (text: string) => [...host.querySelectorAll("div")].find((box) => box.className.includes("flex-col") && box.className.includes("min-w-0") && box.textContent === text)!.classList.contains("min-[1000px]:flex")
  const pills = () => [...host.querySelectorAll("[role=tablist]")].map((list) => [...list.querySelectorAll("[role=tab]")].map((pill) => pill.textContent))

  it("keeps the record beside the list, with the left panel behind the other pill", () => {
    screen.wide = false
    show({ open: "ana" })
    settle()
    expect(pills()).toEqual([["People", "Page", "Person"], ["People", "Page"]])
    expect(beside("ana")).toBe(true)
    const page = host.querySelectorAll("[role=tablist]")[1]!.querySelectorAll("[role=tab]")[1]!
    act(() => void page.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 })))
    expect(beside("ana")).toBe(false)
  })

  it("has one row of pills when there is no record panel", () => {
    screen.wide = false
    show({ right: false })
    expect(pills()).toEqual([["People", "Page"]])
  })
})

describe("asksForOpenRecord", () => {
  function on(html: string) {
    host.innerHTML = html
    return asksForOpenRecord(host.querySelector("#at"), host)
  }

  it("takes a card that is a button, and words inside it", () => {
    expect(on('<button aria-current="true"><b id="at">Ana</b></button>')).toBe(true)
    expect(on('<button><b id="at">Ana</b></button>')).toBe(false)
  })

  it("leaves a marked box that takes no clicks alone, unless it says it shows its record", () => {
    expect(on('<div aria-current="true"><b id="at">Set 2</b></div>')).toBe(false)
    const mark = Object.keys(SHOWS_RECORD)[0]
    expect(on(`<li aria-current="true" ${mark}=""><b id="at">12 May</b></li>`)).toBe(true)
  })

  it("leaves a field, a box and a menu drawn elsewhere on the page alone", () => {
    expect(on('<div tabindex="-1" aria-current="true"><input id="at"></div>')).toBe(false)
    expect(on('<div tabindex="-1" aria-current="true"><button role="checkbox" id="at"></button></div>')).toBe(false)
    const elsewhere = document.createElement("button")
    elsewhere.setAttribute("aria-current", "true")
    document.body.append(elsewhere)
    expect(asksForOpenRecord(elsewhere, host)).toBe(false)
  })
})
