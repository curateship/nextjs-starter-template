import { describe, expect, it } from "vitest"

import { dropEditorUpload, lineUpEditorUploads, startEditorUpload } from "@/lib/video/editor-uploads"

const file = (name: string) => new File(["x"], name, { type: "video/mp4" })

describe("the editor's files waiting to upload (Misc 4)", () => {
  it("lines up every file picked, takes each out as its turn comes, and skips one cancelled while it waited", () => {
    const [first, second, third] = lineUpEditorUploads("project-a", [file("a.mp4"), file("b.mp4"), file("c.mp4")])
    expect(startEditorUpload("project-a", first.id)).toBe(true)
    dropEditorUpload("project-a", second.id)
    expect(startEditorUpload("project-a", second.id)).toBe(false)
    expect(startEditorUpload("project-a", third.id)).toBe(true)
    // Taken once: a second start is refused.
    expect(startEditorUpload("project-a", third.id)).toBe(false)
  })

  it("keeps each project's line apart", () => {
    const [mine] = lineUpEditorUploads("project-b", [file("a.mp4")])
    expect(startEditorUpload("project-c", mine.id)).toBe(false)
    expect(startEditorUpload("project-b", mine.id)).toBe(true)
  })
})
