// @vitest-environment jsdom
import * as React from "react"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { MyTaskRows } from "@/components/project/my-task-rows"
import { TaskBoard } from "@/components/project/task-board"
import { TaskCalendar } from "@/components/project/task-calendar"
import { TaskList } from "@/components/project/task-list"
import { TaskRenameArea } from "@/components/project/task-rename"
import { TaskRightClickMenu } from "@/components/project/task-right-click"
import { TaskTimeline } from "@/components/project/task-timeline"
import { ThreePanels } from "@/components/project/three-panels"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { TaskCard } from "@/lib/api/project/tasks"
import { canDoToday, todayKey } from "@/lib/project/dates"
import { addDays } from "@/lib/project/days"
import { useShownTasks } from "@/lib/project/shown-changes"

const server = vi.hoisted(() => ({
  saved: [] as Record<string, unknown>[],
  refuse: false,
  errors: [] as string[],
  warnings: [] as string[],
  daysOff: null as unknown,
}))
/** Whether each side panel is shut, as the panel library would answer. */
const shut = vi.hoisted(() => ({ left: false, right: false }))

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
  useRouter: () => ({ invalidate: async () => undefined }),
  useNavigate: () => vi.fn(),
  getRouteApi: () => ({ useLoaderData: () => ({ user: { id: "me", name: "Tyler", role: "admin" } }) }),
}))
vi.mock("@/components/shell/shell-layout", () => ({
  useShellRuntime: () => ({ config: { dashboardRowsPerPage: 25 } }),
  useOptionalShellRuntime: () => null,
}))
vi.mock("@/lib/api/project/tasks", async (original) => ({
  ...(await original<object>()),
  saveTask: async (data: Record<string, unknown>) => {
    server.saved.push(data)
    if (server.refuse) throw new Error("Refused")
  },
}))
vi.mock("@/lib/project/use-days-off", () => ({ useDaysOff: () => server.daysOff }))
vi.mock("@/lib/toast/error-toast", () => ({
  showErrorToast: (words: string) => void server.errors.push(words),
  dismissErrorToast: () => undefined,
}))
vi.mock("sonner", () => ({ toast: { warning: (words: string) => void server.warnings.push(words) } }))
vi.mock("@/lib/layout/wide-screen", () => ({ useWideScreen: () => true }))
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
  ResizablePanel: ({ id, panelRef, children }: { id: string; panelRef?: React.RefObject<unknown>; children: React.ReactNode }) => {
    const side = id === "middle" ? null : (id as "left" | "right")
    React.useImperativeHandle(panelRef, () => ({
      isCollapsed: () => (side ? shut[side] : false),
      expand: () => side && (shut[side] = false),
      collapse: () => side && (shut[side] = true),
    }))
    return <div>{children}</div>
  },
}))

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
  Element.prototype.scrollIntoView ??= () => undefined
  Element.prototype.hasPointerCapture ??= () => false
  globalThis.PointerEvent ??= MouseEvent as unknown as typeof PointerEvent
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: () => undefined, removeEventListener: () => undefined }))
  Object.assign(server, { saved: [], refuse: false, errors: [], warnings: [], daysOff: null })
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  document.body.innerHTML = ""
  vi.unstubAllGlobals()
})

const today = todayKey()

