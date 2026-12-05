import { describe, expect, it } from "vitest"

import type { RenderJobSummary } from "@/lib/api/video/exports"
import { draftStanding, timelineSounds, type DraftArchiveCopy, type DraftExports } from "@/lib/content-app/draft-details"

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
    title: "Launch",
    coverUrl: "",
    createdAt: "2026-12-01T10:00:00.000Z",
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
