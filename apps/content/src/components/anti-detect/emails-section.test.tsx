// @vitest-environment jsdom

import { act, useState } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { EmailAccount, EmailsPage, EmailView } from "@/lib/api/account-emails"

const navigation = vi.hoisted(() => ({ navigate: vi.fn(), invalidate: vi.fn(async () => {}) }))
vi.mock("@tanstack/react-router", () => ({
  createLink: (component: unknown) => component,
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
  useNavigate: () => navigation.navigate,
  useRouter: () => ({ invalidate: navigation.invalidate }),
  getRouteApi: () => ({ useLoaderData: () => ({}) }),
}))
vi.mock("@/components/shell/shell-layout", () => {
  const runtime = { config: { dashboardRowsPerPage: 25, styling: { dashboardTabs: "pills" } } }
  return { useShellRuntime: () => runtime, useOptionalShellRuntime: () => runtime }
})
const toasts = vi.hoisted(() => ({ errors: [] as string[] }))
vi.mock("@/lib/toast/error-toast", () => ({
  showErrorToast: (message: string) => toasts.errors.push(message),
  dismissErrorToast: () => {},
}))
vi.mock("@/lib/api/browser/profiles", () => ({ changeGroup: vi.fn(), getProfileErrorMessage: () => "failed" }))
const emailsApi = vi.hoisted(() => ({
  addEmail: vi.fn(async () => ({ id: "e9" })),
  changeEmailFolderOrLabel: vi.fn(async () => {}),
  groupTickedEmails: vi.fn(async () => ({ completed: [], skipped: [] })),
  loadEmailsPage: vi.fn(),
  loadEmailCode: vi.fn(async () => null),
  loadEmailHistory: vi.fn(async () => [{ id: "h1", kind: "added", detail: "Typed for u/lost on Reddit.", at: new Date() }]),
  markEmailDisabled: vi.fn(async () => ({ stopped: 1 })),
  removeEmails: vi.fn(async () => ({ completed: [], skipped: [] })),
  saveEmail: vi.fn(async () => {}),
  showEmailPassword: vi.fn(async () => ({ password: "hunter2" })),
}))
vi.mock("@/lib/api/account-emails", () => ({ ...emailsApi, getEmailsErrorMessage: (error: unknown) => (error instanceof Error ? error.message : "failed") }))

import { AntiDetectOverview } from "@/components/anti-detect/anti-detect-overview"
import type { AntiDetectData } from "@/components/anti-detect/anti-detect-dashboard"
import { EmailsSection as RealEmailsSection } from "@/components/anti-detect/emails-section"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { TooltipProvider } from "@/components/ui/tooltip"

/** The dashboard holds whether a list's New form is open, since the left panel's + opens it too. */
function Creating({ start = false, children }: { start?: boolean; children: (made: { creating: boolean; onCreating: (open: boolean) => void }) => React.ReactNode }) {
  const [creating, onCreating] = useState(start)
  return children({ creating, onCreating })
}
const EmailsSection = (props: Omit<React.ComponentProps<typeof RealEmailsSection>, "creating" | "onCreating"> & { startNew?: boolean }) => <Creating start={props.startNew}>{(made) => <RealEmailsSection {...props} {...made} />}</Creating>

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
Object.assign(Element.prototype, { scrollTo: () => {}, scrollIntoView: () => {} })
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver

function account(patch: Partial<EmailAccount>): EmailAccount {
  return {
    id: "a1",
    platform: "reddit",
    handle: "lost",
    importance: "throwaway",
    state: "in_use",
    why: "",
    project: { id: "pr1", name: "Shop" },
    profile: { id: "p1", name: "Persona", proxyId: "x1" },
    phone: null,
    proxy: { id: "x1", name: "US residential" },
    country: "US",
    bans: [],
    lastPostedAt: null,
    ...patch,
  }
}

