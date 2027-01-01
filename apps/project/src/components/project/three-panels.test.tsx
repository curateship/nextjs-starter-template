// @vitest-environment jsdom
import * as React from "react"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { ThreePanels } from "@/components/project/three-panels"
import { useShowLeftPanel } from "@/components/shared/three-panels"
import { PANEL_LAYOUT_KEY } from "@/lib/project/panel-keys"

const screen = vi.hoisted(() => ({ wide: false }))
const remembered = vi.hoisted(() => ({ key: "" }))

vi.mock("@/lib/layout/wide-screen", () => ({ useWideScreen: () => screen.wide }))
vi.mock("@/components/shell/shell-layout", () => ({ useOptionalShellRuntime: () => null }))
vi.mock("@/lib/layout/panel-layout", async (original) => ({
  ...(await original<object>()),
  useRememberedPanelLayout: (key: string) => {
    remembered.key = key
    return { groupRef: undefined, onLayoutChanged: undefined }
  },
}))
vi.mock("@/components/ui/resizable", () => ({
  ResizablePanelGroup: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  ResizablePanel: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  ResizableHandle: () => null,
  PanelReopenTab: () => null,
  WorkspacePanel: ({ collapsed: _collapsed, ...props }: React.ComponentProps<"div"> & { collapsed?: boolean }) => <div {...props} />,
}))

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  screen.wide = false
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

function ShowPage() {
  const show = useShowLeftPanel()
  return <button id="show-page" onClick={() => show?.()} />
}

const draw = (open?: string, list?: string, kept?: string) =>
  act(() =>
    root.render(
      <ThreePanels
        showRightFor={open}
        showMiddleFor={list}
        keptRight={kept}
        left={{ label: "Page", showLabel: "Show my page", content: <p id="left" /> }}
        middle={{ label: "Tasks", content: <div id="middle"><ShowPage /></div> }}
        right={{ label: "Task", showLabel: "Show the task", content: <p id="right" /> }}
      />
    )
  )

const panel = (id: string) => host.querySelector(`#${id}`)!.parentElement!.className.split(" ")
/** Shown under 1000px, and from 1000px. */
const shown = (id: string) => [!panel(id).includes("hidden"), !panel(id).includes("hidden") || panel(id).includes("min-[1000px]:flex")]

it("shows the list and the open record side by side from 1000px, and one of them below that", () => {
  draw()
  expect([shown("middle"), shown("right"), shown("left")]).toEqual([[true, true], [false, true], [false, false]])
  draw("one")
  expect([shown("middle"), shown("right"), shown("left")]).toEqual([[false, true], [true, true], [false, false]])
  draw()
  expect(shown("middle")).toEqual([true, true])
})

it("brings the left panel up from the middle, alone", () => {
  draw()
  act(() => host.querySelector<HTMLElement>("#show-page")!.click())
  expect([shown("left"), shown("middle"), shown("right")]).toEqual([[true, true], [false, false], [false, false]])
})

it("shows a list picked in the left panel, and the task kept for the way back stays shut", () => {
  draw("one", "tasks", "one")
  act(() => host.querySelector<HTMLElement>("#show-page")!.click())
  draw(undefined, "milestones", "one")
  expect(shown("middle")).toEqual([true, true])
  act(() => host.querySelector<HTMLElement>("#show-page")!.click())
  draw("one", "tasks", "one")
  expect([shown("middle"), shown("right")]).toEqual([[true, true], [false, true]])
  draw("two", "tasks", "two")
  expect(shown("right")).toEqual([true, true])
})

it("offers the record's own pill only where one panel shows at a time", () => {
  draw()
  const rows = [...host.querySelectorAll('[role="tablist"]')].map((row) => [...row.querySelectorAll('[role="tab"]')].map((tab) => tab.textContent))
  expect(rows).toEqual([["Tasks", "Page", "Task"], ["Tasks", "Page"]])
})

it("keeps every dashboard's widths in one place", () => {
  screen.wide = true
  draw()
  expect(remembered.key.startsWith(PANEL_LAYOUT_KEY)).toBe(true)
})