function card(id: string, overrides: Partial<TaskCard> = {}): TaskCard {
  return {
    id,
    projectId: "p1",
    projectName: "Website",
    projectClient: null,
    title: `Title of ${id}`,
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

const nothing = () => undefined
const draw = (node: React.ReactNode) => act(() => root.render(<TooltipProvider>{node}</TooltipProvider>))

/** Every tab that draws tasks, with two in it. */
const VIEWS: Record<string, (tasks: TaskCard[], onOpen: (id: string) => void) => React.ReactNode> = {
  List: (tasks, onOpen) => <TaskList tasks={tasks} readOnly={false} onOpenTask={(task) => onOpen(task.id)} onDelete={nothing} />,
  "my own List": (tasks, onOpen) => (
    <MyTaskRows
      tasks={tasks}
      openTaskId={undefined}
      groups={[{ key: "all", label: "All" }]}
      groupsOf={() => ["all"]}
      foldsKey="test-folds"
      bulk={{ people: [], projects: [] }}
      onDrop={undefined}
      onOpenTask={(task) => onOpen(task.id)}
      addTask={() => null}
      emptyText="None"
    />
  ),
  Board: (tasks, onOpen) => <TaskBoard tasks={tasks} readOnly={false} openTaskId={undefined} onOpenTask={onOpen} onMove={nothing} onReorder={nothing} />,
  Calendar: (tasks, onOpen) => <TaskCalendar tasks={tasks} readOnly={false} onOpenTask={onOpen} onDueDate={nothing} />,
  Timeline: (tasks, onOpen) => <TaskTimeline tasks={tasks} groupsOf={() => []} readOnly={false} onOpenTask={onOpen} onDates={nothing} />,
}

function Tab({ view, readOnly = false, onOpen = nothing }: { view: keyof typeof VIEWS; readOnly?: boolean; onOpen?: (id: string) => void }) {
  const dates = { startDate: today, dueDate: today }
  const tasks = useShownTasks(React.useMemo(() => [card("one", dates), card("two", dates)], [])) // eslint-disable-line react-hooks/exhaustive-deps
  return <TaskRenameArea readOnly={readOnly}>{VIEWS[view](tasks, onOpen)}</TaskRenameArea>
}

const rowOf = (id: string) => host.querySelector<HTMLElement>(`[data-task-id="${id}"]`)!
/** The deepest element holding the task's name. */
const nameOf = (id: string) =>
  [rowOf(id), ...rowOf(id).querySelectorAll<HTMLElement>("*")].filter((each) => each.textContent?.includes(`Title of ${id}`)).at(-1)!
const field = () => host.querySelector<HTMLInputElement>("[data-task-name-field]")

function press(target: Element, detail: number) {
  act(() => {
    target.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, detail }))
    target.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail }))
  })
}
function doubleClick(target: Element, second: () => Element = () => target) {
  press(target, 1)
  press(second(), 2)
}
function type(words: string) {
  const input = field()!
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, words)
    input.dispatchEvent(new Event("input", { bubbles: true }))
  })
}
const key = (name: string) =>
  act(async () => void field()!.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true })))

/** Tyler, 27 Dec 2026: "Double clicking on a task let me rename it". */
describe("double-clicking a task", () => {
  it.each(Object.keys(VIEWS))("types over its name on the %s, and Enter saves it", async (view) => {
    draw(<Tab view={view} />)
    doubleClick(nameOf("one"))
    expect(field()?.value).toBe("Title of one")
    expect(document.activeElement).toBe(field())
    type("  A better name ")
    await key("Enter")
    expect(server.saved).toEqual([{ taskId: "one", title: "A better name" }])
    expect(field()).toBeNull()
  })

  it("opens the task once, on the first click", () => {
    const open = vi.fn()
    draw(<Tab view="Board" onOpen={open} />)
    doubleClick(nameOf("one"))
    expect(open.mock.calls).toEqual([["one"]])
  })

  it("renames the task first clicked when the list slides under the mouse, and opens no other", () => {
    const open = vi.fn()
    draw(<Tab view="Board" onOpen={open} />)
    doubleClick(nameOf("one"), () => nameOf("two"))
    expect(field()?.getAttribute("aria-label")).toBe("Rename Title of one")
    expect(open.mock.calls).toEqual([["one"]])
  })

  it("saves on a click elsewhere, and only once", async () => {
    draw(<Tab view="List" />)
    doubleClick(nameOf("one"))
    type("Elsewhere")
    await act(async () => field()!.blur())
    expect(server.saved).toEqual([{ taskId: "one", title: "Elsewhere" }])
  })

  it("puts the name back on Escape, and saves nothing for the same name", async () => {
    draw(<Tab view="List" />)
    doubleClick(nameOf("one"))
    type("Never mind")
    await key("Escape")
    expect(nameOf("one").textContent).toBe("Title of one")
    doubleClick(nameOf("one"))
    await key("Enter")
    expect(server.saved).toEqual([])
  })

  it("refuses an empty name and says so", async () => {
    draw(<Tab view="List" />)
    doubleClick(nameOf("one"))
    type("   ")
    await key("Enter")
    expect(server.saved).toEqual([])
    expect(server.errors).toEqual(["The task title can't be empty."])
    expect(nameOf("one").textContent).toBe("Title of one")
  })

  it("keeps what was typed when the server refuses it", async () => {
    server.refuse = true
    draw(<Tab view="List" />)
    doubleClick(nameOf("one"))
    type("Refused name")
    await key("Enter")
    expect(server.errors).toHaveLength(1)
    expect(field()?.value).toBe("Refused name")
  })

  it("leaves the task's own buttons, and an archived project's tasks, alone", () => {
    draw(<Tab view="List" />)
    doubleClick(host.querySelector('button[aria-label="Open Title of one"]')!)
    expect(field()).toBeNull()
    draw(<Tab view="List" readOnly />)
    doubleClick(nameOf("one"))
    expect(field()).toBeNull()
  })
})

