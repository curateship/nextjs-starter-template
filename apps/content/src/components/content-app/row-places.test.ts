import { describe, expect, it } from "vitest"

import { projectIdOfPage, projectPageOf, rowKeyOf } from "@/components/content-app/row-places"

describe("the left panel row an address belongs to", () => {
  it("is the Research tool, the editor, the Commenting network or the dashboard section", () => {
    expect(rowKeyOf({ tool: "channel-tracker", project: "p" })).toBe("tool:channel-tracker")
    expect(rowKeyOf({ editor: "video", project: "p" })).toBe("editor:video")
    expect(rowKeyOf({ commenting: "reddit" })).toBe("commenting:reddit")
    expect(rowKeyOf({ section: "assets", q: "x" })).toBe("section:assets")
  })

  it("is the Projects list when the address names nothing else", () => {
    expect(rowKeyOf({})).toBe("section:projects")
  })
})

describe("the Projects row's kept project page", () => {
  const P = "11111111-1111-1111-1111-111111111111"

  it("is a project's own page, with its tab, and names its project", () => {
    expect(projectPageOf({ projectPage: `/admin/projects/${P}?pane=promote` })).toBe(`/admin/projects/${P}?pane=promote`)
    expect(projectIdOfPage(`/admin/projects/${P}?pane=promote`)).toBe(P)
  })

  it("is nothing for a place on the dashboard, or an address that is not a project's page", () => {
    expect(projectPageOf({ section: "accounts" })).toBeNull()
    expect(projectPageOf({ projectPage: "/admin/settings" })).toBeNull()
    expect(projectPageOf({ projectPage: "//elsewhere.example/admin/projects/x" })).toBeNull()
  })
})

