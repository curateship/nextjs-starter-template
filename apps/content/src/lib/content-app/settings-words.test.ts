import { describe, expect, it } from "vitest"

import { settingsMention } from "@/lib/content-app/settings-words"
import { GEMINI_KEY_MISSING_MESSAGE } from "@/lib/video/ai-providers"

describe("settingsMention", () => {
  it("finds Settings → AI in a missing key's message", () => {
    expect(settingsMention(GEMINI_KEY_MISSING_MESSAGE)).toEqual({
      before: "No Google Gemini key is saved - add one in ",
      name: "Settings → AI",
      tab: "ai",
      after: "",
    })
  })

  it("reads Settings → AI video as its own tab, not as Settings → AI", () => {
    expect(settingsMention("Add a Wan key in Settings → AI video first")).toMatchObject({ name: "Settings → AI video", tab: "ai-video", after: " first" })
  })

  it("keeps the words after the name", () => {
    expect(settingsMention("Add an OpenAI or Google Gemini key in Settings → AI, so what is said can be written down.")).toMatchObject({
      tab: "ai",
      after: ", so what is said can be written down.",
    })
  })

  it("is null for words that name no tab", () => {
    expect(settingsMention("This step failed.")).toBeNull()
    expect(settingsMention("")).toBeNull()
  })
})
