// @vitest-environment jsdom

import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { RedditAccountRow, RedditAccountsPage } from "@/lib/api/social/reddit-accounts"

const navigation = vi.hoisted(() => ({ navigate: vi.fn(), invalidate: vi.fn(async () => {}) }))
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
  useNavigate: () => navigation.navigate,
  useRouter: () => ({ invalidate: navigation.invalidate }),
  getRouteApi: () => ({ useLoaderData: () => ({}), useSearch: () => ({}) }),
}))
vi.mock("@/components/shell/shell-layout", () => {
  const runtime = { config: { dashboardRowsPerPage: 25, styling: { dashboardTabs: "pills" } } }
  return { useShellRuntime: () => runtime, useOptionalShellRuntime: () => runtime }
})
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: () => {}, dismissErrorToast: () => {} }))
// The right panel and the windows are not what this file is about, and each reaches a dozen server calls.
vi.mock("@/components/social/accounts/account-record", () => ({
  AccountRecord: () => null,
  accountName: (row: { handle: string }) => row.handle || "New account",
}))
vi.mock("@/components/social/accounts/add-account-dialog", () => ({ AddAccountDialog: () => null }))
vi.mock("@/components/social/accounts/help-posts-dialog", () => ({ HelpPostsDialog: () => null }))
vi.mock("@/components/social/accounts/retire-dialog", () => ({ RetireDialog: () => null }))
const api = vi.hoisted(() => ({
  checkRedditAccounts: vi.fn(),
  loadRedditAccounts: vi.fn(),
  pauseRedditAccounts: vi.fn(),
  retireRedditAccounts: vi.fn(),
  setRedditAccountsStatus: vi.fn(),
}))
vi.mock("@/lib/api/social/reddit-accounts", () => ({ ...api, getRedditAccountsErrorMessage: () => "failed" }))

import type { CrmFrame } from "@/components/crm/crm-frame"
import { AccountsSection } from "@/components/social/projects-dashboard/accounts-section"
import { TooltipProvider } from "@/components/ui/tooltip"
import { detailsLine, type MissingDetail } from "@/lib/social/account-status"
import type { ProjectsSearch } from "@/lib/social/projects-dashboard-search"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

/** An account as the list sends it, with only what the table reads. */
function account(handle: string, missing: MissingDetail[], patch: Partial<RedditAccountRow> = {}): RedditAccountRow {
  const status = { status: "ready" as const, byHand: false, warning: null }
  const samePassword = patch.samePassword ?? []
  return {
    id: handle,
    platform: "reddit",
    handle,
    status,
    project: null,
    profile: { id: "p1", name: "Sample profile", tags: [], folder: null },
    phone: null,
    proxy: null,
    voice: null,
    importance: "throwaway",
    lastPostedAt: null,
    retiredAt: null,
    retiredReason: null,
    paused: null,
    twoFactor: !missing.includes("authenticator"),
    email: missing.includes("email") ? null : { id: "e1", address: "sample@example.org" },
    password: { kept: "own", saved: !missing.includes("password") },
    missing,
    samePassword,
    detailsLine: detailsLine(status, { stoppedByBan: false, samePassword, missing }),
    counts: { comments: 0, posts: 0 },
    ...patch,
  } as unknown as RedditAccountRow
}

const PAGE = {
  accounts: [
    account("sample_birch", ["password", "authenticator"]),
    account("sample_oak", ["email"]),
    account("sample_elm", ["seller_password"]),
    account("sample_ash", [], { samePassword: ["u/sample_pine"] }),
    account("sample_pine", []),
  ],
  voices: [],
  freeProfiles: {},
  ruleNotes: {},
  freePhones: {},
} as unknown as RedditAccountsPage

const frame: CrmFrame = (panels) => <>{panels.middle}</>

/** Accounts' list on the Projects dashboard: the amber line on a row, and Filter's Missing row (Features/16, Parts 10 and 12). */
describe("the Accounts list", () => {
  let container: HTMLDivElement
  let root: ReturnType<typeof createRoot>

  beforeEach(() => {
    navigation.navigate.mockClear()
    container = document.createElement("div")
    document.body.append(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
  })

  async function draw(search: ProjectsSearch) {
    await act(async () => {
      root.render(
        <TooltipProvider>
          <AccountsSection initial={PAGE} projects={[]} search={search} projectId="" frame={frame} />
        </TooltipProvider>
      )
    })
  }
  const rows = () => Array.from(container.querySelectorAll("tbody tr")).map((row) => row.textContent ?? "")
  const names = () => rows().map((row) => /sample_[a-z]+/.exec(row)?.[0])

  it("says each account's amber line on its row, beside its status", async () => {
    await draw({ section: "accounts" })
    expect(rows()).toHaveLength(5)
    expect(rows().find((row) => row.includes("sample_birch"))).toContain("ReadyNo password saved, no authenticator")
    expect(rows().find((row) => row.includes("sample_oak"))).toContain("ReadyNo email linked")
    expect(rows().find((row) => row.includes("sample_elm"))).toContain("ReadyStill seller's password")
    expect(rows().find((row) => row.includes("sample_ash"))).toContain("ReadySame password as u/sample_pine")
    // Nothing missing and nobody sharing: the status alone, then the Project column.
    expect(rows().find((row) => row.startsWith("sample_pine"))).toContain("ReadyNo project")
  })

  it("lists only the accounts missing what Filter's Missing row names", async () => {
    await draw({ section: "accounts", missing: "password" })
    expect(names()).toEqual(["sample_birch"])
    await draw({ section: "accounts", missing: "authenticator" })
    expect(names()).toEqual(["sample_birch"])
    await draw({ section: "accounts", missing: "email" })
    expect(names()).toEqual(["sample_oak"])
    await draw({ section: "accounts", missing: "seller_password" })
    expect(names()).toEqual(["sample_elm"])
  })

  it("has a Missing row with the four choices in Filter, and counts it as a filter", async () => {
    await draw({ section: "accounts", missing: "email" })
    const filter = Array.from(document.querySelectorAll("button")).find((button) => button.textContent?.includes("Filter"))
    expect(filter?.textContent).toContain("1")
    await act(async () => filter?.click())
    expect(document.body.textContent).toContain("Missing")
    expect(document.querySelector("#accounts-missing")?.textContent).toContain("No email linked")
  })
})