function email(patch: Partial<EmailView>): EmailView {
  return {
    id: "e1",
    address: "sam@gmail.com",
    domain: "gmail.com",
    ownDomain: false,
    webInbox: "gmail",
    createdAt: new Date(Date.now() - 30 * 86_400_000),
    young: false,
    disabledAt: null,
    recoveryEmail: "",
    recoveryPhone: "",
    hasPassword: false,
    hasAuthenticator: false,
    country: "US",
    folder: null,
    label: null,
    tags: [],
    accounts: [],
    bannedOn: {},
    recorded: 0,
    lastUsedAt: null,
    linked: [],
    domainBans: [],
    countryWarnings: [],
    signIns: [],
    made: null,
    proxyWarnings: [],
    mailboxProfiles: [],
    mail: { readAt: null, error: "", reading: false, unread: 0, links: [], found: [], warnedAt: null },
    ...patch,
  }
}

const PAGE: EmailsPage = {
  folders: [],
  labels: [],
  unfinished: [],
  emails: [
    email({
      accounts: [account({ state: "banned", bans: ["suspended"] }), account({ id: "a2", platform: "x", handle: "near", project: { id: "pr2", name: "Blog" } })],
      bannedOn: { reddit: 1 },
      linked: [{ id: "e2", address: "spare@example.org", through: "recovery email", banned: false }],
      signIns: [
        { profileId: "p1", profileName: "Persona", signedIn: true, seenAt: new Date() },
        { profileId: "p2", profileName: "Other", signedIn: true, seenAt: new Date() },
      ],
    }),
    email({ id: "e2", address: "spare@example.org", domain: "example.org", ownDomain: true, webInbox: null, young: true }),
  ],
}

const frame: CrmFrame = (panels) => (
  <>
    {panels.middle}
    {panels.right?.content}
    {panels.windows}
  </>
)

/** What the coloured dot after the open record's name says. */
const openDot = () => act(async () => document.querySelector<HTMLElement>("[data-slot=record-status]")?.click())

