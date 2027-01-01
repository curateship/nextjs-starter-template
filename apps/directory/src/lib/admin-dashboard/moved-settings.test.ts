import { describe, expect, it } from "vitest"

import { movedSettingsTab } from "@/lib/admin-dashboard/moved-settings"
import { orderSections } from "@/lib/layout/styling-values"

describe("movedSettingsTab", () => {
  it("sends each moved Settings row to its Admin section and tab", () => {
    expect(movedSettingsTab("navigation")).toEqual({ tab: "navigation" })
    expect(movedSettingsTab("sidebar")).toEqual({ tab: "navigation" })
    expect(movedSettingsTab("member-navigation")).toEqual({ tab: "navigation", nav: "members" })
    expect(movedSettingsTab("public-navigation")).toEqual({ tab: "navigation", nav: "public" })
    expect(movedSettingsTab("role-navigation-coach")).toEqual({ tab: "navigation", nav: "role-coach" })
    expect(movedSettingsTab("styling")).toEqual({ tab: "styling" })
    expect(movedSettingsTab("public-styling")).toEqual({ tab: "styling", side: "public" })
  })

  it("leaves the rows still in Settings alone", () => {
    for (const tab of ["general", "email", "payments", "ai", "public-seo", "public-social"]) {
      expect(movedSettingsTab(tab)).toBeNull()
    }
  })
})

describe("orderSections", () => {
  const all = ["overview", "pages", "styling", "users", "media"] as const

  it("keeps the shell's order when nothing is saved", () => {
    expect(orderSections(all, undefined)).toEqual(all)
  })

  it("keeps the saved ones in their order, Overview always first", () => {
    expect(orderSections(all, ["users", "overview", "pages", "users"])).toEqual(["overview", "users", "media", "pages", "styling"])
  })

  it("puts a row added since the drag after the one it follows, not last", () => {
    expect(orderSections(all, ["media", "users", "pages"])).toEqual(["overview", "media", "users", "pages", "styling"])
  })

  it("drops a saved name the dashboard no longer has", () => {
    expect(orderSections(all, ["gone", "media"])).toEqual(["overview", "pages", "styling", "users", "media"])
  })
})
