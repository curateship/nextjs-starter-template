import { describe, expect, it } from "vitest"

import { accountNameWords } from "./networks"

describe("an account's name on a list", () => {
  it("is its handle once signed in", () => {
    expect(accountNameWords("reddit", "sample_birch")).toBe("u/sample_birch")
    expect(accountNameWords("linkedin", "sample-willow")).toBe("in/sample-willow")
    expect(accountNameWords("youtube", "deskfit")).toBe("@deskfit")
  })

  it("is the network's account before it is, as its right panel names it", () => {
    expect(accountNameWords("youtube", "")).toBe("YouTube account")
    expect(accountNameWords("linkedin", "")).toBe("LinkedIn account")
  })
})
