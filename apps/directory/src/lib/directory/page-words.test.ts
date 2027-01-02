import { describe, expect, it } from "vitest"

import { movedAppSettingsTab } from "@/lib/app-options"
import { cleanPageWords, PAGE_INTRO_MAX, PAGE_TITLE_MAX, shownPageWords, withFirstName, WORDED_PAGES } from "@/lib/directory/page-words"
import { DASHBOARD_SETTINGS } from "@/lib/directory/setting-names"

describe("the public pages' own words", () => {
  it("shows the starting words until something is typed, and again once it is emptied", () => {
    const none = cleanPageWords(undefined)
    expect(shownPageWords("jobs", none.jobs, "Eat Drink")).toEqual({ title: "Jobs", intro: "Open jobs at places on Eat Drink." })
    const typed = cleanPageWords({ jobs: { title: "  Work   here ", intro: " " } })
    expect(shownPageWords("jobs", typed.jobs, "Eat Drink")).toEqual({ title: "Work here", intro: "Open jobs at places on Eat Drink." })
  })

  it("puts a member's first name where {name} is, and leaves no gap without one", () => {
    expect(withFirstName("Hi {name}", "Sam Lee")).toBe("Hi Sam")
    expect(withFirstName("Hi {name}", " ")).toBe("Hi")
    expect(withFirstName("Hi {name}, welcome back", "")).toBe("Hi, welcome back")
    expect(withFirstName("Your account", "Sam")).toBe("Your account")
  })

  it("cuts what is too long and drops what it doesn't know", () => {
    const words = cleanPageWords({ deals: { title: "a".repeat(200), intro: "b".repeat(400) }, gone: { title: "x" }, events: "no" })
    expect(words.deals.title).toHaveLength(PAGE_TITLE_MAX)
    expect(words.deals.intro).toHaveLength(PAGE_INTRO_MAX)
    expect(Object.keys(words)).toEqual([...WORDED_PAGES])
    expect(words.events).toEqual({ title: "", intro: "" })
  })
})

describe("the three pages that left Settings", () => {
  it("each opens a row its dashboard has", () => {
    for (const tab of ["directory", "listing-badges", "newsletters"]) {
      const moved = movedAppSettingsTab(tab)!
      const dashboard = moved.to.replace("/admin/", "") as keyof typeof DASHBOARD_SETTINGS
      expect(DASHBOARD_SETTINGS[dashboard]).toContain(moved.search!.setting)
    }
    expect(movedAppSettingsTab("general")).toBeNull()
    expect(movedAppSettingsTab("constructor")).toBeNull()
  })
})
