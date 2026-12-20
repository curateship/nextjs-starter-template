import { describe, expect, it } from "vitest"

import {
  archiveAddress,
  ARCHIVE_DRAFT_MESSAGE,
  archiveRefusal,
  archiveWords,
  DRIVE_ADDRESS_MESSAGE,
  NONE_TO_ARCHIVE_MESSAGE,
  YOUTUBE_ADDRESS_MESSAGE,
  type VideoArchivePlan,
} from "@/lib/video/archived-videos"

const GB = 1024 ** 3

function plan(extra: Partial<VideoArchivePlan> = {}): VideoArchivePlan {
  return {
    videoId: "v1",
    name: "Rain walk",
    refused: null,
    files: [
      { mediaId: "m1", name: "walk.mov", sizeBytes: 20 * GB, skipped: null, ai: false },
      { mediaId: "m2", name: "shot.mp4", sizeBytes: GB, skipped: null, ai: true },
      { mediaId: "m3", name: "shared.mov", sizeBytes: 5 * GB, skipped: "It is used somewhere else too, so it stays.", ai: false },
    ],
    exports: 1,
    exportBytes: 4 * GB,
    links: 1,
    finishing: false,
    ...extra,
  }
}

describe("the Archived window's words", () => {
  it("count only what goes, and say the links, the AI clip and what stays", () => {
    const words = archiveWords([plan()])
    expect(words.title).toBe("Archive Rain walk?")
    expect(words.lead).toContain("2 video files and 1 export are deleted for good, which frees about 25")
    expect(words.notes).toEqual(
      expect.arrayContaining(["1 share link stops working now.", "1 file was made with AI. Making it again costs money."])
    )
    expect(words.kept).toEqual(["shared.mov: It is used somewhere else too, so it stays."])
  })

  it("say nothing is deleted when there are no files left", () => {
    const words = archiveWords([plan({ files: [], exports: 0, exportBytes: 0, links: 0 })])
    expect(words.lead).toMatch(/^No video files are left/)
    expect(words.notes.join(" ")).not.toContain("Undo")
    expect(words.confirm).toBe("Archive it")
  })

  it("promise no Undo on the rest of a press that left files behind", () => {
    const words = archiveWords([plan({ finishing: true })])
    expect(words.notes[0]).toBe("These waited their day last time, so they go now.")
    expect(words.confirm).toBe("Delete the rest")
  })
})

describe("the Archived window over several videos", () => {
  const draft = plan({ videoId: "v3", name: "Half cut", refused: ARCHIVE_DRAFT_MESSAGE, files: [], exports: 0, exportBytes: 0, links: 0 })

  it("counts a file two of them share once, and names the one it leaves as it is", () => {
    // A Short cut from the walk, on the walk's own file.
    const short = plan({ videoId: "v2", name: "Rain short", files: [{ mediaId: "m1", name: "walk.mov", sizeBytes: 20 * GB, skipped: null, ai: false }], exportBytes: GB, links: 0 })
    const words = archiveWords([plan(), short, draft])
    expect(words.title).toBe("Archive 2 videos?")
    expect(words.lead).toContain("2 video files and 2 exports are deleted for good, which frees about 26")
    expect(words.going.map((file) => file.mediaId)).toEqual(["m1", "m2"])
    expect(words.left).toEqual([`Half cut: ${ARCHIVE_DRAFT_MESSAGE}`])
    expect(words.confirm).toMatch(/^Archive 2 videos, about 26.* GB$/)
  })

  it("opens for any that can go, and otherwise says why not", () => {
    expect(archiveRefusal([plan(), draft])).toBeNull()
    expect(archiveRefusal([draft])).toBe(ARCHIVE_DRAFT_MESSAGE)
    expect(archiveRefusal([draft, draft])).toBe(NONE_TO_ARCHIVE_MESSAGE)
  })
})

describe("the two addresses", () => {
  it("take a YouTube video's address in any of its shapes, and nothing else", () => {
    for (const typed of ["https://www.youtube.com/watch?v=abcdefghijk", "youtu.be/abcdefghijk", "https://youtube.com/shorts/abcdefghijk"]) {
      expect(archiveAddress("youtube", typed)).toHaveProperty("address")
    }
    for (const typed of ["https://www.youtube.com/@walks", "https://vimeo.com/1", "my video"]) {
      expect(archiveAddress("youtube", typed)).toEqual({ problem: YOUTUBE_ADDRESS_MESSAGE })
    }
  })

  it("take any https address for the drive, put https on one without, and never a script", () => {
    expect(archiveAddress("drive", " dropbox.com/s/abc ")).toEqual({ address: "https://dropbox.com/s/abc" })
    for (const typed of ["javascript:alert(1)", "http://drive.google.com/a", "data:text/html,hi", "a folder", "localhost"]) {
      expect(archiveAddress("drive", typed)).toEqual({ problem: DRIVE_ADDRESS_MESSAGE })
    }
    expect(archiveAddress("drive", "  ")).toEqual({ address: "" })
  })
})
