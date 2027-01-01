// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { ProjectFiles } from "@/components/project/project-files"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { ProjectFile } from "@/lib/api/project/task-files"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver
Element.prototype.scrollTo ??= () => undefined
// Less motion asked for, so a row opens at once.
window.matchMedia ??= () => ({ matches: true, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList

const server = vi.hoisted(() => ({ files: [] as unknown[] }))
vi.mock("@/lib/api/project/task-files", () => ({ loadProjectFiles: async () => server.files }))
vi.mock("@/lib/project/use-project-live", () => ({ useProjectLive: () => undefined }))
vi.mock("@/components/shell/shell-layout", () => ({
  useShellRuntime: () => ({}),
  useOptionalShellRuntime: () => ({ config: { dashboardRowsPerPage: 25, styling: {} }, user: { role: "employee" } }),
}))

const file = (id: string, more: Partial<ProjectFile> = {}) =>
  ({
    id,
    name: `${id}.pdf`,
    sizeBytes: 1000,
    picture: false,
    createdAt: "2099-01-01T00:00:00Z",
    uploadedBy: { id: "ben", name: "Ben Ortiz", avatarUrl: "" },
    task: { id: `task-${id}`, title: "Write the brief" },
    ...more,
  }) as unknown as ProjectFile

let root: ReturnType<typeof createRoot>
const onOpenTask = vi.fn()
const onOpenChat = vi.fn()
const names = () => [...document.querySelectorAll("tbody [data-row-name]")].map((cell) => cell.textContent)
const show = (words = "") =>
  act(async () =>
    root.render(
      <TooltipProvider>
        <ProjectFiles projectId="p1" words={words} onClearWords={() => undefined} openTaskId={undefined} onOpenTask={onOpenTask} onOpenChat={onOpenChat} />
      </TooltipProvider>
    )
  )
const heading = (name: string) =>
  act(async () => [...document.querySelectorAll<HTMLElement>("thead button")].find((button) => button.textContent?.includes(name))!.click())

beforeEach(() => {
  onOpenTask.mockClear()
  onOpenChat.mockClear()
  const host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  document.body.innerHTML = ""
})

describe("a project's Files tab", () => {
  beforeEach(() => {
    server.files = [
      file("new", { createdAt: "2099-03-03T00:00:00Z", sizeBytes: 10 }),
      file("chat", { createdAt: "2099-03-02T00:00:00Z", sizeBytes: 9000, task: null }),
      file("old", { createdAt: "2099-03-01T00:00:00Z", sizeBytes: 500, uploadedBy: null }),
    ]
  })

  it("lists the newest first, and the biggest first once Size is clicked", async () => {
    await show()
    expect(names()).toEqual(["new.pdf", "chat.pdf", "old.pdf"])
    await heading("Size")
    expect(names()).toEqual(["chat.pdf", "old.pdf", "new.pdf"])
  })

  it("finds a file by its name, its task or who added it", async () => {
    await show("old")
    expect(names()).toEqual(["old.pdf"])
    await show("the project's chat")
    expect(names()).toEqual(["chat.pdf"])
    await show("former member")
    expect(names()).toEqual(["old.pdf"])
    await show("zebra")
    expect(document.body.textContent).toContain(`No files match "zebra".`)
  })

  it("opens a file's task from its row, or Chat for one sent there", async () => {
    await show()
    const rows = document.querySelectorAll<HTMLElement>("tbody tr")
    await act(async () => rows[0].click())
    expect(onOpenTask).toHaveBeenCalledExactlyOnceWith("task-new")
    await act(async () => rows[1].click())
    expect(onOpenChat).toHaveBeenCalledOnce()
  })

  it("shows a page at a time once there are more than one page holds", async () => {
    server.files = Array.from({ length: 30 }, (_, index) => file(`f${index}`))
    await show()
    expect(names()).toHaveLength(25)
    await act(async () => document.querySelector<HTMLElement>("button[aria-label*='next' i]")!.click())
    expect(names()).toHaveLength(5)
  })
})
