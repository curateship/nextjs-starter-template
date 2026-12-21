import { describe, expect, it } from "vitest"

import { fitsVideoList, readEditorSearch } from "@/lib/content-app/editors"

// Tyler, 20 Dec 2026: "The project content dashboard control panel has a lot of features we can duplicate to the
// video editor content dashboard".
describe("the Video editor's list", () => {
  it("reads its kind, status and order from the address, in one project's videos alone", () => {
    const given = { editor: "video", project: "p1", only: "short", stage: "exported", first: "biggest" }
    expect(readEditorSearch(given)).toEqual(given)
    expect(readEditorSearch({ ...given, only: "carousel", stage: "gone", first: "views" })).toEqual({ editor: "video", project: "p1" })
    expect(readEditorSearch({ ...given, project: undefined })).toEqual({ editor: "video" })
    expect(readEditorSearch({ ...given, editor: "thumbnail" })).toEqual({ editor: "thumbnail", project: "p1" })
  })

  it("sorts tall videos under Shorts and the rest under Videos, one with a copy of the other shape under both", () => {
    const wide = { id: "wide", aspect: "16:9", status: "posted" as const }
    const tall = { id: "tall", aspect: "9:16", status: "draft" as const }
    const none = new Set<string>()
    expect([wide, tall].filter((video) => fitsVideoList(video, {}, none))).toEqual([wide, tall])
    expect([wide, tall].filter((video) => fitsVideoList(video, { only: "video" }, none))).toEqual([wide])
    expect([wide, tall].filter((video) => fitsVideoList(video, { only: "short" }, none))).toEqual([tall])
    expect([wide, tall].filter((video) => fitsVideoList(video, { only: "short" }, new Set(["wide"])))).toEqual([wide, tall])
    // Status still counts for one that is there by its copy.
    expect([wide, tall].filter((video) => fitsVideoList(video, { only: "short", stage: "draft" }, new Set(["wide"])))).toEqual([tall])
  })
})
