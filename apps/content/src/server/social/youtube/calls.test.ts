import { beforeEach, describe, expect, it, vi } from "vitest"

const call = vi.hoisted(() => vi.fn())
vi.mock("@/server/browser/command", () => ({ call }))

import { phoneStepRefusal } from "@/lib/phones/options"

import { youtubeUpload } from "./calls"

const TARGET = { host: "127.0.0.1", port: 1, token: "t" }
const video = { mediaUrl: "https://media.test/a.mp4", short: false, title: "Walk", description: "", tags: [], thumbnailUrl: "", aiMade: false }

/** Features 18, Part 6: a browser image or a rack from before the tick must refuse a paid video, never ignore it. */
describe("a paid upload", () => {
  beforeEach(() => call.mockReset())

  it("goes under a routine of its own, and any other upload as it always did", async () => {
    await youtubeUpload(TARGET, { ...video, paidPromotion: true })
    expect(call.mock.calls[0].slice(0, 3)).toEqual([TARGET, "youtube/upload_paid", video])
    await youtubeUpload(TARGET, { ...video, paidPromotion: false })
    expect(call.mock.calls[1].slice(0, 3)).toEqual([TARGET, "youtube/upload", video])
  })

  it("is a step a phone takes", () => {
    expect(phoneStepRefusal("youtube/upload_paid", "Pixel")).toBeNull()
  })
})
