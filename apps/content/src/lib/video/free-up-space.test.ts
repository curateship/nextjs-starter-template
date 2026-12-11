import { describe, expect, it } from "vitest"

import {
  exportFates,
  freeUpWhenText,
  freeUpWords,
  NO_VIDEO_TO_FREE_MESSAGE,
  NOT_FINISHED_MESSAGE,
  NOTHING_TO_FREE_MESSAGE,
  planRefusal,
  planSums,
  type FreeUpExport,
  type VideoFreeUpPlan,
} from "@/lib/video/free-up-space"

const GB = 1024 ** 3

function exportRow(id: string, quality: FreeUpExport["quality"], aspect: string, day: number, extra: Partial<FreeUpExport> = {}): FreeUpExport {
  return {
    exportId: id,
    quality,
    aspect,
    sizeBytes: GB,
    createdAt: `2026-12-0${day}T10:00:00.000Z`,
    shared: false,
    archiveCopies: 0,
    archiveBytes: 0,
    ...extra,
  }
}

function plan(extra: Partial<VideoFreeUpPlan> = {}): VideoFreeUpPlan {
  return {
    videoId: "v1",
    name: "Rain walk",
    refused: null,
    originals: [{ mediaId: "m1", name: "walk.mov", sizeBytes: 20 * GB, skipped: null, needsCopy: false }],
    exports: [exportRow("best", "high", "16:9", 2)],
    savedVersions: 0,
    running: null,
    finishing: false,
    ...extra,
  }
}

describe("exportFates", () => {
  it("copies the newest Best of a shape and deletes older exports of it", () => {
    const fates = exportFates(
      [exportRow("old-good", "medium", "16:9", 1), exportRow("small", "low", "16:9", 2), exportRow("best", "high", "16:9", 3)],
      false
    )
    expect(Object.fromEntries(fates)).toEqual({ best: "copy", small: "delete", "old-good": "delete" })
  })

  it("keeps a newest Good as it is, and works each shape on its own", () => {
    const fates = exportFates(
      [exportRow("wide-best", "high", "16:9", 1), exportRow("wide-good", "medium", "16:9", 2), exportRow("tall-4k", "4k", "9:16", 1)],
      false
    )
    expect(Object.fromEntries(fates)).toEqual({ "wide-good": "keep", "wide-best": "delete", "tall-4k": "copy" })
  })

  it("keeps a shape's only Small", () => {
    expect(exportFates([exportRow("small", "low", "1:1", 1)], false).get("small")).toBe("keep")
  })

  it("keeps a shared export unless the box is ticked, and a pinned one always", () => {
    const shared = exportRow("best", "high", "16:9", 2, { shared: true })
    expect(exportFates([shared], false).get("best")).toBe("keep")
    expect(exportFates([shared], true).get("best")).toBe("copy")
    expect(exportFates([exportRow("best", "high", "16:9", 2, { pinned: true })], true).get("best")).toBe("keep")
  })
})

describe("planSums", () => {
  it("adds the originals and the exports, less the 720p copies", () => {
    const sums = planSums(plan(), false)
    // 20 GB of original, plus a 1 GB Best less its 4/9 GB copy.
    expect(sums.freedBytes).toBe(20 * GB + GB - Math.round((GB * 4) / 9))
    expect(sums).toMatchObject({ originals: 1, exports: 1, copies: 1, sharedKept: 0 })
  })

  it("leaves out kept originals and counts the shared exports apart", () => {
    const sums = planSums(
      plan({
        originals: [{ mediaId: "m1", name: "ai.mp4", sizeBytes: GB, skipped: "Made with AI", needsCopy: true }],
        exports: [exportRow("best", "high", "16:9", 2, { shared: true })],
      }),
      false
    )
    expect(sums).toMatchObject({ freedBytes: 0, originals: 0, exports: 0, sharedKept: 1, sharedBytes: GB, originalsToCopyFirst: 0 })
  })

  it("counts the Archive copies that change to 720p", () => {
    const sums = planSums(plan({ originals: [], exports: [exportRow("best", "high", "16:9", 2, { archiveCopies: 2, archiveBytes: 2 * GB })] }), false)
    expect(sums.archiveCopies).toBe(2)
    expect(sums.freedBytes).toBe(GB - Math.round((GB * 4) / 9) + 2 * GB - Math.round((2 * GB * 4) / 9))
  })
})