/** Tyler, 27 Dec 2026: 'In tasks right click. Add a "Do today" for overdue and no dates tasks'. */
describe("Do today", () => {
  const yesterday = addDays(today, -1)
  const items = () => [...document.querySelectorAll<HTMLElement>("[role=menuitem]")]
  const menu = (task: TaskCard) =>
    draw(
      <TaskRightClickMenu at={{ x: 1, y: 1 }} task={task} today={today} onClose={nothing} canDelete onDuplicate={nothing} onDelete={nothing} />
    )

  it("is first in the menu of an overdue task and one with no date, and makes it due today", async () => {
    for (const dueDate of [yesterday, null]) {
      server.saved.length = 0
      menu(card("one", { dueDate }))
      expect(items().map((item) => item.textContent)).toEqual(["Do today", "Duplicate", "Delete"])
      await act(async () => items()[0].click())
      expect(server.saved).toEqual([{ taskId: "one", dueDate: today }])
    }
  })

  it("says when the person is away today", async () => {
    server.daysOff = { holidays: [{ day: today, name: "Tet" }], away: [] }
    menu(card("one"))
    await act(async () => items()[0].click())
    expect(server.warnings).toHaveLength(1)
    expect(server.warnings[0]).toContain("Tet")
  })

  it("is left out where there is nothing to change", () => {
    const late = new Date()
    late.setHours(0, 0, 0, 1)
    expect(canDoToday(card("one", { dueDate: today }), today)).toBe(false)
    // Due today and its time has passed: late, but already on today.
    expect(canDoToday(card("one", { dueDate: today, dueAt: late.toISOString() }), today)).toBe(false)
    expect(canDoToday(card("one", { dueDate: addDays(today, 1) }), today)).toBe(false)
    expect(canDoToday(card("one", { dueDate: yesterday, status: "done" }), today)).toBe(false)
    expect(canDoToday(card("one", { status: "archived" }), today)).toBe(false)
    expect(canDoToday(card("one", { dueDate: yesterday, status: "stuck" }), today)).toBe(true)
    menu(card("one", { dueDate: today }))
    expect(items().map((item) => item.textContent)).toEqual(["Duplicate", "Delete"])
  })
})

/** Project's own frame follows the shell's rule (`shared/three-panels.test.tsx` has the rest of it). */
describe("a task clicked while the right panel is shut", () => {
  const settle = () => act(async () => new Promise((done) => setTimeout(done, 120)))
  const frame = (showRightFor: string | undefined, open: string, keptRight?: string) =>
    draw(
      <ThreePanels
        layoutKey="test"
        showRightFor={showRightFor}
        keptRight={keptRight}
        left={{ label: "Page", showLabel: "Show my page", content: null }}
        middle={{
          label: "Tasks",
          content: <TaskList tasks={[card("one"), card("two")]} openTaskId={open} readOnly onOpenTask={nothing} />,
        }}
        right={{ label: "Task", showLabel: "Show the task", content: null }}
      />
    )

  it("opens the panel for the task that opened by itself, for another, and for the same one again", async () => {
    shut.right = true
    frame(undefined, "one")
    await settle()
    expect(shut.right).toBe(true)
    press(nameOf("one"), 1)
    await settle()
    expect(shut.right).toBe(false)

    shut.right = true
    frame("two", "two")
    await settle()
    expect(shut.right).toBe(false)

    shut.right = true
    press(nameOf("two"), 1)
    await settle()
    expect(shut.right).toBe(false)
  })

  it("stays shut on the way back from a project's Notes, and opens for a task clicked after that", async () => {
    shut.right = false
    frame("one", "one", "one")
    await settle()
    shut.right = true
    // Notes shows its own first note, which the address doesn't name.
    frame(undefined, "one", "one")
    frame("one", "one", "one")
    await settle()
    expect(shut.right).toBe(true)
    frame("two", "two", "two")
    await settle()
    expect(shut.right).toBe(false)
  })
})
