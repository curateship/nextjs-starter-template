// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import TaskSearchHeader from "@/components/project/task-search-header"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { AppHeaderActionProps } from "@/lib/app-options"
import type { SearchHit } from "@/lib/api/project/finding"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver
Element.prototype.scrollIntoView ??= () => undefined

const navigate = vi.hoisted(() => vi.fn(async (_options: unknown) => undefined))
/** Each search sent, answered when the test says so. */
const searches = vi.hoisted(() => [] as { q: string; answer: (hits: unknown[]) => void; fail: (error: Error) => void }[])
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => navigate }))
vi.mock("@/lib/api/project/finding", () => ({
  searchProjectTasks: (q: string) =>
    new Promise((answer, fail) => {
      searches.push({ q, answer, fail })
    }),
}))

const hit = (id: string): SearchHit => ({
  id,
  title: `Task ${id}`,
  status: "todo",
  project: { id: "p1", name: "Website", color: "blue", personal: false, archived: false },
})

describe("Search tasks", () => {
  let root: ReturnType<typeof createRoot>
  const box = () => document.querySelector<HTMLInputElement>("[role=combobox]")!
  const marked = () => document.querySelector("[role=option][aria-selected=true]")?.textContent ?? null
  const key = (name: string) =>
    act(() => void box().dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true })))
  const opened = () =>
    navigate.mock.calls.map(([options]) => (options as { search: { task: string } }).search.task)

  /** Types, and waits out the pause before the search goes. */
  async function type(words: string) {
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(box(), words)
      box().dispatchEvent(new Event("input", { bubbles: true }))
    })
    await act(() => vi.advanceTimersByTimeAsync(300))
  }

  beforeEach(async () => {
    vi.useFakeTimers()
    searches.length = 0
    navigate.mockClear()
    const host = document.createElement("div")
    document.body.append(host)
    root = createRoot(host)
    await act(async () =>
      root.render(
        <TooltipProvider>
          <TaskSearchHeader {...({} as AppHeaderActionProps)} />
        </TooltipProvider>
      )
    )
    await act(async () => host.querySelector("button")!.click())
  })
  afterEach(() => {
    act(() => root.unmount())
    document.body.innerHTML = ""
    vi.useRealTimers()
  })

  it("marks the first match, moves with the arrows, and opens the marked one", async () => {
    await type("logo")
    await act(async () => searches[0].answer([hit("a"), hit("b"), hit("c")]))
    expect(marked()).toContain("Task a")
    key("ArrowUp")
    expect(marked()).toContain("Task a")
    key("ArrowDown")
    key("ArrowDown")
    key("ArrowDown")
    expect(marked()).toContain("Task c")
    expect(document.getElementById(box().getAttribute("aria-activedescendant")!)?.textContent).toContain("Task c")
    key("ArrowUp")
    key("Enter")
    expect(opened()).toEqual(["b"])
  })

  it("opens nothing while the matches on screen are for older words", async () => {
    await type("logo")
    await act(async () => searches[0].answer([hit("a")]))
    await type("logos")
    expect(document.body.textContent).toContain("Task a")
    expect(marked()).toBeNull()
    key("Enter")
    expect(opened()).toEqual([])
    await act(async () => searches[1].answer([hit("z")]))
    key("Enter")
    expect(opened()).toEqual(["z"])
  })

  it("takes the error away on Try again, and brings it back if that fails too", async () => {
    const retry = () => [...document.querySelectorAll("button")].find((b) => /try again/i.test(b.textContent ?? ""))
    await type("logo")
    await act(async () => searches[0].fail(new Error("no")))
    await act(async () => retry()!.click())
    expect(retry()).toBeUndefined()
    expect(document.body.textContent).toContain("Searching…")
    await act(() => vi.advanceTimersByTimeAsync(300))
    await act(async () => searches[1].fail(new Error("no")))
    expect(retry()).toBeTruthy()
  })
})
