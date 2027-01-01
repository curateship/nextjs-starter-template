// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"

import { QuickNewTask } from "@/components/project/quick-new-task"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { NewTaskProject } from "@/lib/api/project/tasks"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const made = vi.hoisted(() => ({ calls: [] as Record<string, unknown>[] }))

vi.mock("@tanstack/react-router", () => ({
  useRouter: () => ({ invalidate: async () => undefined }),
  useNavigate: () => async () => undefined,
  getRouteApi: () => ({ useLoaderData: () => ({ user: { id: "me", name: "Tyler" } }) }),
}))
vi.mock("@/lib/api/project/tasks", () => ({
  createProjectTask: async (data: Record<string, unknown>) => {
    made.calls.push(data)
    return { id: "new-task" }
  },
  createTasksFromLines: async ({ titles }: { titles: string[] }) => {
    made.calls.push(...titles.map((title) => ({ title })))
    return { ids: titles.map((_, index) => `new-${index}`) }
  },
}))
vi.mock("@/lib/project/new-task-status", () => ({ moveNewTasks: async () => undefined }))
vi.mock("@/lib/project/use-days-off", () => ({ useDaysOff: () => null }))
vi.mock("sonner", () => ({ toast: { success: () => undefined } }))

// Radix measures with these, which jsdom leaves out.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver
Element.prototype.scrollIntoView ??= () => undefined
Element.prototype.hasPointerCapture ??= () => false

const project: NewTaskProject = {
  id: "p1",
  name: "Website",
  color: "blue",
  members: [{ userId: "me", name: "Tyler", avatarUrl: "" }],
}

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>

function mount(node: React.ReactNode) {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  act(() => root.render(<TooltipProvider>{node}</TooltipProvider>))
}

afterEach(() => {
  act(() => root.unmount())
  host.remove()
  document.body.innerHTML = ""
  made.calls = []
})

describe("New task", () => {
  async function openNewTask(start?: React.ComponentProps<typeof QuickNewTask>["start"]) {
    mount(
      <QuickNewTask projects={[project]} initialProjectId="p1" start={start} open onOpenChange={() => undefined} onCreated={() => undefined}>
        <button type="button">New task</button>
      </QuickNewTask>
    )
    await act(async () => undefined)
  }
  const title = () => document.querySelector<HTMLInputElement>("#quick-task-title")!
  const type = (box: HTMLInputElement, words: string) =>
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(box, words)
      box.dispatchEvent(new Event("input", { bubbles: true }))
    })
  const send = () =>
    act(async () => document.querySelector<HTMLFormElement>("form[aria-label='New task']")!.requestSubmit())

  it("asks for the title alone, and makes the task from it", async () => {
    await openNewTask()
    const labels = [...document.querySelectorAll("form label")].map((label) => label.textContent)
    expect(labels).toEqual(["Title"])
    type(title(), "Login breaks")
    await send()
    expect(made.calls.map((call) => call.title)).toEqual(["Login breaks"])
  })

  it("turns the box red with the reason when there is no title", async () => {
    await openNewTask()
    await send()
    expect(made.calls).toEqual([])
    expect(title().getAttribute("aria-invalid")).toBe("true")
    expect(document.querySelector("form [role=alert]")?.textContent).toBeTruthy()
  })

  it("makes a task a line from a pasted list", async () => {
    await openNewTask()
    await act(async () => {
      const paste = new Event("paste", { bubbles: true, cancelable: true })
      Object.assign(paste, { clipboardData: { getData: () => "Pick photos\nWrite the brief\n\nBook the room" } })
      title().dispatchEvent(paste)
    })
    expect(document.body.textContent).toContain("3 tasks, one per line")
    await send()
    expect(made.calls.map((call) => call.title)).toEqual(["Pick photos", "Write the brief", "Book the room"])
  })

  it("asks why when it starts under Stuck", async () => {
    await openNewTask({ status: "stuck" })
    type(title(), "Redirects")
    await send()
    expect(made.calls).toEqual([])
    expect(document.querySelector("#quick-task-reason")?.getAttribute("aria-invalid")).toBe("true")
  })
})
