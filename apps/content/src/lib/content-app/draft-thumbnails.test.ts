import { describe, expect, it } from "vitest"

import { nameThumbnails, thumbnailLine, type ThumbnailToName } from "@/lib/content-app/draft-thumbnails"

function thumbnail(id: string, made: string, fields: Partial<ThumbnailToName> = {}): ThumbnailToName {
  return { id, projectId: "p1", title: null, shape: "wide", videoName: null, createdAt: new Date(made), ...fields }
}

function namesOf(rows: ThumbnailToName[]) {
  return new Map(nameThumbnails(rows).map((row) => [row.id, row.name]))
}

describe("nameThumbnails", () => {
  it("keeps a title, and names an untitled one after its video, else its shape", () => {
    const names = namesOf([
      thumbnail("a", "2026-12-01", { title: "Launch cover" }),
      thumbnail("b", "2026-12-02", { videoName: "Frame rate check" }),
      thumbnail("c", "2026-12-03", { shape: "tall" }),
    ])
    expect(names.get("a")).toBe("Launch cover")
    expect(names.get("b")).toBe("Frame rate check thumbnail")
    expect(names.get("c")).toBe("Tall thumbnail")
  })

  it("keeps a name given with Rename over its title, its video and its shape", () => {
    const names = namesOf([
      thumbnail("a", "2026-12-01", { title: "Launch cover", name: "Queen Street wide" }),
      thumbnail("b", "2026-12-02", { videoName: "Frame rate check", name: "  " }),
    ])
    expect(names.get("a")).toBe("Queen Street wide")
    expect(names.get("b")).toBe("Frame rate check thumbnail")
  })

  it("numbers untitled ones that would read the same, first made first", () => {
    const names = namesOf([
      thumbnail("late", "2026-12-03"),
      thumbnail("early", "2026-12-01"),
      thumbnail("middle", "2026-12-02"),
      thumbnail("v1", "2026-12-01", { videoName: "New video" }),
      thumbnail("v2", "2026-12-04", { videoName: "New video" }),
    ])
    expect([names.get("early"), names.get("middle"), names.get("late")]).toEqual(["Wide thumbnail 1", "Wide thumbnail 2", "Wide thumbnail 3"])
    expect([names.get("v1"), names.get("v2")]).toEqual(["New video thumbnail 1", "New video thumbnail 2"])
  })

  it("counts each project apart", () => {
    const names = namesOf([thumbnail("a", "2026-12-01"), thumbnail("b", "2026-12-02", { projectId: "p2" })])
    expect(names.get("a")).toBe("Wide thumbnail")
    expect(names.get("b")).toBe("Wide thumbnail")
  })

  it("numbers titled ones that read the same too, as a duplicate keeps its YouTube title (Polish/07 Part 42)", () => {
    const names = namesOf([
      thumbnail("first", "2026-12-01", { title: "My trip" }),
      thumbnail("copy", "2026-12-02", { title: "My trip" }),
      thumbnail("other", "2026-12-03", { title: "Launch cover" }),
    ])
    expect([names.get("first"), names.get("copy"), names.get("other")]).toEqual(["My trip 1", "My trip 2", "Launch cover"])
  })
})

describe("thumbnailLine", () => {
  const video = "Eaton Centre 4K"

  it("leaves the video out when the name already says it, numbered ones too", () => {
    expect(thumbnailLine({ name: "Eaton Centre 4K thumbnail", shape: "wide", videoName: video })).toBe("Wide")
    expect(thumbnailLine({ name: "Eaton Centre 4K thumbnail 2", shape: "tall", videoName: video })).toBe("Tall")
  })

  it("names the video under a title or a new name that does not say it, and nothing for no video", () => {
    expect(thumbnailLine({ name: "Launch cover", shape: "wide", videoName: video })).toBe("Wide · For Eaton Centre 4K")
    expect(thumbnailLine({ name: "Day 10 recap", shape: "wide", videoName: "Day 1" })).toBe("Wide · For Day 1")
    expect(thumbnailLine({ name: "Wide thumbnail", shape: "wide", videoName: null })).toBe("Wide")
  })
})
