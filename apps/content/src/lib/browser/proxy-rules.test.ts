import { describe, expect, it } from "vitest"

import { allRules, kindList, ruleFor, ruleRefusal } from "./proxy-rules"

const proxy = (kind: "residential" | "isp" | "datacenter" | "mobile", grade: "good" | "watch" | "bad" | null = "good") => ({
  name: "US 1",
  kind,
  grade,
})

describe("each network's proxy rule (Tyler, 9 Dec 2026: As today)", () => {
  it("starts with YouTube on ISP only and every other network on any kind", () => {
    const rules = allRules(null)
    expect(rules.youtube.kinds).toEqual(["isp"])
    expect(rules.reddit.kinds).toEqual(["residential", "mobile", "datacenter", "isp"])
    expect(rules.reddit.lowest).toBe("watch")
  })

  it("refuses a Bad proxy on every network, on a profile or a phone", () => {
    expect(ruleRefusal("reddit", ruleFor(null, "reddit"), proxy("residential", "bad"), true)).toContain("graded Bad")
    expect(ruleRefusal("reddit", ruleFor(null, "reddit"), proxy("residential", "bad"), false)).toContain("graded Bad")
  })

  it("holds the kinds on a browser profile only", () => {
    expect(ruleRefusal("youtube", ruleFor(null, "youtube"), proxy("residential"), true)).toBe(
      "A YouTube account on a browser profile only goes out through an ISP proxy. The proxy US 1 is a residential proxy."
    )
    expect(ruleRefusal("youtube", ruleFor(null, "youtube"), proxy("residential"), false)).toBeNull()
  })

  it("takes Good only, and no unchecked proxy, when set to Good", () => {
    const rule = ruleFor({ reddit: { kinds: ["residential"], lowest: "good" } }, "reddit")
    expect(ruleRefusal("reddit", rule, proxy("residential", "watch"), true)).toContain("graded Watch")
    expect(ruleRefusal("reddit", rule, proxy("residential", null), true)).toContain("not fully checked yet")
    expect(ruleRefusal("reddit", rule, proxy("residential", "good"), true)).toBeNull()
  })

  it("names the kinds in words", () => {
    expect(kindList(["isp"])).toBe("an ISP proxy")
    expect(kindList(["residential", "isp"])).toBe("a residential or ISP proxy")
  })
})
