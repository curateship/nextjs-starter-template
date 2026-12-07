import { describe, expect, it } from "vitest"

import { isLastProjectsPage, keptProjectsHref, projectsPageKind, restoreHref } from "@/lib/content-app/last-projects-page"

const P = "11111111-1111-1111-1111-111111111111"

describe("the page Projects goes back to", () => {
  it("names every page of Projects, and nothing else", () => {
    expect(projectsPageKind("/admin/projects")).toBe("dashboard")
    expect(projectsPageKind("/admin/projects?section=assets")).toBe("dashboard")
    expect(projectsPageKind(`/admin/projects/${P}?pane=flow`)).toBe("project")
    expect(projectsPageKind(`/admin/video-editor/${P}?video=v1`)).toBe("video")
    expect(projectsPageKind(`/admin/video-carousels/${P}?carousel=c1`)).toBe("carousel")
    expect(projectsPageKind(`/admin/thumbnails/${P}?thumbnail=t1`)).toBe("thumbnail")
    expect(projectsPageKind("/admin/settings")).toBeNull()
    expect(projectsPageKind("//elsewhere.example/admin/projects")).toBeNull()
  })

  it("keeps the whole address, less the keys that act once", () => {
    expect(keptProjectsHref(`/admin/thumbnails/${P}?video=v1&frame=f1&shape=wide`)).toBe(`/admin/thumbnails/${P}?video=v1`)
    expect(keptProjectsHref(`/admin/video-editor/${P}?video=v1&panel=translate`)).toBe(`/admin/video-editor/${P}?video=v1`)
    expect(keptProjectsHref(`/admin/projects/${P}?pane=promote&newPost=1&account=a`)).toBe(`/admin/projects/${P}?pane=promote`)
    expect(keptProjectsHref("/admin/settings")).toBeNull()
  })

  it("goes back to a page several steps deep, and leaves the dashboard to its own memory", () => {
    expect(restoreHref({ href: `/admin/video-editor/${P}?video=v1`, cameFrom: null })).toBe(`/admin/video-editor/${P}?video=v1`)
    expect(restoreHref({ href: "/admin/projects?section=assets", cameFrom: null })).toBeNull()
    expect(restoreHref(null)).toBeNull()
  })

  it("never keeps an address too long to be a real one", () => {
    expect(keptProjectsHref(`/admin/projects/${P}?q=${"a".repeat(2100)}`)).toBeNull()
  })

  it("reads only a well-formed record", () => {
    expect(isLastProjectsPage({ href: "/admin/projects", cameFrom: null })).toBe(true)
    expect(isLastProjectsPage({ href: "/admin/projects", cameFrom: 3 })).toBe(false)
    expect(isLastProjectsPage("nope")).toBe(false)
  })
})
