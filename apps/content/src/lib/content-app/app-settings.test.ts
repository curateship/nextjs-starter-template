import { describe, expect, it } from "vitest"

import { APP_SETTINGS, MOVED_SETTINGS, readAppSetting, settingHref, settingPlace, YOUTUBE_FAILURES, youtubeReturnHref } from "@/lib/content-app/app-settings"
import { readAntiDetectSearch } from "@/lib/anti-detect/search"
import { movedAppSettingsTab } from "@/lib/app-options"
import { readProjectsSearch } from "@/lib/social/projects-dashboard-search"

const OLD_ROWS = [
  "youtube", "pexels", "lip-sync", "ai-video", "writer", "claude", "captions", "subtitles", "words-to-avoid", "scripts",
  "ads", "reddit-account", "browsers", "proxies", "numbers", "phones", "behaviour", "hook-types", "storage", "phone",
]

/** What an address's search part asks a dashboard for. */
const asked = (href: string) => Object.fromEntries(new URL(href, "http://localhost").searchParams)

describe("where Content's settings live", () => {
  it("sends each of the 20 old Settings rows to a setting its dashboard opens", () => {
    expect(Object.keys(MOVED_SETTINGS).sort()).toEqual([...OLD_ROWS].sort())
    for (const id of OLD_ROWS) {
      const href = movedAppSettingsTab(id)!
      const dashboard = href.startsWith("/admin/projects?") ? "projects" : "anti-detect"
      const setting = readAppSetting(asked(href).settings, dashboard)
      expect(setting, id).toBeDefined()
      expect(settingPlace(setting!).dashboard).toBe(dashboard)
    }
  })

  it("is read from the address by the dashboard that holds it, and by no other", () => {
    for (const setting of APP_SETTINGS) {
      const search = asked(settingHref(setting))
      const here = settingPlace(setting).dashboard
      expect(readProjectsSearch(search).settings).toBe(here === "projects" ? setting : undefined)
      expect(readAntiDetectSearch(search).settings).toBe(here === "anti-detect" ? setting : undefined)
    }
  })

  it("brings Google's sign-in back to YouTube, with why it failed", () => {
    expect(readProjectsSearch(asked(youtubeReturnHref()))).toMatchObject({ settings: "youtube" })
    for (const failure of YOUTUBE_FAILURES) {
      expect(readProjectsSearch(asked(youtubeReturnHref(failure)))).toMatchObject({ settings: "youtube", youtube_error: failure })
    }
  })
})
