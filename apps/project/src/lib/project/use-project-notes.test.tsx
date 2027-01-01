// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { useProjectNotes, type ProjectNotesState } from "@/lib/project/use-project-notes"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

/** Each reading of the list, answered when the test says so. */
const server = vi.hoisted(() => ({ reads: [] as ((titles: string[]) => void)[] }))
vi.mock("@/lib/api/project/project-notes", () => ({
  loadProjectNotes: () =>
    new Promise((answer) => {
      server.reads.push((ids) => answer({ canWrite: true, notes: ids.map((id) => ({ id, title: id, body: "" })) }))
    }),
  newProjectNote: async () => ({ id: "new" }),
}))

describe("a project's notes", () => {
  let root: ReturnType<typeof createRoot>
  let state!: ProjectNotesState
  function Notes() {
    state = useProjectNotes("p1")
    return null
  }
  const shown = () => (state.loaded.state === "ready" ? state.loaded.list.notes.map((note) => note.id) : state.loaded.state)

  beforeEach(async () => {
    server.reads = []
    root = createRoot(document.createElement("div"))
    await act(async () => root.render(<Notes />))
  })
  afterEach(() => act(() => root.unmount()))

  it("draws only the reading asked for last, whichever comes back first", async () => {
    await act(async () => void state.reload())
    await act(async () => server.reads[1](["newer"]))
    await act(async () => server.reads[0](["older"]))
    expect(shown()).toEqual(["newer"])
  })

  it("hands a new note back to open only once the list holds it", async () => {
    await act(async () => server.reads[0]([]))
    let opened: string | null = null
    await act(async () => void state.create().then((id) => (opened = id)))
    expect(opened).toBeNull()
    await act(async () => server.reads[1](["new"]))
    expect(opened).toBe("new")
    expect(shown()).toEqual(["new"])
    // It opens with the cursor in it.
    expect(state.justMade).toBe("new")
  })
})
