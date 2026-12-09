import { describe, expect, it } from "vitest"

import type { RenderJobSummary } from "@/lib/api/video/exports"
import {
  archiveCopyArriving,
  draftStanding,
  timelineSounds,
  videoSizeText,
  youtubeCopy,
  type DraftArchiveCopy,
  type DraftExports,
} from "@/lib/content-app/draft-details"

function job(id: string, status: RenderJobSummary["status"], finishedAt: string | null = null) {
  return { id, status, created_at: "2026-12-01T10:00:00.000Z", finished_at: finishedAt } as RenderJobSummary
}

function exportsOf(newest: RenderJobSummary[], ready: RenderJobSummary | null): DraftExports {
  return { newest, ready, total: newest.length, sharedIds: [] }
}

function copy(posts: { network: string; postedAt: string | null }[]): DraftArchiveCopy {
  return {
    id: "item",
    projectId: "project",
    kind: "video",
    status: "ready",
    title: "Launch",
    coverUrl: "",
    createdAt: "2026-12-01T10:00:00.000Z",
    exportedAt: "2026-12-01T10:00:00.000Z",
    posts: posts.map((post) => ({ ...post, handle: "", url: "", views: null, status: post.postedAt ? "posted" : "draft", days: [] })),
    drafts: [],
  }
}

describe("draftStanding", () => {
  it("says not exported with no finished export", () => {
    expect(draftStanding(exportsOf([job("a", "error")], null), [])).toEqual({ kind: "not-exported" })
  })

  it("says exported on the day the newest finished one was made, even behind failed tries", () => {
    const ready = job("old", "ready", "2026-11-28T09:00:00.000Z")
    expect(draftStanding(exportsOf([job("a", "error"), job("b", "error"), job("c", "error")], ready), [])).toEqual({
      kind: "exported",
      at: "2026-11-28T09:00:00.000Z",
    })
  })

  it("says posted, each network once, only for posts that went out", () => {
    const ready = job("a", "ready", "2026-11-28T09:00:00.000Z")
    const standing = draftStanding(exportsOf([ready], ready), [
      copy([
        { network: "tiktok", postedAt: "2026-11-29T09:00:00.000Z" },
        { network: "youtube", postedAt: null },
      ]),
      copy([{ network: "tiktok", postedAt: "2026-11-30T09:00:00.000Z" }]),
    ])
    expect(standing).toEqual({ kind: "posted", networks: ["tiktok"] })
  })
})

describe("timelineSounds", () => {
  it("lists the sounds in the order they play, each name once, and leaves out every other clip", () => {
    const sounds = timelineSounds([
      {
        clips: [
          { id: "v", kind: "video", name: "Talking", startMs: 0 },
          { id: "s2", kind: "audio", name: "Whoosh", startMs: 9000 },
        ],
      },
      {
        clips: [
          { id: "s1", kind: "audio", name: "Song", startMs: 1000 },
          { id: "s3", kind: "audio", name: "Whoosh", startMs: 12000 },
          { id: "s4", kind: "audio", name: "  ", startMs: 15000 },
        ],
      },
    ])
    expect(sounds).toEqual([
      { clipId: "s1", name: "Song", startMs: 1000 },
      { clipId: "s2", name: "Whoosh", startMs: 9000 },
      { clipId: "s4", name: "Untitled sound", startMs: 15000 },
    ])
  })
})

describe("videoSizeText", () => {
  it("says Best's frame when no clip was filmed in 4K", () => {
    expect(videoSizeText("16:9", false)).toBe("1920 × 1080")
    expect(videoSizeText("9:16", false)).toBe("1080 × 1920")
  })

  it("says 4K's frame, twice Best's, when a clip was filmed in 4K", () => {
    expect(videoSizeText("16:9", true)).toBe("3840 × 2160")
    expect(videoSizeText("9:16", true)).toBe("2160 × 3840")
    expect(videoSizeText("4:3", true)).toBe("2880 × 2160")
  })

  it("says a shape it has no size for as it is", () => {
    expect(videoSizeText("21:9", true)).toBe("21:9")
  })
})

describe("youtubeCopy, the Archive item Post to YouTube opens", () => {
  const at = (day: number) => `2026-12-0${day}T10:00:00.000Z`
  const item = (id: string, patch: Partial<DraftArchiveCopy>): DraftArchiveCopy => ({ ...copy([]), id, ...patch })

  it("is the video fully in, in the video's own project, holding the newest export", () => {
    const copies = [
      item("older", { exportedAt: at(1) }),
      item("newer", { exportedAt: at(3) }),
      item("other project", { projectId: "elsewhere", exportedAt: at(5) }),
      item("still copying", { status: "copying", exportedAt: at(6) }),
      item("a carousel", { kind: "carousel", exportedAt: at(7) }),
    ]
    expect(youtubeCopy(copies, "project")?.id).toBe("newer")
  })

  it("follows the newest export, not the item's first day, once a later export replaced an item", () => {
    // Tall went in first and was exported again on the 5th; wide went in once, on the 3rd.
    const copies = [item("tall", { createdAt: at(1), exportedAt: at(5) }), item("wide", { createdAt: at(3), exportedAt: at(3) })]
    expect(youtubeCopy(copies, "project")?.id).toBe("tall")
  })

  it("is none while the only copy is still arriving, and the panel keeps reading", () => {
    const copies = [item("arriving", { status: "copying" })]
    expect(youtubeCopy(copies, "project")).toBeNull()
    expect(archiveCopyArriving(copies)).toBe(true)
    expect(archiveCopyArriving([item("in", {})])).toBe(false)
  })
})
