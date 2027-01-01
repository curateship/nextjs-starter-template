import { describe, expect, it } from "vitest"

import { projectDeleteWords, type ProjectDeleteImpact } from "./project-delete-words"

const nothing: ProjectDeleteImpact = { projects: 1, refusals: [], videos: 0, carousels: 0, thumbnails: 0, ideas: 0, research: 0 }

describe("the question before a project is deleted", () => {
  it("counts what goes with it", () => {
    expect(projectDeleteWords({ ...nothing, videos: 3, carousels: 1, research: 1200 })).toBe(
      "3 videos, 1 carousel and 1,200 research results go with it, files included. Posts already made stay on their networks. This can't be undone."
    )
    expect(projectDeleteWords({ ...nothing, videos: 1 })).toContain("1 video goes with it")
  })

  it("says so when nothing else goes", () => {
    expect(projectDeleteWords(nothing)).toContain("It holds no videos, carousels or ideas, so nothing else goes.")
  })

  it("names the ones that are kept, and refuses when none can go", () => {
    const why = "Busy still holds 1 keyword. Remove its keywords first, then delete it."
    expect(projectDeleteWords({ ...nothing, refusals: [why] })).toContain(`1 of the projects is kept: ${why}`)
    expect(() => projectDeleteWords({ ...nothing, projects: 0, refusals: [why] })).toThrow(why)
  })
})