/** The Anti Detect dashboard's Emails (workspace/tasks/Emails/01-emails-dashboard.md), drawn from the real components with the server faked. */
describe("the Emails section", () => {
  let container: HTMLDivElement
  let root: ReturnType<typeof createRoot>

  beforeEach(() => {
    for (const fn of Object.values(emailsApi)) fn.mockClear()
    emailsApi.loadEmailsPage.mockResolvedValue(PAGE)
    toasts.errors = []
    container = document.createElement("div")
    document.body.append(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
  })

  async function draw(node: React.ReactNode) {
    await act(async () => {
      root.render(<TooltipProvider>{node}</TooltipProvider>)
    })
  }

  const rows = () => Array.from(container.querySelectorAll("tbody tr")).map((row) => row.textContent ?? "")
  const buttonByText = (words: string) =>
    Array.from(document.querySelectorAll("button")).find((button) => button.textContent?.trim() === words || button.getAttribute("aria-label") === words) as
      | HTMLButtonElement
      | undefined

  it("lists every email with its accounts and what it was banned on", async () => {
    await draw(<EmailsSection initial={PAGE} profiles={[]} onNewProfile={() => undefined} search={{ section: "emails" }} projectId="" frame={frame} />)
    expect(rows()).toHaveLength(2)
    expect(rows()[0]).toContain("sam@gmail.com")
    expect(rows()[0]).toContain("2 accounts")
    expect(rows()[0]).toContain("Reddit once")
    expect(rows()[1]).toContain("Free, young")
  })

  it("filters by which, by network and by the project picked", async () => {
    await draw(<EmailsSection initial={PAGE} profiles={[]} onNewProfile={() => undefined} search={{ section: "emails", emailState: "banned" }} projectId="" frame={frame} />)
    expect(rows()).toEqual([expect.stringContaining("sam@gmail.com")])
    await draw(<EmailsSection initial={PAGE} profiles={[]} onNewProfile={() => undefined} search={{ section: "emails", emailState: "free" }} projectId="" frame={frame} />)
    expect(rows()).toEqual([expect.stringContaining("spare@example.org")])
    await draw(<EmailsSection initial={PAGE} profiles={[]} onNewProfile={() => undefined} search={{ section: "emails", app: "x" }} projectId="" frame={frame} />)
    expect(rows()).toEqual([expect.stringContaining("sam@gmail.com")])
    await draw(<EmailsSection initial={PAGE} profiles={[]} onNewProfile={() => undefined} search={{ section: "emails" }} projectId="pr2" frame={frame} />)
    expect(rows()).toEqual([expect.stringContaining("sam@gmail.com")])
    await draw(<EmailsSection initial={{ emails: [], folders: [], labels: [], unfinished: [] }} profiles={[]} onNewProfile={() => undefined} search={{ section: "emails" }} projectId="" frame={frame} />)
    expect(container.textContent).toContain("No email saved yet.")
  })

  it("opens an email on the right with its banned and retired accounts, its links and the two profiles it is open in", async () => {
    await draw(<EmailsSection initial={PAGE} profiles={[]} onNewProfile={() => undefined} search={{ section: "emails", open: "e1" }} projectId="" frame={frame} />)
    await openDot()
    const words = document.body.textContent ?? ""
    expect(words).toContain("u/lost")
    expect(words).toContain("Banned")
    expect(words).toContain("@near")
    expect(words).toContain("spare@example.org")
    expect(words).toContain("Signed in on 2 browser profiles. Those profiles are linked through this mailbox.")
    expect(container.querySelector("svg[role=img]")?.getAttribute("aria-label")).toBe(
      "sam@gmail.com: 2 accounts, 1 place they run on and 1 proxy"
    )
  })

  it("asks before marking the mailbox disabled, saying how many accounts stop", async () => {
    await draw(<EmailsSection initial={PAGE} profiles={[]} onNewProfile={() => undefined} search={{ section: "emails", open: "e1" }} projectId="" frame={frame} />)
    // The right-click menu holds the same actions as the email's footer.
    const row = container.querySelector("tbody tr") as HTMLTableRowElement
    await act(async () => row.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, clientX: 10, clientY: 10 })))
    await act(async () => (Array.from(document.querySelectorAll("[role=menuitem]")).find((item) => item.textContent?.includes("Mark as disabled")) as HTMLElement)?.click())
    expect(document.body.textContent).toContain("Mark sam@gmail.com as disabled?")
    expect(document.body.textContent).toContain("Its account stops at once")
    expect(emailsApi.markEmailDisabled).not.toHaveBeenCalled()
    await act(async () => buttonByText("Mark as disabled")?.click())
    expect(emailsApi.markEmailDisabled).toHaveBeenCalledWith("e1", true)
  })

  it("shows the password only after the eye is clicked", async () => {
    const withPassword = { ...PAGE, emails: [email({ ...PAGE.emails[0], hasPassword: true })] }
    await draw(<EmailsSection initial={withPassword} profiles={[]} onNewProfile={() => undefined} search={{ section: "emails", open: "e1" }} projectId="" frame={frame} />)
    expect(document.body.textContent).not.toContain("hunter2")
    await act(async () => Array.from(document.querySelectorAll("button")).find((button) => button.textContent === "PasswordStored")?.click())
    await act(async () => buttonByText("Show the password")?.click())
    expect(emailsApi.showEmailPassword).toHaveBeenCalledWith("e1")
    expect(document.body.textContent).toContain("hunter2")
  })

  it("lists banned emails still holding accounts in use on Overview, and the free ones", async () => {
    const data = { profiles: { profiles: [] }, proxies: [], phones: { racks: [], phones: [] }, bans: { bans: [], sellers: [], unknown: [], brakes: [] }, projects: [], accounts: [], emails: PAGE } as unknown as AntiDetectData
    await draw(
      <AntiDetectOverview data={data} reach={null} projectId="" layout={{ top: { columns: 1, spots: ["emails-tied-to-bans"] }, bottom: { columns: 0, spots: [] } }} onChange={() => {}} onNewRack={() => {}} />
    )
    const words = container.textContent ?? ""
    expect(words).toContain("sam@gmail.com")
    expect(words).toContain("Banned on Reddit once")
    // The banned account is not retired yet, so it still counts, as in the list and the bell.
    expect(words).toContain("2 accounts in use")
    expect(words).toContain("1 free email")
  })
})
