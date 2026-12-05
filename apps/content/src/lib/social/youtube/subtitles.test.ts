import { describe, expect, it } from "vitest"

import { studioLanguageName, subtitlesWords } from "@/lib/social/youtube/subtitles"

describe("subtitles on a YouTube post (Features task Part 13)", () => {
  it("counts the tracks that went up and names the ones that did not", () => {
    expect(subtitlesWords([])).toBeNull()
    expect(subtitlesWords([{ language: "English", sent: true, note: "" }])).toEqual({ text: "1 subtitle track", detail: "Sent: English.", trouble: false })
    expect(
      subtitlesWords([
        { language: "English", sent: true, note: "" },
        { language: "French", sent: false, note: "no row" },
      ])
    ).toEqual({ text: "Subtitles: 1 of 2 sent", detail: "Sent: English. French not sent: no row", trouble: true })
  })

  it("uses Studio's own name where it differs", () => {
    expect(studioLanguageName("Chinese")).toBe("Chinese (Simplified)")
    expect(studioLanguageName("Spanish")).toBe("Spanish")
  })
})
