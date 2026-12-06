import { describe, expect, it } from "vitest"

import { descriptionCount, fillAiSections, layOutTemplate, waitingAiSections } from "@/lib/video/video-description"
import type { TemplateSection } from "@/lib/social/youtube/options"

describe("a video's description", () => {
  it("counts the typed words against 5,000", () => {
    expect(descriptionCount("  Just words.  ")).toMatchObject({ characters: 11, over: false })
    expect(descriptionCount("x".repeat(5_001))).toMatchObject({ characters: 5_001, over: true })
    expect(descriptionCount("x".repeat(5_000)).over).toBe(false)
  })

  it("lays out the Tutorial template and fills its AI section", () => {
    const sections: TemplateSection[] = [
      { name: "Hook", kind: "ai", text: "" },
      { name: "Sign-off", kind: "fixed", text: "Subscribe for more." },
    ]
    const laidOut = layOutTemplate(sections)
    expect(laidOut).toBe("[Hook]\n\nSubscribe for more.")
    expect(waitingAiSections(laidOut, sections).map((section) => section.name)).toEqual(["Hook"])
    expect(fillAiSections(laidOut, [{ name: "Hook", text: "One shelf, ten minutes." }])).toBe("One shelf, ten minutes.\n\nSubscribe for more.")
  })
})
