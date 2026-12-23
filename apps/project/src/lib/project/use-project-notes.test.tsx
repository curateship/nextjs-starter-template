// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { ProjectNote } from "@/lib/api/project/project-notes"
import { useProjectNotes, type ProjectNotesState } from "@/lib/project/use-project-notes"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const did = vi.hoisted(() => ({ steps: [] as string[] }))
vi.mock("@/lib/api/project/project-notes", () => ({
  loadProjectNotes: async () => {
    did.steps.push("load")
    return { canWrite: true, notes: [] }
  },
  duplicateNote: async (id: string) => {
    did.steps.push(`copy ${id}`)
    return { id: "copy" }
  },
  newProjectNote: async () => ({ id: "new" }),
  deleteNote: async () => undefined,
  moveNote: async () => undefined,
}))

describe("duplicating a project's note", () => {
  let root: ReturnType<typeof createRoot>
  let state!: ProjectNotesState
  function Notes() {
    state = useProjectNotes("p1")
    return null
  }

  beforeEach(async () => {
    root = createRoot(document.createElement("div"))
    await act(async () => root.render(<Notes />))
    did.steps = []
  })
  afterEach(() => act(() => root.unmount()))

  const duplicate = async () => {
    let id: string | null = null
    await act(async () => {
      id = await state.duplicate({ id: "n1" } as ProjectNote)
    })
    return id
  }

  it("saves what was just typed, copies, then loads the list before handing the copy back to open", async () => {
    state.saveOpen.current = async () => {
      did.steps.push("save")
      return true
    }
    expect(await duplicate()).toBe("copy")
    expect(did.steps).toEqual(["save", "copy n1", "load"])
    // Opened to read, not with the cursor in it as a new note is.
    expect(state.justMade).toBeNull()
  })

  it("makes no copy when those words could not be saved", async () => {
    state.saveOpen.current = async () => false
    expect(await duplicate()).toBeNull()
    expect(did.steps).toEqual([])
  })
})
