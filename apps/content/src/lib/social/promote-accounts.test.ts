import { describe, expect, it } from "vitest"

import { lastPostByAccount, promoteAccountLines } from "./promote-accounts"

describe("Promote's account lines", () => {
  it("keeps each account's newest post, and skips unposted ones and posts with no account", () => {
    const newest = lastPostByAccount([
      { account: { id: "a" }, postedAt: "2026-11-20T10:00:00.000Z" },
      { account: { id: "a" }, postedAt: new Date("2026-11-28T10:00:00.000Z") },
      { account: { id: "b" }, postedAt: null },
      { account: null, postedAt: "2026-11-30T10:00:00.000Z" },
    ])
    expect(newest.get("a")?.toISOString()).toBe("2026-11-28T10:00:00.000Z")
    expect(newest.has("b")).toBe(false)
    expect(newest.size).toBe(1)
  })

  it("names an account, says where it runs and whether it is signed in or needs a person", () => {
    const [signedOut, blocked] = promoteAccountLines(
      "x",
      [
        { id: "a", handle: "", runsIn: "Six City", blocked: false, blockedReason: "" },
        { id: "b", handle: "maple", runsIn: null, blocked: true, blockedReason: "" },
      ],
      new Map([["b", new Date("2026-11-28T10:00:00.000Z")]])
    )
    expect(signedOut).toMatchObject({ name: "X account", where: "Six City", signedIn: false, blockedReason: "", lastPostAt: null })
    expect(blocked.name).toBe("@maple")
    expect(blocked.signedIn).toBe(true)
    expect(blocked.blockedReason).toBe("It is asking something only a person can answer.")
  })
})
