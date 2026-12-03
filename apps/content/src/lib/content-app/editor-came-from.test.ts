// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest"

import {
  backLabel,
  editorAt,
  markReturning,
  noteMove,
  readCameFrom,
  resetMovesForTest,
} from "@/lib/content-app/editor-came-from"

const A = "11111111-1111-1111-1111-111111111111"
const B = "22222222-2222-2222-2222-222222222222"
const videoA = `/admin/video-editor/${A}?video=v1`
const thumbsA = `/admin/thumbnails/${A}?video=v1`
const editorsList = `/admin/projects?editor=video&project=${A}`
const content = `/admin/projects/${A}?archive=1&stage=draft`

beforeEach(() => {
  window.sessionStorage.clear()
  resetMovesForTest()
})

describe("where an editor came from", () => {
  it("reads which editor and project an address opens", () => {
    expect(editorAt(`/admin/video-editor/${A}`)).toEqual({ editor: "video", projectId: A })
    expect(editorAt(`/admin/video-carousels/${A}`)).toEqual({ editor: "carousel", projectId: A })
    expect(editorAt(`/admin/thumbnails/${A}`)).toEqual({ editor: "thumbnail", projectId: A })
    expect(editorAt("/admin/projects")).toBeNull()
    expect(editorAt("/admin/video-editor/actors")).toBeNull()
  })

  it("remembers the Editors block's list a video was opened from", () => {
    noteMove(editorsList, videoA, "PUSH")
    expect(readCameFrom({ editor: "video", projectId: A })).toBe(editorsList)
  })

  it("keeps it while videos are switched inside the editor", () => {
    noteMove(editorsList, videoA, "PUSH")
    noteMove(videoA, `/admin/video-editor/${A}?video=v2`, "PUSH")
    noteMove(`/admin/video-editor/${A}?video=v2`, `/admin/video-editor/${A}?video=v2&x=1`, "REPLACE")
    expect(readCameFrom({ editor: "video", projectId: A })).toBe(editorsList)
  })

  it("sends the Thumbnail editor back to the video, and the video still back to its list", () => {
    noteMove(editorsList, videoA, "PUSH")
    noteMove(videoA, thumbsA, "PUSH")
    expect(readCameFrom({ editor: "thumbnail", projectId: A })).toBe(videoA)
    // The Thumbnail editor's back arrow, then the browser's Back: neither is a page of origin.
    markReturning()
    noteMove(thumbsA, videoA, "PUSH")
    noteMove(videoA, thumbsA, "FORWARD")
    noteMove(thumbsA, videoA, "BACK")
    expect(readCameFrom({ editor: "video", projectId: A })).toBe(editorsList)
  })

  it("carries the page of origin to the project a video moves to", () => {
    noteMove(content, videoA, "PUSH")
    noteMove(videoA, `/admin/video-editor/${B}?video=v1`, "PUSH")
    expect(readCameFrom({ editor: "video", projectId: B })).toBe(content)
  })

  it("goes through an old address that sends the editor on", () => {
    noteMove(content, `/admin/video-editor/${A}?video=v1&panel=thumbnail`, "PUSH")
    noteMove(`/admin/video-editor/${A}?video=v1&panel=thumbnail`, thumbsA, "REPLACE")
    expect(readCameFrom({ editor: "thumbnail", projectId: A })).toBe(content)
  })

  it("names the page in the arrow's hover", () => {
    expect(backLabel(editorsList, "Desk")).toBe("Back to Video editor")
    expect(backLabel(content, "Desk")).toBe("Back to Desk")
    expect(backLabel("/admin/projects?section=overview", "Desk")).toBe("Back to Overview")
    expect(backLabel(videoA, "Desk")).toBe("Back to the video")
    expect(backLabel("/admin/projects", null)).toBe("Back to Projects")
  })
})
