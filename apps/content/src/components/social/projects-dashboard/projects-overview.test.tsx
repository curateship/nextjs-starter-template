// @vitest-environment jsdom

import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const { navigate, widgets } = vi.hoisted(() => ({ navigate: vi.fn(), widgets: vi.fn() }))
vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-router")>()),
  useNavigate: () => navigate,
}))
vi.mock("@/lib/api/content-app/projects", () => ({
  loadContentWidgets: widgets,
  getPartsErrorMessage: () => "failed",
}))

import { ProjectsOverview } from "@/components/social/projects-dashboard/projects-overview"
import type { ProjectsDashboardData } from "@/components/social/projects-dashboard/projects-dashboard"
import { TooltipProvider } from "@/components/ui/tooltip"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

const data = { projects: [], accounts: { accounts: [] }, messages: [], archive: [], research: null } as unknown as ProjectsDashboardData

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>

beforeEach(() => {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  navigate.mockReset()
  widgets.mockReset()
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

async function draw() {
  await act(async () => {
    root.render(
      <TooltipProvider>
        <ProjectsOverview data={data} layout={{ top: { columns: 1, spots: ["runs-waiting"] }, bottom: { columns: 0, spots: [] } }} onChange={() => {}} />
      </TooltipProvider>
    )
  })
  await act(async () => {
    await Promise.resolve()
  })
}

// Tyler, 28 Nov 2026: "Runs waiting on you", "Yes, on top".
describe("Runs waiting on you", () => {
  it("says why each run waits and at which step, and opens it where it belongs", async () => {
    widgets.mockResolvedValue({
      found: [],
      drafts: [],
      runs: [
        { runId: "r1", name: "Pomodoro study video", projectId: "p1", projectName: "Launch", reason: "ok", stepTitle: "Scene picture", updatedAt: new Date().toISOString() },
        { runId: "r2", name: "Transcript to video", projectId: null, projectName: null, reason: "save", stepTitle: null, updatedAt: new Date().toISOString() },
      ],
    })
    await draw()
    expect(host.textContent).toContain("Runs waiting on you")
    expect(host.textContent).toContain("Waits for your OK at Scene picture · Launch")
    expect(host.textContent).toContain("Ready to save")
    const rows = [...host.querySelectorAll("button")].filter((button) => button.textContent?.includes("video"))
    act(() => rows[0].click())
    expect(navigate).toHaveBeenLastCalledWith({ to: "/admin/projects/$projectId", params: { projectId: "p1" }, search: { pane: "flow", run: "r1" } })
    act(() => rows[1].click())
    expect(navigate).toHaveBeenLastCalledWith({ to: "/admin/projects", search: { section: "flow", tab: "runs", run: "r2" } })
  })

  it("says so when no run waits", async () => {
    widgets.mockResolvedValue({ found: [], drafts: [], runs: [] })
    await draw()
    expect(host.textContent).toContain("No run is waiting on you.")
  })
})
