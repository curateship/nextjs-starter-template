// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { TaskCard } from "@/lib/api/project/tasks"
import { saveShown, useOpenTaskLoad, useShownTasks } from "@/lib/project/shown-changes"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

/** A promise the test settles when it wants the server to answer. */
function later<T = void>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => (resolve = done))
  return { promise, resolve }
}

const saved = { id: "t1", title: "Fonts", status: "todo", priority: "normal" } as TaskCard

describe("a task's change on screen before it has saved", () => {
  let host: HTMLDivElement
  let root: ReturnType<typeof createRoot>

  function List({ tasks }: { tasks: TaskCard[] }) {
    return useShownTasks(tasks).map((task) => `${task.status} ${task.priority}`).join()
  }
  const draw = (task: TaskCard) => act(async () => root.render(<List tasks={[task]} />))

  beforeEach(async () => {
    host = document.createElement("div")
    root = createRoot(host)
    await draw(saved)
  })
  afterEach(() => act(() => root.unmount()))

  it("shows at once, stays until the fresh tasks are here, then leaves them as loaded", async () => {
    const save = later<boolean>()
    const reload = later()
    const invalidate = vi.fn(() => reload.promise)
    let done!: Promise<boolean>
    await act(async () => {
      done = saveShown({ router: { invalidate }, taskId: "t1", patch: { status: "done" }, save: () => save.promise })
    })
    expect(host.textContent).toBe("done normal")

    await act(async () => save.resolve(true))
    // Saved, but the lists still hold the old task: the old status must not flash back.
    expect(invalidate).toHaveBeenCalledWith({ sync: true })
    expect(host.textContent).toBe("done normal")

    await draw({ ...saved, status: "done" })
    await act(async () => reload.resolve())
    expect(await done).toBe(true)
    expect(host.textContent).toBe("done normal")
  })

  it("goes back when the save is refused, and leaves another change to the same task alone", async () => {
    const status = later<boolean>()
    const priority = later<boolean>()
    const router = { invalidate: async () => undefined }
    await act(async () => {
      void saveShown({ router, taskId: "t1", patch: { status: "done" }, save: () => status.promise })
      void saveShown({ router, taskId: "t1", patch: { priority: "high" }, save: () => priority.promise })
    })
    expect(host.textContent).toBe("done high")
    await act(async () => status.resolve(false))
    expect(host.textContent).toBe("todo high")
    await act(async () => priority.resolve(false))
    expect(host.textContent).toBe("todo normal")
  })

  it("waits for the open task's own copy too", async () => {
    const own = later()
    const load = () => own.promise
    function Open() {
      useOpenTaskLoad("t1", load)
      return null
    }
    const panel = createRoot(document.createElement("div"))
    await act(async () => panel.render(<Open />))
    await act(async () => {
      void saveShown({
        router: { invalidate: async () => undefined },
        taskId: "t1",
        patch: { status: "doing" },
        save: async () => true,
      })
    })
    expect(host.textContent).toBe("doing normal")
    await act(async () => own.resolve())
    expect(host.textContent).toBe("todo normal")
    act(() => panel.unmount())
  })

  it("shows a value a window asked for only once it has saved", async () => {
    const save = later<boolean>()
    const reload = later()
    await act(async () => {
      void saveShown({
        router: { invalidate: () => reload.promise },
        taskId: "t1",
        patch: { status: "stuck" },
        save: () => save.promise,
        asked: true,
      })
    })
    expect(host.textContent).toBe("todo normal")
    await act(async () => save.resolve(true))
    expect(host.textContent).toBe("stuck normal")
    await act(async () => reload.resolve())
  })
})
