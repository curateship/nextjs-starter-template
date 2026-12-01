import { describe, expect, it } from "vitest"

import { figureName } from "@/lib/viral/text-posts"

describe("a saved post's figures, in its network's words", () => {
  it("calls likes upvotes on Reddit and reactions on LinkedIn", () => {
    expect(figureName("x", "likes")).toBe("Likes")
    expect(figureName("reddit", "likes")).toBe("Upvotes")
    expect(figureName("linkedin", "likes")).toBe("Reactions")
  })

  it("names no figure a network never shows", () => {
    expect(figureName("reddit", "views")).toBeNull()
    expect(figureName("reddit", "reposts")).toBeNull()
  })
})
