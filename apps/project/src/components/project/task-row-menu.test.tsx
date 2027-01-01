// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { useTaskRowMenu } from "@/components/project/task-row-menu"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { TaskCard, TaskDetail } from "@/lib/api/project/tasks"
import { todayKey } from "@/lib/project/dates"
import { forgetTask } from "@/lib/project/opened-tasks"

const api = vi.hoisted(() => ({ detail: {} as unknown, loads: [] as unknown[], calls: [] as [string, unknown][] }))
vi.mock("@/lib/api/project/tasks", () => {
  const call = (name: string) => async (...args: unknown[]) => void api.calls.push([name, args.length === 1 ? args[0] : args])
  return {
    loadTask: async (taskId: string, options?: unknown) => {
      api.loads.push([taskId, options])
      return api.detail
    },
    ...Object.fromEntries(
      [
        "acceptProjectTask",
        "answerMoreTaskTime",
        "askForMoreTaskTime",
        "assignProjectTask",
        "deleteProjectTask",
        "duplicateProjectTask",
        "findTasksToWaitFor",
        "followProjectTask",
        "handBackProjectTask",
        "moveProjectTask",
        "reviewProjectTask",
        "saveTask",
        "setStatus",
        "setTaskNeedsReview",
        "setTaskRepeat",
        "thankForProjectTask",
      ].map((name) => [name, call(name)])
    ),
  }
})
vi.mock("@/lib/api/project/team-running", () => ({ loadTeamDaysOff: async () => null, loadRoom: async () => ({}) }))
vi.mock("@/lib/project/use-project-live", () => ({ useProjectLive: () => undefined }))
vi.mock("@/components/project/task-notes", () => ({ LiveTaskNotes: () => <div data-notes="" />, NoteVersionsList: () => null }))
vi.mock("@/components/project/task-chat", () => ({ ChatThread: () => null }))
vi.mock("@/components/project/notes/note-block-drawings", () => ({ CommentsBox: () => null }))
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<typeof import("@tanstack/react-router")>()),
  useNavigate: () => async () => undefined,
  useRouter: () => ({ invalidate: async () => undefined, state: { location: { pathname: "/dashboard", search: {} } } }),
  getRouteApi: () => ({ useLoaderData: () => ({ user: { id: "me" } }) }),
  Link: ({ children }: { children: React.ReactNode }) => <a href="/">{children}</a>,
}))

const ben = { id: "ben", name: "Ben", avatarUrl: "" }
const me = { id: "me", name: "Me", avatarUrl: "" }

function detailOf(task: object = {}, rest: object = {}): TaskDetail {
  return {
    task: {
      id: "t1",
      projectId: "p1",
      title: "Pick fonts",
      status: "todo",
      stuckReason: null,
      dueDate: null,
      dueAt: null,
      startDate: null,
      assignee: me,
      assignedBy: { id: "ben", name: "Ben" },
      waiting: false,
      handoverNote: null,
      review: { needed: false, waiting: false, reviewer: null },
      formerAssigneeName: null,
      handedBack: null,
      priority: "normal",
      dueMoves: 0,
      repeat: null,
      snoozedUntil: null,
      waitingOn: null,
      notes: "",
      notesLocked: false,
      ...task,
    },
    comments: [],
    noteLinks: {},
    files: [],
    assignable: [me, ben],
    following: false,
    archived: false,
    canDelete: true,
    history: [],
    moveTargets: [],
    waitingOn: [],
    myReminder: null,
    holdingUp: { tasks: [], elsewhere: 0 },
    canAskForReview: true,
    canReview: false,
    thanked: false,
    milestoneId: null,
    milestones: [{ id: "m1", name: "Launch", dueDate: null }],
    link: null,
    canSetLink: true,
    moreTime: null,
    canAskForTime: false,
    ...rest,
  } as unknown as TaskDetail
}


type Options = Partial<Parameters<typeof useTaskRowMenu>[0]>

/** A tab with one task on it and space beside it. */
function Tab({ task, ...options }: Options & { task: TaskCard }) {
  const menu = useTaskRowMenu({
    taskOf: (id) => (id === task.id ? task : undefined),
    canDelete: () => true,
    massSelect: null,
    onEmpty: () => undefined,
    ...options,
  })
  return (
    <>
      <div data-space="" {...menu.area}>
        <div data-task-id={task.id}>{task.title}</div>
      </div>
      {menu.drawn}
    </>
  )
}

describe("a task's right-click", () => {
  let host: HTMLDivElement
  let root: ReturnType<typeof createRoot>

  async function rightClick(detail: TaskDetail, options: Options = {}, on = "[data-task-id]") {
    api.detail = detail
    await act(async () =>
      root.render(
        <TooltipProvider>
          <Tab task={detail.task as unknown as TaskCard} {...options} />
        </TooltipProvider>
      )
    )
    await act(
      async () =>
        void host
          .querySelector(on)!
          .dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 40, clientY: 60 }))
    )
  }
  const items = () => [...document.querySelectorAll<HTMLElement>("[role=menuitem], [role=menuitemcheckbox]")]
  const names = () => items().map((item) => item.textContent)
  const pick = (name: string) => act(async () => items().find((item) => item.textContent === name)!.click())

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
    forgetTask()
    api.calls = []
    host = document.createElement("div")
    document.body.append(host)
    root = createRoot(host)
  })
  afterEach(() => {
    act(() => root.unmount())
    document.body.innerHTML = ""
    vi.unstubAllGlobals()
  })

  it("lists what the task's own footer lists", async () => {
    await rightClick(detailOf({ assignedBy: null }))
    expect(names()).toEqual([
      "Completed",
      "Do today",
      "Follow task",
      "Duplicate",
      "Move to project",
      "Lock the notes",
      "Earlier versions",
      "Delete task",
    ])
    await pick("Do today")
    expect(api.calls).toEqual([["saveTask", { taskId: "t1", dueDate: todayKey() }]])
  })

  it("asks before it deletes, and names the task", async () => {
    await rightClick(detailOf())
    await pick("Delete task")
    expect(api.calls).toEqual([])
    expect(document.querySelector("[role=alertdialog], [role=dialog]")?.textContent).toContain("Pick fonts")
  })

  it("leaves Delete off a task this person may not delete", async () => {
    await rightClick(detailOf({}, { canDelete: false }), { canDelete: () => false })
    expect(names()).not.toContain("Delete task")
  })

  it("only offers what changes nothing on an archived project, and starts nothing there", async () => {
    await rightClick(detailOf({}, { archived: true, canDelete: false }), { readOnly: true })
    expect(names()).toEqual(["Follow task", "Earlier versions"])
    const onEmpty = vi.fn()
    await rightClick(detailOf({}, { archived: true }), { readOnly: true, onEmpty }, "[data-space]")
    expect(onEmpty).not.toHaveBeenCalled()
  })

  it("hands empty space back with where the mouse was", async () => {
    const onEmpty = vi.fn()
    await rightClick(detailOf(), { onEmpty }, "[data-space]")
    expect(onEmpty).toHaveBeenCalledWith({ kind: "new" }, { x: 40, y: 60 })
  })

  it("turns Mass select on from the task, where the tab has it", async () => {
    const onToggle = vi.fn()
    await rightClick(detailOf(), { massSelect: { on: false, onToggle } })
    await pick("Mass select")
    expect(onToggle).toHaveBeenCalledWith("t1")
  })
})
