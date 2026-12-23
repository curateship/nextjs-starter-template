// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { MeetingDialog } from "@/components/project/meeting-dialog"
import { ProjectsDashboard } from "@/components/project/projects-dashboard"
import { SaveViewDialog } from "@/components/project/saved-views"
import { TaskPlanCard } from "@/components/project/task-plan-card"
import { TeamsDashboard } from "@/components/project/teams-dashboard"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { ProjectsPage } from "@/lib/api/project/projects"
import type { TaskDetail } from "@/lib/api/project/tasks"
import type { TeamListRow } from "@/lib/api/project/teams"
import { NO_CLIENT_FILTER } from "@/lib/project/clients"
import { TEAM_MIDDLE_TAB_KEY } from "@/lib/project/panel-keys"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver
Element.prototype.scrollIntoView ??= () => undefined
Element.prototype.hasPointerCapture ??= () => false

const navigate = vi.hoisted(() => vi.fn(async (_options: unknown) => undefined))
const repeats = vi.hoisted(() => [] as unknown[])
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
  useRouter: () => ({ invalidate: async () => undefined }),
  useNavigate: () => navigate,
  useRouterState: () => ({}),
  getRouteApi: () => ({ useLoaderData: () => ({ user: { id: "me", name: "Tyler", role: "admin" } }) }),
}))
vi.mock("@/components/shell/shell-layout", () => ({
  useShellRuntime: () => ({ config: { dashboardRowsPerPage: 25 } }),
  useOptionalShellRuntime: () => null,
}))
vi.mock("@/lib/api/project/tasks", async (original) => ({
  ...(await original<object>()),
  setTaskRepeat: async (data: { repeat: unknown }) => void repeats.push(data.repeat),
}))

let root: ReturnType<typeof createRoot>
beforeEach(() => {
  navigate.mockClear()
  repeats.length = 0
  localStorage.clear()
  const host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  document.body.innerHTML = ""
})

const render = (node: React.ReactNode) => act(async () => root.render(<TooltipProvider>{node}</TooltipProvider>))
const field = (id: string) => document.getElementById(id) as HTMLInputElement
const button = (name: string) =>
  [...document.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent)?.trim() === name)!
const click = (name: string) => act(async () => button(name).click())
const type = (input: HTMLInputElement, value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value)
    input.dispatchEvent(new Event("input", { bubbles: true }))
  })

describe("a new meeting's times", () => {
  const ends = () => field("meeting-end").value
  beforeEach(() =>
    render(
      <MeetingDialog
        open
        meeting={null}
        day="2099-03-05"
        color="blue"
        members={[]}
        myUserId="me"
        teamZone="UTC"
        onClose={() => undefined}
      />
    )
  )

  it("moves the end with the start, and with the length last given to it", async () => {
    await type(field("meeting-start"), "14:00")
    expect(ends()).toBe("14:30")
    await type(field("meeting-end"), "15:00")
    await type(field("meeting-start"), "09:00")
    expect(ends()).toBe("10:00")
  })

  it("holds the end at 23:59 and gives the length back when the start moves earlier", async () => {
    await type(field("meeting-start"), "23:45")
    expect(ends()).toBe("23:59")
    await type(field("meeting-start"), "14:00")
    expect(ends()).toBe("14:30")
  })

  it("leaves the end alone while the start is half typed", async () => {
    await type(field("meeting-start"), "")
    expect(ends()).toBe("10:30")
  })
})

describe("a repeat just picked", () => {
  /** Picks a row of the Repeat dropdown by keyboard, as the mouse does. */
  async function pick(dueDate: string | null, label: string) {
    const detail = {
      task: { id: "t1", projectId: "p1", dueDate, repeat: null, snoozedUntil: null },
      milestones: [],
      milestoneId: null,
      waitingOn: [],
      holdingUp: { tasks: [], elsewhere: 0 },
      myReminder: null,
    } as unknown as TaskDetail
    await render(
      <TaskPlanCard
        detail={detail}
        readOnly={false}
        busy={false}
        change={async (work) => {
          await work()
          return true
        }}
      />
    )
    const press = (at: Element, key: string) =>
      act(async () => void at.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })))
    await press(field("task-repeat"), "Enter")
    const option = [...document.querySelectorAll("[role=option]")].find((row) => row.textContent === label)!
    await press(option, "Enter")
  }

  // 5 March 2099 is a Thursday.
  it.each([
    ["Every week", { every: "week", weekDays: [4] }],
    ["Every 2 weeks", { every: "two_weeks", weekDays: [4] }],
    ["Every month", { every: "month", monthDay: 5 }],
  ])("starts %s on the day the task is due", async (label, repeat) => {
    await pick("2099-03-05", label)
    expect(repeats).toEqual([repeat])
  })

  it("starts on today's weekday with no due date", async () => {
    await pick(null, "Every week")
    expect(repeats).toEqual([{ every: "week", weekDays: [new Date().getDay()] }])
  })
})

