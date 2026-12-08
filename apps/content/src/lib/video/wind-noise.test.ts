import { describe, expect, it } from "vitest"

import { cleanSoundKey, isSoundRecipe, soundRecipe, soundRecipeFilter, windFilter } from "@/lib/video/voice-clean"

describe("lower wind noise", () => {
  it("names the copy a clip needs, short enough for its column", () => {
    expect(soundRecipe({})).toBeUndefined()
    expect(soundRecipe({ voiceClean: "medium" })).toBe("medium")
    expect(soundRecipe({ wind: "strong" })).toBe("w3")
    expect(soundRecipe({ voiceClean: "strong", wind: "strong" })).toBe("strong+w3")
    expect("strong+w3".length).toBeLessThanOrEqual(10)
    expect(cleanSoundKey("x".repeat(36), "strong+w3").length).toBeLessThanOrEqual(48)
  })

  it("reads only recipes it can make", () => {
    for (const good of ["light", "w1", "medium+w2"]) expect(isSoundRecipe(good)).toBe(true)
    for (const bad of ["w4", "w2+medium", "loud", "medium+w2+w3", ""]) expect(isSoundRecipe(bad)).toBe(false)
  })

  it("lowers the wind first, on the sound as recorded, then cleans the voice", () => {
    expect(windFilter("light")).toBe("highpass=f=90,highpass=f=90")
    expect(soundRecipeFilter("medium+w1")).toBe("highpass=f=90,highpass=f=90,highpass=f=80,afftdn=nr=24:nf=-35:tn=1")
    expect(soundRecipeFilter("w3").split(",")).toHaveLength(4)
  })
})
