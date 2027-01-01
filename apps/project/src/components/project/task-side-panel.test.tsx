// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { TaskSidePanel } from "@/components/project/task-side-panel"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { TaskDetail } from "@/lib/api/project/tasks"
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

describe("an open task", () => {
  let host: HTMLDivElement
  let root: ReturnType<typeof createRoot>

  async function open(detail: TaskDetail) {
    api.detail = detail
    await act(async () => root.render(<TooltipProvider><TaskSidePanel taskId="t1" /></TooltipProvider>))
  }
  const dot = () => host.querySelector<HTMLElement>("[data-slot=record-status]")!
  const footer = () =>
    [...host.querySelectorAll<HTMLElement>("[data-record-footer] > div:first-child > button")].map((one) =>
      one.getAttribute("aria-label")
    )
  /** What the dot says once it is clicked. */
  async function said() {
    await act(async () => dot().click())
    return document.querySelector("[data-slot=record-status-tip]")?.textContent ?? ""
  }
  const click = (name: string) =>
    act(async () => document.querySelector<HTMLElement>(`button[aria-label="${name}"]`)!.click())

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
    forgetTask()
    api.calls = []
    api.loads = []
    host = document.createElement("div")
    document.body.append(host)
    root = createRoot(host)
  })
  afterEach(() => {
    act(() => root.unmount())
    host.remove()
    vi.unstubAllGlobals()
  })

  it("lists every field in Details, in order, over the notes, with no ⋮ in the header", async () => {
    await open(detailOf({ dueDate: "2099-03-05" }))
    const lines = [...host.querySelectorAll("[data-slot=property-rows] > *")].map((line) => line.textContent ?? "")
    const order = [
      "Status",
      "Assigned to",
      "Priority",
      "Start day",
      "Due date",
      "Due by",
      "Remind me",
      "Milestone",
      "Repeat",
      "Snooze until",
      "Waiting on",
      "Needs review",
      "Video or Promo",
    ]
    expect(order.map((name) => lines.findIndex((line) => line.startsWith(name)))).toEqual(order.map((_, index) => index))
    const details = host.querySelector("[data-slot=property-rows]")!
    expect(details.compareDocumentPosition(host.querySelector("[data-notes]")!)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(host.querySelector('[aria-label="Task menu"]')).toBeNull()
  })

  it("has a plain dot while nothing needs a look", async () => {
    await open(detailOf())
    expect(dot().getAttribute("aria-label")).toBe("Status: To do")
  })

  it.each([
    ["handed to me and not accepted", { waiting: true, handoverNote: "By Thursday" }, {}, "By Thursday"],
    ["waiting for my review", { status: "done", review: { needed: true, waiting: true, reviewer: me } }, { canReview: true }, "Waiting for your review"],
    ["stuck", { status: "stuck", stuckReason: "No logo" }, {}, "Stuck: No logo"],
    ["overdue", { dueDate: "2020-01-02" }, {}, "Overdue"],
    ["asked for more time", {}, { moreTime: { day: "2099-01-02", reason: "Photos late", askedByName: "Ben", canAnswer: true, answererName: null } }, "Photos late"],
    ["handed back", { handedBack: { byName: "Ben", reason: "Not mine" } }, {}, "Ben handed this back: Not mine"],
  ])("turns the dot orange when it is %s, and says so", async (_name, task, rest, words) => {
    await open(detailOf(task, rest))
    expect(dot().getAttribute("aria-label")).toContain("needs a look")
    expect(await said()).toContain(words)
  })

  it("keeps the dot plain for a task somebody else has not accepted or has to review", async () => {
    await open(
      detailOf({ assignee: ben, waiting: true, status: "done", review: { needed: true, waiting: true, reviewer: ben } })
    )
    expect(dot().getAttribute("aria-label")).not.toContain("needs a look")
  })

  it.each([
    ["nothing waits", {}, {}, ["Completed"]],
    ["it was handed to me", { waiting: true }, {}, ["Accept task", "Hand back", "Completed"]],
    ["I review it", { status: "done", review: { needed: true, waiting: true, reviewer: me } }, { canReview: true }, ["Confirm", "Send back"]],
    ["I answer for more time", {}, { moreTime: { day: "2099-01-02", reason: "x", askedByName: "Ben", canAnswer: true, answererName: null } }, ["Yes, move it", "No, keep the date", "Completed"]],
    ["a teammate finished it", { status: "done", assignee: ben }, {}, ["Thanks"]],
    ["its project is archived", {}, { archived: true }, []],
  ])("shows the right buttons when %s", async (_name, task, rest, buttons) => {
    await open(detailOf(task, rest))
    expect(footer()).toEqual([...buttons, "More for this task"])
  })

  it("lists the rest in the footer's ⋮, Delete last", async () => {
    await open(detailOf({}, { canAskForTime: true }))
    await click("More for this task")
    expect([...document.querySelectorAll("[data-action]")].map((row) => row.textContent)).toEqual([
      "Hand back",
      "Completed",
      "Do today",
      "Follow task",
      "Duplicate",
      "Move to project",
      "Ask for more time",
      "Lock the notes",
      "Earlier versions",
      "Delete task",
    ])
  })

  it("asks why before handing it back, and sends nothing without a reason", async () => {
    await open(detailOf({ waiting: true }))
    await click("Hand back")
    const form = document.querySelector("form")!
    const send = () => act(async () => void form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })))
    await send()
    expect(api.calls).toEqual([])
    const box = form.querySelector("input")!
    expect(box.getAttribute("aria-invalid")).toBe("true")
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(box, "Not my area")
      box.dispatchEvent(new Event("input", { bubbles: true }))
    })
    await send()
    expect(api.calls).toEqual([["handBackProjectTask", ["t1", "Not my area"]]])
    expect(document.querySelector("form")).toBeNull()
  })

  it("asks why in the same dropdown when its status becomes Stuck", async () => {
    await open(detailOf())
    const line = [...host.querySelectorAll<HTMLElement>("[data-slot=property-rows] button")][0]
    await act(async () => line.click())
    const pick = (word: string) =>
      act(async () =>
        [...document.querySelectorAll<HTMLElement>("[role=menuitemradio]")].find((row) => row.textContent === word)!.click()
      )
    await pick("Stuck")
    expect(api.calls).toEqual([])
    expect(document.querySelector("form")).not.toBeNull()
    await act(async () =>
      [...document.querySelectorAll<HTMLElement>("button")].find((one) => one.textContent === "Why is it stuck?")!.click()
    )
    await pick("Doing")
    expect(api.calls).toEqual([["setStatus", { taskId: "t1", status: "doing", stuckReason: null }]])
  })

  it("marks the chat read as it opens", async () => {
    await open(detailOf())
    expect(api.loads).toEqual([["t1", undefined]])
  })
})
