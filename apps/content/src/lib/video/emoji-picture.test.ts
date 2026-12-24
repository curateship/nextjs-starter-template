import { beforeEach, describe, expect, it, vi } from "vitest"

const library = vi.hoisted(() => ({ names: [] as string[], uploads: [] as string[], searchFails: false }))
vi.mock("@/lib/api/video/stickers", () => ({
  listStickerPictures: async (search: string) => {
    if (library.searchFails) throw new Error("offline")
    return { media: library.names.filter((name) => name.includes(search)).map((name) => ({ id: `id-${name}`, url: `/${name}`, original_name: name })), total: 0 }
  },
}))
vi.mock("@/lib/api/media/media", () => ({
  getMediaErrorMessage: () => "The upload failed.",
  uploadMedia: async (file: File) => {
    library.uploads.push(file.name)
    return { id: "new", url: "/new.png", original_name: file.name }
  },
}))

import { emojiFileName, emojiPictureScale, keepEmojiPicture } from "@/lib/video/emoji-picture"

/** An emoji sticker as a picture (stickers.md, Features/15 Part 3). */
describe("an emoji's picture", () => {
  beforeEach(() => {
    library.names = []
    library.uploads = []
    library.searchFails = false
    // A stand-in canvas: what the emoji looks like is the browser's own.
    vi.stubGlobal("document", {
      createElement: () => ({ getContext: () => ({ fillText: () => undefined }), toBlob: (done: (blob: Blob) => void) => done(new Blob(["png"])) }),
    })
  })

  it("is kept once: the second use is the picture already in the library", async () => {
    expect(await keepEmojiPicture("🔥")).toEqual({ mediaId: "new", url: "/new.png", name: "emoji-1f525.png" })
    library.names = ["emoji-1f525.png"]
    expect((await keepEmojiPicture("🔥")).mediaId).toBe("id-emoji-1f525.png")
    expect(library.uploads).toEqual(["emoji-1f525.png"])
  })

  it("is still added when the library can't be searched", async () => {
    library.searchFails = true
    expect((await keepEmojiPicture("☕")).mediaId).toBe("new")
  })

  it("has one name for an emoji of several code points", () => {
    expect(emojiFileName("🇨🇦")).toBe("emoji-1f1e8-1f1e6.png")
    expect(emojiFileName("👍🏽")).toBe("emoji-1f44d-1f3fd.png")
  })

  it("lands as tall as the old text sticker on any shape of video", () => {
    // 90 of 1080 tall, on a picture with room round the emoji.
    expect(emojiPictureScale(16 / 9) * 1080 * (420 / 512)).toBeCloseTo(90)
    // A tall video fits a square to its width.
    expect(emojiPictureScale(9 / 16) * 1080 * (9 / 16) * (420 / 512)).toBeCloseTo(90)
  })
})
