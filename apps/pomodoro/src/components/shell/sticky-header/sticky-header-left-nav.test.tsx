import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"

import { StickyHeaderLeftNav } from "@/components/shell/sticky-header/sticky-header-left-nav"
import { shownShellChildren, type ShellSpacerStyle } from "@/lib/custom-shell"

const phone = vi.hoisted(() => ({ on: false }))
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => phone.on }))

// An outside address draws a plain link, so no router is needed.
const link = (label: string) => ({ label, href: `https://example.com/${label}` })
const spacer = (look: ShellSpacerStyle) => ({ label: "", href: "", spacer: look })

const draw = (
  navLinks: Parameters<typeof StickyHeaderLeftNav>[0]["navLinks"],
  limit?: number
) => {
  const markup = renderToStaticMarkup(
    <StickyHeaderLeftNav navLinks={navLinks} limit={limit} />
  )
  return {
    markup,
    links: [...markup.matchAll(/href="https:\/\/example\.com\/(\w+)"/g)].map((m) => m[1]),
    marks: [...markup.matchAll(/data-spacer-mark="(\w+)"/g)].map((m) => m[1]),
  }
}

afterEach(() => {
  phone.on = false
})

describe("spacers in the header's top left", () => {
  it("draws each one as its mark and never as a link or a button", () => {
    const drawn = draw([link("A"), spacer("line"), link("B"), spacer("dot"), link("C"), spacer("empty"), link("D")])
    expect(drawn.links).toEqual(["A", "B", "C", "D"])
    expect(drawn.marks).toEqual(["line", "dot"])
    expect(drawn.markup).not.toContain("<button")
  })

  it("counts links alone against the limit, and ends the row on a link", () => {
    const drawn = draw([link("A"), spacer("line"), link("B"), spacer("dot"), link("C"), link("D")], 2)
    expect(drawn.links).toEqual(["A", "B"])
    expect(drawn.marks).toEqual(["line"])
    expect(drawn.markup).toContain('aria-label="2 more links"')
  })

  it("names the page's link on a phone, not a spacer", () => {
    phone.on = true
    const drawn = draw([link("A"), spacer("line"), { ...link("B"), active: true }])
    expect(drawn.markup).toContain(">B<")
  })
})

describe("shownShellChildren", () => {
  const child = (id: string, visible = true) => ({ id, label: id, href: `/${id}`, visible })
  const gap = { id: "gap", label: "", href: "", spacer: "line" as const }

  it("keeps the spacers and drops the links switched off", () => {
    expect(
      shownShellChildren([child("a"), gap, child("b", false)], "member")?.map((entry) => entry.id)
    ).toEqual(["a", "gap"])
  })

  it("gives nothing when only spacers are left", () => {
    expect(shownShellChildren([gap, child("b", false)], "member")).toBeUndefined()
  })
})