describe("planRefusal", () => {
  it("says a draft's own reason when it is the only video", () => {
    expect(planRefusal([plan({ refused: NOT_FINISHED_MESSAGE })], false)).toBe(NOT_FINISHED_MESSAGE)
  })

  it("says there is nothing to free when only 720p exports are left", () => {
    expect(planRefusal([plan({ originals: [], exports: [exportRow("good", "medium", "16:9", 1)] })], false)).toBe(NOTHING_TO_FREE_MESSAGE)
  })

  it("lets a video through when only its shared exports could go, so the box can be ticked", () => {
    expect(planRefusal([plan({ originals: [], exports: [exportRow("best", "high", "16:9", 1, { shared: true })] })], false)).toBeNull()
  })

  it("says none of several videos has anything", () => {
    expect(planRefusal([plan({ refused: NOT_FINISHED_MESSAGE }), plan({ videoId: "v2", originals: [], exports: [] })], false)).toBe(
      NO_VIDEO_TO_FREE_MESSAGE
    )
  })
})

describe("freeUpWords", () => {
  it("names what goes, the day's wait and the saved versions", () => {
    const words = freeUpWords([plan({ savedVersions: 2 })], false)
    expect(words.title).toBe("Free up space on Rain walk?")
    expect(words.lead).toMatch(/^The originals of 1 file and 1 export go for good, which frees about /)
    expect(words.notes[0]).toBe("Nothing goes for a day. Until then Undo is on the video's ⋮.")
    expect(words.notes).toContain("Going back to one of the 2 older saved versions won't bring the originals back.")
    expect(words.confirm).toMatch(/^Free up about /)
  })

  it("says one export goes, and several go", () => {
    expect(freeUpWords([plan({ originals: [] })], false).lead).toMatch(/^1 export goes for good/)
    expect(freeUpWords([plan({ originals: [], exports: [exportRow("best", "high", "16:9", 2), exportRow("small", "low", "16:9", 1)] })], false).lead).toMatch(
      /^2 exports go for good/
    )
  })

  it("skips the day when the last press left files behind", () => {
    expect(freeUpWords([plan({ finishing: true })], false).notes[0]).toBe(
      "These waited their day last time, so they go as soon as the 720p copies are made."
    )
  })

  it("says when only shared exports are left, and its button deletes them (Polish/13 Part 9)", () => {
    const words = freeUpWords([plan({ originals: [], exports: [exportRow("best", "high", "16:9", 1, { shared: true })] })], false)
    expect(words.sharedOnly).toBe(true)
    expect(words.title).toBe("Free up space on Rain walk?")
    expect(words.lead).toMatch(/^Only exports with a live share link are left\. 1 export goes for good, which frees about .+\. Its link stops working\./)
    expect(words.confirm).toMatch(/^Delete the shared exports too, /)
    expect(words.notes[0]).toBe("Nothing goes for a day. Until then Undo is on the video's ⋮.")
    // Ticked, the same press reads as an ordinary one.
    const ticked = freeUpWords([plan({ originals: [], exports: [exportRow("best", "high", "16:9", 1, { shared: true })] })], true)
    expect(ticked.sharedOnly).toBe(false)
    expect(ticked.confirm).toMatch(/^Free up about /)
  })

  it("lists kept files and refused videos by name over several videos", () => {
    const words = freeUpWords(
      [
        plan({ originals: [{ mediaId: "m1", name: "intro.mov", sizeBytes: GB, skipped: "It is used somewhere else too, so it stays.", needsCopy: false }] }),
        plan({ videoId: "v2", name: "Draft", refused: NOT_FINISHED_MESSAGE }),
      ],
      false
    )
    expect(words.title).toBe("Free up space on 1 video?")
    expect(words.kept).toEqual([
      "Rain walk, intro.mov: It is used somewhere else too, so it stays.",
      `Draft: ${NOT_FINISHED_MESSAGE}`,
    ])
  })
})

describe("freeUpWhenText", () => {
  const now = new Date("2026-12-10T20:00:00.000Z")

  it("says tomorrow in the presser's own time zone", () => {
    expect(freeUpWhenText(new Date("2026-12-11T20:00:00.000Z"), "UTC", now)).toBe("tomorrow at 8:00 PM")
  })

  it("says today when the day is up later today there", () => {
    // 20:00 UTC is 12:00 in Los Angeles; 23:40 UTC is 3:40 PM the same day.
    expect(freeUpWhenText(new Date("2026-12-10T23:40:00.000Z"), "America/Los_Angeles", now)).toBe("today at 3:40 PM")
  })

  it("falls back to UTC for a zone it does not know", () => {
    expect(freeUpWhenText(new Date("2026-12-11T20:00:00.000Z"), "Not/AZone", now)).toBe("tomorrow at 8:00 PM")
  })
})
