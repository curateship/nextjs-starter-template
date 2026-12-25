import { afterEach, describe, expect, it, vi } from "vitest"

import { PHOTO_NOT_BACK, photoOfMessage } from "./photo-to-send"

afterEach(() => vi.unstubAllGlobals())

describe("the photo of a message that did not go", () => {
  it.each([
    ["the server can't be reached", () => Promise.reject(new TypeError("Failed to fetch"))],
    ["the picture is gone", async () => new Response("", { status: 404 })],
  ])("says to pick it again when %s", async (_why, answer) => {
    vi.stubGlobal("fetch", vi.fn(answer))
    await expect(photoOfMessage("p1")).rejects.toThrow(PHOTO_NOT_BACK)
  })
})
