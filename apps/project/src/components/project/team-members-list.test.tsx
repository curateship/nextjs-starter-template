import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { TeamMembersList } from "@/components/project/team-members-list"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { TeamDashboard } from "@/lib/api/project/teams"

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
  useRouter: () => ({ invalidate: vi.fn() }),
  useNavigate: () => vi.fn(),
  getRouteApi: () => ({ useLoaderData: () => ({ user: { id: "me", name: "Tyler", role: "admin" } }) }),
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
const cara = { ...ben, userId: "cara", name: "Cara Diaz", email: "cara@example.test", invited: true, title: null }

function list(members: (typeof ben | typeof cara)[]) {
  return renderToStaticMarkup(
    <TooltipProvider>
      <TeamMembersList data={{ myRole: "admin", myUserId: "me", members } as unknown as TeamDashboard} />
    </TooltipProvider>
  )
}

describe("Team settings' Members tab", () => {
  it("lists everyone with Remove, and Resend only for someone still invited", () => {
    const html = list([ben, cara])
    expect(html).toContain("Copywriter · ben@example.test")
    expect(html).toContain(`aria-label="Remove Ben Ortiz from the team"`)
    expect(html).toContain(`aria-label="Remove Cara Diaz from the team"`)
    expect(html).toContain(">Invited<")
    expect(html).toContain("Send Cara Diaz a fresh link")
    expect(html).not.toContain("Send Ben Ortiz a fresh link")
    expect(html).toContain("Invite people")
  })

  it("says nobody is on the team and still offers Invite people", () => {
    const html = list([])
    expect(html).toContain("Nobody on the team yet.")
    expect(html).toContain("Invite people")
  })
})
