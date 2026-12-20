import { expect, it } from "vitest"

import { requestNote } from "./request-note"

it("leaves out a request that only repeats the video's name", () => {
  expect(requestNote("Test video", " test video ")).toBeUndefined()
  expect(requestNote(null, "Test video")).toBeUndefined()
})

it("shows the first line that says more, with the whole request kept", () => {
  expect(requestNote("Test video\n\nA 30 second walk\nNo talking", "Test video")).toEqual({
    line: "Asked for in the project: A 30 second walk",
    full: "Test video\n\nA 30 second walk\nNo talking",
  })
})
