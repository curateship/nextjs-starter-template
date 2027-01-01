import { describe, expect, it } from "vitest"

import { APP_SETTINGS, settingWords } from "@/lib/content-app/app-settings"
import { settingsMention } from "@/lib/content-app/settings-words"
import { GEMINI_KEY_MISSING_MESSAGE } from "@/lib/video/ai-providers"

describe("settingsMention", () => {
  it("finds Settings → AI, the shell's own, in a missing key's message", () => {
    expect(settingsMention(GEMINI_KEY_MISSING_MESSAGE)).toEqual({
      before: "No Google Gemini key is saved - add one in ",
      name: "Settings → AI",
      setting: "ai",
      after: "",
    })
  })

  it("finds every one of Content's own settings by the words messages use", () => {
    for (const setting of APP_SETTINGS) {
      expect(settingsMention(`Change it in ${settingWords(setting)}.`)).toEqual({ before: "Change it in ", name: settingWords(setting), setting, after: "." })
    }
  })

  it("still finds one by its old Settings page, which errors kept from before hold", () => {
    expect(settingsMention("Add a Wan key in Settings → AI video first")).toMatchObject({ name: "Settings → AI video", setting: "ai-video", after: " first" })
    expect(settingsMention("Pick a reader in Settings → Behaviour.")).toMatchObject({ setting: "behaviour", after: "." })
  })

  it("is null for words that name no setting", () => {
    expect(settingsMention("This step failed.")).toBeNull()
    expect(settingsMention("")).toBeNull()
  })
})
