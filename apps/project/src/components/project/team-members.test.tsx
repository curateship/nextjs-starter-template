import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { TeamMembersPage } from "@/components/project/team-members"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { TeamDashboard } from "@/lib/api/project/teams"

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
  useRouter: () => ({ invalidate: vi.fn() }),
  useNavigate: () => vi.fn(),
  getRouteApi: () => ({ useLoaderData: () => ({ user: { id: "me", name: "Tyler", role: "admin" } }) }),
}))
vi.mock("@/components/shell/shell-layout", () => ({
  useShellRuntime: () => ({ config: { dashboardRowsPerPage: 25 } }),
  useOptionalShellRuntime: () => null,
}))

const ben = {
  userId: "ben",
  name: "Ben Ortiz",
  email: "ben@example.test",
  avatarUrl: "",
  joinedAt: "2026-10-01T00:00:00Z",
  invited: false,
  title: "Copywriter",
}

function page(myRole: "admin" | "member", members = [ben]) {
  return renderToStaticMarkup(
    <TooltipProvider>
      <TeamMembersPage data={{ myRole, myUserId: "me", members } as unknown as TeamDashboard} />
    </TooltipProvider>
  )
}
const cells = (html: string, tag: "th" | "td") => html.match(new RegExp(`<${tag}[ >]`, "g"))?.length ?? 0

describe("the Members page", () => {
  it("gives the site admin tick boxes and actions", () => {
    const html = page("admin")
    expect(html).toContain(`aria-label="Select Ben Ortiz"`)
    expect(html).toContain(">Actions<")
    expect([cells(html, "th"), cells(html, "td")]).toEqual([6, 6])
  })

  it("leaves both columns out for an employee, headings and cells alike", () => {
    const html = page("member")
    expect(html).toContain("Ben Ortiz")
    expect(html).not.toContain("Select ")
    expect(html).not.toContain(">Actions<")
    expect([cells(html, "th"), cells(html, "td")]).toEqual([4, 4])
  })

  it("says nobody is on the team, rather than that a search found nobody", () => {
    for (const role of ["admin", "member"] as const) {
      const html = page(role, [])
      expect(html).toContain("Nobody on the team yet.")
      expect(html).not.toContain("matches that search")
    }
  })
})
