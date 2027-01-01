// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"

import { TaskBoard } from "@/components/project/task-board"
import { TaskList } from "@/components/project/task-list"
import { TaskTimeline } from "@/components/project/task-timeline"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { TaskCard } from "@/lib/api/project/tasks"
import { todayKey } from "@/lib/project/dates"
import { addDays } from "@/lib/project/days"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver
Element.prototype.setPointerCapture ??= () => undefined
globalThis.PointerEvent ??= MouseEvent as unknown as typeof PointerEvent

vi.mock("@tanstack/react-router", () => ({
  createLink: (Component: unknown) => Component,
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
  useRouter: () => ({ invalidate: async () => undefined }),
  useNavigate: () => vi.fn(),
  getRouteApi: () => ({ useLoaderData: () => ({ user: { id: "me", name: "Tyler", role: "admin" } }) }),
}))
vi.mock("@/components/shell/shell-layout", () => ({
  useShellRuntime: () => ({ config: { dashboardRowsPerPage: 25 } }),
  useOptionalShellRuntime: () => null,
}))

let root: ReturnType<typeof createRoot> | null = null
let host: HTMLDivElement
afterEach(() => {
  act(() => root?.unmount())
  root = null
  document.body.innerHTML = ""
})

function render(node: React.ReactNode) {
  Element.prototype.scrollTo ??= () => undefined
  if (!root) {
    host = document.createElement("div")
    document.body.append(host)
    root = createRoot(host)
  }
  act(() => root!.render(<TooltipProvider>{node}</TooltipProvider>))
}

function card(id: string, overrides: Partial<TaskCard> = {}): TaskCard {
  return {
    id,
    projectId: "p1",
    projectName: "Website",
    projectClient: null,
    title: id,
    status: "todo",
    stuckReason: null,
    dueDate: null,
    dueAt: null,
    startDate: null,
    assignee: null,
    assignedBy: null,
    createdByUserId: "me",
    waiting: false,
    handoverNote: null,
    review: { needed: false, waiting: false, reviewer: null },
    formerAssigneeName: null,
    handedBack: null,
    commentCount: 0,
    unread: 0,
    pickedDays: 0,
    milestoneId: null,
    position: 0,
    completedAt: null,
    notesText: "",
    snoozedUntil: null,
    waitingOn: null,
    priority: "normal",
    dueMoves: 0,
    repeat: null,
    ...overrides,
  }
}

const button = (name: string) => [...host.querySelectorAll("button")].find((b) => b.textContent?.trim() === name)

describe("sorting the List", () => {
  const person = (name: string) => ({ id: name, name, avatarUrl: "" })
  const tasks = [
    card("blank"),
    card("early", { dueDate: "2099-01-01", assignee: person("Ana") }),
    card("late", { dueDate: "2099-02-01", assignee: person("Zoe") }),
  ]
  const order = () => [...host.querySelectorAll<HTMLElement>("[data-prefetch]")].map((row) => row.dataset.prefetch)

  it.each(["Due", "Assigned to"])("keeps a task with nothing under %s last both ways", (column) => {
    render(<TaskList name="project-tasks" tasks={tasks} readOnly onOpenTask={() => undefined} showAssignee />)
    const sort = () => act(() => [...host.querySelectorAll<HTMLElement>("th button")].find((b) => b.textContent?.includes(column))!.click())
    sort()
    expect(order()).toEqual(["early", "late", "blank"])
    sort()
    expect(order()).toEqual(["late", "early", "blank"])
  })
})

describe("a Timeline bar", () => {
  const today = todayKey()
  const task = card("Fonts", { startDate: today, dueDate: addDays(today, 3) })
  const bar = () => host.querySelector<HTMLElement>('button[aria-label^="Fonts:"]')!
  const pointer = (type: string, clientX: number) =>
    act(() => void bar().dispatchEvent(new PointerEvent(type, { bubbles: true, button: 0, clientX })))
  const click = () => act(() => void bar().dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 })))

  function draw(readOnly: boolean, onOpenTask: () => void, onDates = vi.fn()) {
    render(<TaskTimeline datesKey="test" tasks={[task]} groupsOf={() => []} readOnly={readOnly} onOpenTask={onOpenTask} onDates={onDates} />)
    return onDates
  }

  it("opens its task once on a click, where it can be dragged and where it can't", () => {
    for (const readOnly of [false, true]) {
      const open = vi.fn()
      const onDates = draw(readOnly, open)
      pointer("pointerdown", 100)
      pointer("pointerup", 100)
      click()
      expect(open).toHaveBeenCalledTimes(1)
      expect(onDates).not.toHaveBeenCalled()
    }
  })

  it("can't be dragged when read only", () => {
    const onDates = draw(true, vi.fn())
    pointer("pointerdown", 100)
    pointer("pointermove", 200)
    pointer("pointerup", 200)
    expect(onDates).not.toHaveBeenCalled()
  })

  it("doesn't open after a drag, though saving the new dates makes the page read only before the click", () => {
    const open = vi.fn()
    const onDates = draw(false, open)
    pointer("pointerdown", 100)
    pointer("pointermove", 164)
    pointer("pointerup", 164)
    expect(onDates).toHaveBeenCalledWith(task, { startDate: addDays(today, 2), dueDate: addDays(today, 5) })
    draw(true, open)
    click()
    expect(open).not.toHaveBeenCalled()
  })
})

describe("the Board's older Done tasks", () => {
  it("show and hide again", () => {
    render(
      <TaskBoard
        tasks={[card("Ancient", { status: "done", completedAt: "2020-01-01T00:00:00Z" })]}
        readOnly={false}
        onOpenTask={() => undefined}
        onMove={() => undefined}
        onReorder={() => undefined}
      />
    )
    expect(host.textContent).not.toContain("Ancient")
    act(() => button("Show 1 older")!.click())
    expect(host.textContent).toContain("Ancient")
    act(() => button("Hide older")!.click())
    expect(host.textContent).not.toContain("Ancient")
    expect(button("Show 1 older")).toBeTruthy()
  })
})