describe("saving a view", () => {
  const suggested = async (filters: React.ComponentProps<typeof SaveViewDialog>["filters"]) => {
    const window = (open: boolean) => (
      <SaveViewDialog open={open} filters={filters} here={{ screen: "my-tasks" }} onClose={() => undefined} />
    )
    await render(window(false))
    await render(window(true))
    return document.querySelector<HTMLInputElement>("[role=dialog] input")!.value
  }

  it("names it after its status, due date and client", async () => {
    expect(await suggested({ status: "stuck", due: "overdue", client: "Acme" })).toBe("Stuck · Overdue · Acme")
  })

  it("says No client in words", async () => {
    expect(await suggested({ client: NO_CLIENT_FILTER })).toBe("No client")
  })
})

describe("the Teams dashboard's numbers", () => {
  const team = {
    id: "acme",
    name: "Acme",
    checkinTime: "09:00",
    timeZone: "UTC",
    people: 3,
    openProjects: 1,
    archivedProjects: 0,
    today: { state: "counted", checkedIn: 1, expected: 3 },
    stuck: 3,
    overdue: 2,
  } as TeamListRow
  beforeEach(async () => {
    localStorage.setItem(TEAM_MIDDLE_TAB_KEY, "calendar")
    await render(<TeamsDashboard teams={[team]} settings={null} />)
  })

  it.each([
    ["Acme: 3 stuck", { status: "stuck" }],
    ["Acme: 2 overdue", { due: "overdue" }],
  ])("%s opens those tasks, on the Tasks tab", async (name, search) => {
    await click(name)
    expect(navigate).toHaveBeenCalledExactlyOnceWith({ to: "/teams/$teamId", params: { teamId: "acme" }, search })
    expect(localStorage.getItem(TEAM_MIDDLE_TAB_KEY)).toBe("tasks")
  })

  it("still opens those tasks in a browser that keeps nothing", async () => {
    const blocked = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked")
    })
    await click("Acme: 3 stuck")
    blocked.mockRestore()
    expect(navigate).toHaveBeenCalledOnce()
  })

  it("Checked in today opens the team on the tab it was left on", async () => {
    await click("Acme: 1 of 3 checked in today")
    expect(navigate).toHaveBeenCalledExactlyOnceWith({ to: "/teams/$teamId", params: { teamId: "acme" } })
    expect(localStorage.getItem(TEAM_MIDDLE_TAB_KEY)).toBe("calendar")
  })
})

describe("searching the Projects dashboard", () => {
  const project = (id: string, name: string, client: string | null) =>
    ({
      id,
      name,
      color: "blue",
      archived: false,
      personal: false,
      starred: false,
      counts: { todo: 1, doing: 0, done: 0, stuck: 0, archived: 0 },
      dated: [],
      slowingAt: 1,
      behindAt: 3,
      lead: null,
      client,
      category: null,
      team: { id: "acme", name: "Acme" },
      dueDate: null,
    }) as ProjectsPage["projects"][number]

  it("finds a client's projects, and Clear empties the search and the filters", async () => {
    const onFilter = vi.fn()
    await render(
      <ProjectsDashboard
        filter={{}}
        onFilter={onFilter}
        settings={null}
        onSettings={async () => undefined}
        page={{
          team: null,
          siteAdmin: true,
          teams: [{ id: "acme", name: "Acme" }],
          teamFilter: null,
          projects: [project("p1", "Website", "Hart Dental"), project("p2", "Brochure", null)],
        }}
      />
    )
    const search = document.querySelector<HTMLInputElement>("input[name=project-search]")!
    const table = () => document.querySelector("table")!.textContent
    await type(search, "hart")
    expect(table()).toContain("Website")
    expect(table()).not.toContain("Brochure")
    await type(search, "nothing like it")
    onFilter.mockClear()
    await click("Clear")
    expect(search.value).toBe("")
    expect(onFilter).toHaveBeenCalledExactlyOnceWith({
      team: undefined,
      client: undefined,
      category: undefined,
      group: undefined,
    })
    expect(table()).toContain("Brochure")
  })
})
