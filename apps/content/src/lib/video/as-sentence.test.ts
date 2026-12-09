import { describe, expect, it } from "vitest"

import { asSentence } from "@/lib/video/as-sentence"

describe("a reason as a sentence of its own", () => {
  it("ends in one full stop, whether or not the reason had one", () => {
    expect(asSentence("Wait until the copies are ready.")).toBe("Wait until the copies are ready.")
    expect(asSentence("Steadying the video is taking too long")).toBe("Steadying the video is taking too long.")
    expect(asSentence("It stopped..  ")).toBe("It stopped.")
  })

  it("starts with a capital, and keeps a question or a cry as it is", () => {
    expect(asSentence("stored file has no content")).toBe("Stored file has no content.")
    expect(asSentence("Is the file still there?")).toBe("Is the file still there?")
  })

  it("gives nothing for an empty reason", () => {
    expect(asSentence(" . ")).toBe("")
  })
})
