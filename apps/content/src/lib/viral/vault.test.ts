import { expect, it } from "vitest"

import { vaultDeleteWords } from "@/lib/viral/vault"

it("says what goes with each kind of idea, and where the original stays (Polish/20 Part 14)", () => {
  expect(vaultDeleteWords({ kind: "own", title: "Desk", platform: null })).toBe('"Desk" leaves the vault with its notes, its script and its tags.')
  expect(vaultDeleteWords({ kind: "post", title: "Desk", platform: "x" })).toBe('"Desk" leaves the vault with its notes and its tags. The post stays on X.')
  expect(vaultDeleteWords({ kind: "video", title: "Desk", platform: "youtube" })).toContain("The original stays on YouTube.")
})
