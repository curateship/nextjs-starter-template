// @vitest-environment jsdom

import { act, useState } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { EmailsPage, EmailView } from "@/lib/api/account-emails"
import type { ProfileRow, ProfilesPage } from "@/lib/api/browser/profiles"
import type { EmailTaskView, InboxRow, MailboxInbox } from "@/lib/api/mailboxes"

const navigation = vi.hoisted(() => ({ navigate: vi.fn(), invalidate: vi.fn(async () => {}) }))
vi.mock("@tanstack/react-router", () => ({
  createLink: (component: unknown) => component,
  Link: ({ children, to, search }: { children: React.ReactNode; to?: string; search?: object }) => <a data-to={to} data-search={JSON.stringify(search)}>{children}</a>,
  useNavigate: () => navigation.navigate,
  useRouter: () => ({ invalidate: navigation.invalidate }),
  getRouteApi: () => ({ useLoaderData: () => ({}) }),
}))
vi.mock("@/components/shell/shell-layout", () => {
  const runtime = { config: { dashboardRowsPerPage: 25, styling: { dashboardTabs: "pills" } } }
  return { useShellRuntime: () => runtime, useOptionalShellRuntime: () => runtime }
})
const toasts = vi.hoisted(() => ({ errors: [] as string[] }))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: (message: string) => toasts.errors.push(message), dismissErrorToast: () => {}, useErrorToast: () => {} }))

const profilesApi = vi.hoisted(() => ({
  loadProfilesPage: vi.fn(),
  loadProfileBackups: vi.fn(async () => ({ backups: [], job: null })),
  loadProfileBrowser: vi.fn(async () => ({ state: "open", windowUrl: "about:blank", closing: false, checking: false, waitingFor: null, lastError: "" })),
  loadProfileHistory: vi.fn(async () => []),
  profileJob: vi.fn(async () => {}),
  changeGroup: vi.fn(),
}))
vi.mock("@/lib/api/browser/profiles", () => ({ ...profilesApi, getProfileErrorMessage: () => "failed" }))
const emailsApi = vi.hoisted(() => ({ changeEmailFolderOrLabel: vi.fn(), loadEmailsPage: vi.fn(), loadEmailCode: vi.fn(async () => null), loadEmailHistory: vi.fn(async () => []), saveEmail: vi.fn(async () => {}), showEmailPassword: vi.fn(async () => ({ password: "s3cret-Word" })) }))
vi.mock("@/lib/api/account-emails", () => ({ ...emailsApi, getEmailsErrorMessage: () => "failed" }))
const accountsApi = vi.hoisted(() => ({ loadRedditAccounts: vi.fn(), addRedditAccount: vi.fn(async () => ({ id: "a9" })) }))
vi.mock("@/lib/api/social/reddit-accounts", () => ({ ...accountsApi, getRedditAccountsErrorMessage: () => "failed" }))
vi.mock("@/lib/api/social/projects", () => ({ putAccountInProject: vi.fn() }))
vi.mock("@/lib/api/phone-numbers", () => ({ quoteNumber: vi.fn(() => new Promise(() => {})), loadNumber: vi.fn(() => new Promise(() => {})), getNumbersErrorMessage: () => "failed" }))

const api = vi.hoisted(() => ({
  actOnEmailTask: vi.fn(async () => ({ emailId: null })),
  changeInMailbox: vi.fn(async () => ({ profileId: "f1" })),
  checkProfile: vi.fn(),
  loadEmailTask: vi.fn(),
  loadAccountCode: vi.fn(),
  loadInbox: vi.fn(),
  loadMailWaiting: vi.fn(),
  loadNewestMail: vi.fn(async () => ({ mailboxes: 0, rows: [], readAt: null, reading: false, error: "" })),
  makeEmail: vi.fn(async () => ({ id: "t1" })),
  openConfirmLink: vi.fn(async () => {}),
  openMailbox: vi.fn(async () => ({ profileId: "f1" })),
  openMessage: vi.fn(),
  openNetworkSignUp: vi.fn(async () => {}),
  readMailNow: vi.fn(async () => {}),
  searchMailbox: vi.fn(),
  showTaskPassword: vi.fn(async () => ({ password: "s3cret-Word" })),
  typeCodeHere: vi.fn(async () => {}),
  typePasswordHere: vi.fn(async () => {}),
}))
vi.mock("@/lib/api/mailboxes", () => ({ ...api, mailboxErrorMessage: (error: unknown) => (error instanceof Error ? error.message : "failed") }))

import type { AntiDetectData } from "@/components/anti-detect/anti-detect-dashboard"
import { AntiDetectOverview } from "@/components/anti-detect/anti-detect-overview"
import { EmailsSection as RealEmailsSection } from "@/components/anti-detect/emails-section"
import { ProfilesSection as RealProfilesSection } from "@/components/anti-detect/profiles-section"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { EmailPickField } from "@/components/social/accounts/email-pick-field"
import { EmailedCodeCard } from "@/components/social/accounts/emailed-code-card"
import { TooltipProvider } from "@/components/ui/tooltip"
import { EMAIL_TASK_LIFE_MS } from "@/lib/account-emails/tasks"

/** The dashboard holds whether a list's New form is open, since the left panel's + opens it too. */
function Creating({ start = false, children }: { start?: boolean; children: (made: { creating: boolean; onCreating: (open: boolean) => void }) => React.ReactNode }) {
  const [creating, onCreating] = useState(start)
  return children({ creating, onCreating })
}
const EmailsSection = (props: Omit<React.ComponentProps<typeof RealEmailsSection>, "creating" | "onCreating"> & { startNew?: boolean }) => <Creating start={props.startNew}>{(made) => <RealEmailsSection {...props} {...made} />}</Creating>
const ProfilesSection = (props: Omit<React.ComponentProps<typeof RealProfilesSection>, "creating" | "onCreating"> & { startNew?: boolean }) => <Creating start={props.startNew}>{(made) => <RealProfilesSection {...props} {...made} />}</Creating>

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
Object.assign(Element.prototype, { scrollTo: () => {}, scrollIntoView: () => {} })
// Radix's Select and Popover ask for these, and jsdom has none of them.
Object.assign(Element.prototype, { scrollIntoView: () => {}, hasPointerCapture: () => false, releasePointerCapture: () => {} })
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver

function email(patch: Partial<EmailView> = {}): EmailView {
  return {
    id: "e1", address: "sam@gmail.com", domain: "gmail.com", ownDomain: false, webInbox: "gmail", createdAt: new Date(), young: false, disabledAt: null,
    recoveryEmail: "", recoveryPhone: "", hasPassword: false, hasAuthenticator: false, country: "DE", folder: null, label: null, tags: [], accounts: [], bannedOn: {},
    recorded: 0, lastUsedAt: null, linked: [], domainBans: [], countryWarnings: [], signIns: [],
    made: { at: new Date(), profileId: "f1", profileName: "Main", proxyId: "x1", proxyName: "DE-1", proxyIp: "91.2.3.4", country: "DE" },
    proxyWarnings: [], mailboxProfiles: [{ id: "f1", name: "Main" }],
    mail: { readAt: new Date(), error: "", reading: false, unread: 3, links: [], found: [], warnedAt: null },
    ...patch,
  }
}
const page = (...emails: EmailView[]): EmailsPage => ({ folders: [], labels: [], unfinished: [], emails })

function profile(id: string, name: string): ProfileRow {
  return {
    id, name, notes: "", tags: [], folderId: null, labelId: null, proxy: null, accounts: [], browser: "open", closing: false, checking: false, siteChecking: false, siteCheckError: "",
    backingUp: false, waitingForProgram: false, onOldProxy: false, lastRanAt: null, lastCountry: "", lastCity: "", identity: null, siteCheck: null, siteCheckedAt: null,
  } as unknown as ProfileRow
}
const PROFILES = { profiles: [profile("f1", "Main"), profile("f2", "Spare")], folders: [], labels: [], proxies: [] } as unknown as ProfilesPage

const task = (patch: Partial<EmailTaskView>): EmailTaskView => ({
  id: "t1", kind: "sign_up", state: "open", provider: "gmail", network: "", email: null, hasPassword: true, proxy: { name: "DE-1", country: "DE" }, notes: [],
  foundAddress: "", foundPhone: "", number: null, working: false, error: "", createdAt: new Date(), ...patch,
})
const row = (patch: Partial<InboxRow>): InboxRow => ({
  key: "k1", emailId: "e1", senderName: "Reddit", senderAddress: "noreply@redditmail.com", subject: "Verify your email", preview: "Press the button", unread: true, receivedAt: new Date(), ...patch,
})
const inbox = (patch: Partial<MailboxInbox> = {}): MailboxInbox => ({
  id: "e1", address: "sam@gmail.com", inbox: "gmail", profile: { id: "f1", name: "Main" }, readAt: new Date(), error: "", reading: false, programRunning: true, rows: [row({})], ...patch,
})

const frame: CrmFrame = (panels) => (
  <>
    <div data-panel="middle">{panels.middle}</div>
    <div data-panel="right">{panels.right?.content}</div>
    {panels.windows}
  </>
)

/** Making an email and reading its mailbox (workspace/tasks/Emails/02-make-and-manage-emails.md), with the server faked. */
describe("the mailbox screens", () => {
  let container: HTMLDivElement
  let root: ReturnType<typeof createRoot>

  beforeEach(() => {
    vi.clearAllMocks()
    toasts.errors = []
    api.loadEmailTask.mockResolvedValue(null)
    api.loadInbox.mockResolvedValue(inbox())
    profilesApi.loadProfilesPage.mockResolvedValue(PROFILES)
    container = document.createElement("div")
    document.body.append(container)
    root = createRoot(container)
  })
  afterEach(() => {
    act(() => root.unmount())
    container.remove()
    document.body.innerHTML = ""
  })

  const draw = (node: React.ReactNode) =>
    act(async () => {
      root.render(<TooltipProvider>{node}</TooltipProvider>)
    })
  const button = (words: string) =>
    Array.from(document.querySelectorAll<HTMLElement>("button, [role=menuitem]")).find((one) => one.textContent?.trim() === words || one.getAttribute("aria-label") === words)
  const click = (words: string) =>
    act(async () => {
      const found = button(words)
      if (!found) throw new Error(`No button "${words}"`)
      found.click()
    })
  const words = () => document.body.textContent ?? ""
  const emails = (data: EmailsPage, search = {}) => <EmailsSection initial={data} profiles={PROFILES.profiles} onNewProfile={onNewProfile} search={{ section: "emails", ...search }} projectId="" frame={frame} />
  const browser = (list: EmailView[] = []) => <ProfilesSection initial={PROFILES} emails={list} unfinished={[]} search={{ section: "profiles", open: "f1", browser: "f1" }} reach={null} frame={frame} />
  const onNewProfile = vi.fn()
  const strip = () => document.querySelector("section[aria-label='The email in the making']")
  const lastSearch = () => navigation.navigate.mock.calls.at(-1)![0].search

  describe("Make an email", () => {
    const check = { profileId: "f1", proxy: { name: "DE-1", country: "DE", ip: "91.2.3.4", grade: "good" }, refusal: null, notes: [], offCountry: [] }

    async function openFor(answer: object) {
      api.checkProfile.mockResolvedValue({ ...check, ...answer })
      await draw(<ProfilesSection initial={PROFILES} emails={[]} unfinished={[]} search={{ section: "profiles", open: "f1" }} reach={null} frame={frame} />)
      await click("Make an email")
    }

    it("passes a Good proxy, opens the sign-up page and shows the profile's browser", async () => {
      await openFor({})
      expect(words()).toContain("91.2.3.4")
      await click("Open the sign-up page")
      expect(api.makeEmail).toHaveBeenCalledWith({ profileId: "f1", provider: "gmail" })
      expect(lastSearch()({ section: "profiles" })).toEqual({ section: "profiles", open: "f1", browser: "f1" })
    })

    it("says a Watch proxy's reasons and still goes on", async () => {
      await openFor({ notes: ["Its network belongs to a data centre."] })
      expect(words()).toContain("Its network belongs to a data centre.")
      await click("Open the sign-up page")
      expect(api.makeEmail).toHaveBeenCalled()
    })

    it("refuses a Bad proxy in its own words", async () => {
      await openFor({ refusal: "The proxy DE-1 is graded Bad." })
      await click("Open the sign-up page")
      expect(api.makeEmail).not.toHaveBeenCalled()
      expect(toasts.errors).toEqual(["The proxy DE-1 is graded Bad."])
    })

    it("offers a restart when the open browser's clock is off", async () => {
      await openFor({ offCountry: ["Its clock says New York, and its proxy is in Germany."] })
      let restarted = () => {}
      profilesApi.profileJob.mockReturnValueOnce(new Promise<void>((resolve) => (restarted = resolve)))
      await click("Restart the browser")
      expect(button("Restart the browser")?.querySelector(".animate-spin")).not.toBeNull()
      expect((button("Restart the browser") as HTMLButtonElement).disabled).toBe(true)
      await act(async () => restarted())
      expect(profilesApi.profileJob).toHaveBeenCalledWith("f1", "restart")
      expect(words()).toContain("The browser is restarting.")
    })

    it("names each profile's proxy grade in the list, and which hold an email already", async () => {
      const graded = (grade: string | null) => ({ id: "x1", label: "DE-1", grade }) as unknown as ProfileRow["proxy"]
      const cases: Array<[ProfileRow["proxy"], EmailView[], string]> = [
        [null, [], "Main · No proxy"],
        [graded(null), [], "Main · Not checked yet"],
        [graded("watch"), [], "Main · Watch"],
        [graded("good"), [email()], "Main · Good · Has an email"],
      ]
      for (const [proxy, list, line] of cases) {
        const one = { ...PROFILES, profiles: [{ ...profile("f1", "Main"), proxy }] }
        await draw(<ProfilesSection key={line} initial={one} emails={list} unfinished={[]} search={{ section: "profiles", open: "f1" }} reach={null} frame={frame} />)
        await click("Make an email")
        expect(document.querySelector("[role=dialog] [role=combobox]")?.textContent).toBe(line)
      }
    })

    it("points to New profile when there is no profile to make one in", async () => {
      await draw(<EmailsSection initial={page(email())} profiles={[]} onNewProfile={onNewProfile} search={{ section: "emails" }} projectId="" frame={frame} />)
      await click("New email")
      await click("Make an email")
      expect(words()).toContain("Make a browser profile first.")
      expect(button("Open the sign-up page")).toBeUndefined()
      await click("New profile")
      expect(onNewProfile).toHaveBeenCalled()
    })

    it("opens New profile once when it is asked for from elsewhere, on a list with profiles and on an empty one", async () => {
      for (const initial of [PROFILES, { ...PROFILES, profiles: [] }]) {
        await draw(<ProfilesSection key={initial.profiles.length} initial={initial} emails={[]} unfinished={[]} search={{ section: "profiles" }} reach={null} startNew frame={frame} />)
        expect(document.querySelectorAll("[data-radix-popper-content-wrapper]")).toHaveLength(1)
      }
    })

    it("is New email's second choice on Emails", async () => {
      await draw(emails(page(email())))
      await click("New email")
      expect(words()).toContain("Type an address")
      await click("Make an email")
      expect(document.querySelector("[role=dialog]")?.textContent).toContain("Pick a profile")
      await click("Open the sign-up page")
      expect(toasts.errors).toEqual(["Pick the browser profile to make it in."])
    })
  })

  describe("the strip over the browser", () => {
    it("draws nothing when nothing is being made", async () => {
      await draw(browser())
      expect(document.querySelector("section[aria-label='The email in the making']")).toBeNull()
    })

    it("shows the password only behind its eye, and types it only when clicked", async () => {
      api.loadEmailTask.mockResolvedValue(task({}))
      await draw(browser())
      expect(words()).toContain("New Gmail through DE-1 (Germany). Fill in the sign-up below.")
      expect(words()).not.toContain("s3cret-Word")
      expect(api.typePasswordHere).not.toHaveBeenCalled()
      await click("Show the password")
      expect(words()).toContain("s3cret-Word")
      await click("Type the password")
      expect(api.typePasswordHere).toHaveBeenCalledWith("t1")
      expect(button("Phone number")).toBeDefined()
      expect(button("Save")).toBeUndefined()
    })

    it("asks before Stop drops a password saved nowhere else, and lets it be read first", async () => {
      api.loadEmailTask.mockResolvedValue(task({}))
      await draw(browser())
      await click("Stop")
      expect(api.actOnEmailTask).not.toHaveBeenCalled()
      const dialog = document.querySelector("[role=dialog]") as HTMLElement
      expect(dialog.textContent).toContain("can't be brought back")
      expect(dialog.textContent).not.toContain("s3cret-Word")
      await act(async () => (dialog.querySelector("[aria-label='Show the password']") as HTMLElement).click())
      expect(dialog.textContent).toContain("s3cret-Word")
      expect(dialog.querySelector("[aria-label='Copy the password']")).not.toBeNull()
      await click("Cancel")
      expect(api.actOnEmailTask).not.toHaveBeenCalled()
      await click("Stop")
      await click("Stop and drop it")
      expect(api.actOnEmailTask).toHaveBeenCalledWith("t1", "end")
    })

    it("stops at one click when no password would be lost", async () => {
      api.loadEmailTask.mockResolvedValue(task({ kind: "recovery", hasPassword: false, email: { id: "e1", address: "sam@gmail.com" } }))
      await draw(browser())
      await click("Stop")
      expect(api.actOnEmailTask).toHaveBeenCalledWith("t1", "end")
    })

    it("shows the number bought and the code that came, each with Copy, and types neither", async () => {
      api.loadEmailTask.mockResolvedValue(task({ number: { id: "n1", digits: "4915112345678", status: "waiting", code: "" } }))
      await draw(browser())
      expect(strip()?.textContent).toContain("4915112345678".slice(-3))
      expect(button("Copy the number")).toBeDefined()
      expect(button("Copy the code")).toBeUndefined()
      api.loadEmailTask.mockResolvedValue(task({ number: { id: "n1", digits: "4915112345678", status: "got_code", code: "482913" } }))
      await act(async () => new Promise((done) => setTimeout(done, 2_200)))
      expect(strip()?.textContent).toContain("482913")
      expect(button("Copy the code")).toBeDefined()
      expect(api.typeCodeHere).not.toHaveBeenCalled()
      // One cancelled with no code is of no use, so a new one is offered.
      api.loadEmailTask.mockResolvedValue(task({ number: { id: "n1", digits: "4915112345678", status: "cancelled", code: "" } }))
      await act(async () => new Promise((done) => setTimeout(done, 2_200)))
      expect(button("Phone number")).toBeDefined()
    })

    it("spins New account until its window opens", async () => {
      let answer = (_page: object) => {}
      accountsApi.loadRedditAccounts.mockReturnValue(new Promise((resolve) => (answer = resolve)))
      emailsApi.loadEmailsPage.mockResolvedValue(page())
      api.loadEmailTask.mockResolvedValue(task({ state: "joining", network: "reddit", hasPassword: false, email: { id: "e5", address: "new.one@gmail.com" } }))
      await draw(browser())
      await click("New account")
      expect(button("New account")?.querySelector(".animate-spin")).not.toBeNull()
      await act(async () => answer({ accounts: [], voices: [], ruleNotes: {}, freePhones: { reddit: [] }, freeProfiles: { reddit: [] } }))
      expect(strip()?.querySelector(".animate-spin")).toBeNull()
      expect(document.querySelector("[role=dialog]")).not.toBeNull()
    })

    it("shows the address it read with Save, then asks which network", async () => {
      api.loadEmailTask.mockResolvedValue(task({ state: "found", foundAddress: "new.one@gmail.com" }))
      await draw(browser())
      expect(words()).toContain("Signed in as new.one@gmail.com. Save keeps it.")
      api.loadEmailTask.mockResolvedValue(task({ state: "network", network: "youtube", hasPassword: false, email: { id: "e5", address: "new.one@gmail.com" } }))
      await click("Save")
      expect(api.actOnEmailTask).toHaveBeenCalledWith("t1", "save")
      expect(words()).toContain("Which network is it for?")
      const offered = Array.from(document.querySelectorAll("section button")).map((one) => one.textContent?.trim())
      expect(offered).toEqual(["Done", "YouTube", "Reddit", "X", "Medium", "LinkedIn"])
      await click("Reddit")
      expect(api.openNetworkSignUp).toHaveBeenCalledWith("t1", "reddit")
    })

    it("opens New account with the network, profile and email filled in, and is done once it is added", async () => {
      accountsApi.loadRedditAccounts.mockResolvedValue({
        accounts: [], voices: [], ruleNotes: {}, freePhones: { reddit: [] }, freeProfiles: { reddit: [{ id: "f1", name: "Main", proxy: { id: "x1", name: "DE-1" } }] },
      })
      emailsApi.loadEmailsPage.mockResolvedValue(page())
      api.loadEmailTask.mockResolvedValue(task({ state: "joining", network: "reddit", hasPassword: false, email: { id: "e5", address: "new.one@gmail.com" } }))
      await draw(browser())
      await click("New account")
      expect((document.querySelector("#add-account-email") as HTMLInputElement).value).toBe("new.one@gmail.com")
      expect(document.querySelector("#add-account-runs-on")?.textContent).toContain("Main")
      const dialog = document.querySelector("[role=dialog]") as HTMLElement
      await act(async () => (dialog.querySelector("button[type=submit]") as HTMLElement).click())
      expect(accountsApi.addRedditAccount).toHaveBeenCalledWith(expect.objectContaining({ platform: "reddit", profileId: "f1", phoneId: null, email: "new.one@gmail.com" }))
      expect(api.actOnEmailTask).toHaveBeenCalledWith("t1", "end")
    })

    it("keeps the old password until Save it, and reads the recovery before its Save", async () => {
      api.loadEmailTask.mockResolvedValue(task({ kind: "password", email: { id: "e1", address: "sam@gmail.com" } }))
      await draw(browser())
      expect(words()).toContain("The old one stays until Save it.")
      // The read after it still brings the old one, as one already on its way can.
      await click("Save it")
      expect(api.actOnEmailTask).toHaveBeenCalledWith("t1", "save")
      expect(strip()?.textContent).toContain("The new password is saved on sam@gmail.com.")
      expect(Array.from(strip()!.querySelectorAll("button")).map((one) => one.textContent)).not.toContain("Stop")
      api.loadEmailTask.mockResolvedValue(null)
      await click("Done")
    })

    it("reads the recovery before its Save, then names what was saved until Done", async () => {
      const recovery = { kind: "recovery" as const, hasPassword: false, email: { id: "e1", address: "sam@gmail.com" } }
      api.loadEmailTask.mockResolvedValue(task({ ...recovery, state: "found", foundAddress: "back@up.com", foundPhone: "+4915112345678" }))
      await draw(browser())
      api.loadEmailTask.mockResolvedValue(null)
      await click("Save")
      expect(strip()?.textContent).toContain("The recovery email back@up.com and recovery phone +4915112345678 are saved on sam@gmail.com.")
      await click("Done")
      expect(strip()).toBeNull()
    })

    it("offers no Save for a recovery nobody read yet", async () => {
      api.loadEmailTask.mockResolvedValue(task({ kind: "recovery", hasPassword: false, email: { id: "e1", address: "sam@gmail.com" } }))
      await draw(browser())
      expect(button("Save")).toBeUndefined()
      await click("Read them")
      expect(api.actOnEmailTask).toHaveBeenCalledWith("t1", "look")
    })

    it("types the code from the header and says when there is none", async () => {
      api.typeCodeHere.mockRejectedValueOnce(new Error("No code in the last 15 minutes."))
      await draw(browser())
      await click("Type the code")
      expect(api.typeCodeHere).toHaveBeenCalledWith("f1")
      expect(toasts.errors).toEqual(["No code in the last 15 minutes."])
    })
  })

  describe("Profiles", () => {
    it("lists only the profiles with no email", async () => {
      await draw(<ProfilesSection initial={PROFILES} emails={[email()]} unfinished={[]} search={{ section: "profiles", profileEmail: "none" }} reach={null} frame={frame} />)
      const rows = Array.from(container.querySelectorAll("tbody tr"))
      expect(rows).toHaveLength(1)
      expect(rows[0].textContent).toContain("Spare")
    })

    it("lists a profile's mailboxes, or says there is none", async () => {
      await draw(<ProfilesSection initial={PROFILES} emails={[email()]} unfinished={[]} search={{ section: "profiles", open: "f1" }} reach={null} frame={frame} />)
      expect(container.querySelector("[data-panel=right]")?.textContent).toContain("sam@gmail.com")
      await draw(<ProfilesSection initial={PROFILES} emails={[email()]} unfinished={[]} search={{ section: "profiles", open: "f2" }} reach={null} frame={frame} />)
      expect(container.querySelector("[data-panel=right]")?.textContent).toContain("No email yet")
    })

    it("puts the newest mail first on the right while the browser shows, and only then", async () => {
      api.loadNewestMail.mockResolvedValue({ mailboxes: 1, rows: [row({})], readAt: new Date(), reading: false, error: "" } as never)
      await draw(browser([email()]))
      const right = () => container.querySelector("[data-panel=right]")?.textContent ?? ""
      expect(right()).toContain("Verify your email")
      expect(right().indexOf("Newest mail")).toBeLessThan(right().indexOf("Accounts"))
      await click("Read now")
      expect(api.readMailNow).toHaveBeenCalledWith({ profileId: "f1" })
      await draw(<ProfilesSection initial={PROFILES} emails={[email()]} unfinished={[]} search={{ section: "profiles", open: "f1" }} reach={null} frame={frame} />)
      expect(right()).not.toContain("Newest mail")
    })

    it("links a Newest mail row to its message, and says No mail for an empty mailbox that was read", async () => {
      api.loadNewestMail.mockResolvedValue({ mailboxes: 1, rows: [row({})], readAt: new Date(), reading: false, error: "" } as never)
      await draw(browser([email()]))
      const link = Array.from(container.querySelectorAll("[data-search]")).find((one) => one.textContent?.includes("Verify your email"))
      expect(JSON.parse(link!.getAttribute("data-search")!)).toEqual({ section: "emails", open: "e1", inbox: "e1", message: "k1" })
      api.loadNewestMail.mockResolvedValue({ mailboxes: 1, rows: [], readAt: new Date(), reading: false, error: "" } as never)
      await draw(<ProfilesSection key="again" initial={PROFILES} emails={[email()]} unfinished={[]} search={{ section: "profiles", open: "f1", browser: "f1" }} reach={null} frame={frame} />)
      expect(words()).toContain("No mail")
    })

    it("names a mailbox signed out on this profile only", async () => {
      const list = [email({ signIns: [{ profileId: "f1", signedIn: false }, { profileId: "f2", signedIn: true }] as never, mailboxProfiles: [{ id: "f1", name: "Main" }, { id: "f2", name: "Spare" }] })]
      const on = (open: string) => <ProfilesSection initial={PROFILES} emails={list} unfinished={[]} search={{ section: "profiles", open }} reach={null} frame={frame} />
      await draw(on("f1"))
      expect(container.querySelector("[data-panel=right]")?.textContent).toContain("Signed out")
      await draw(on("f2"))
      expect(container.querySelector("[data-panel=right]")?.textContent).not.toContain("Signed out")
    })

    it("shows a sign-up left unfinished with the time it has, and Show browser", async () => {
      const work = { id: "t1", kind: "sign_up" as const, provider: "gmail" as const, profileId: "f1", emailId: null, createdAt: new Date(Date.now() - 30 * 60_000) }
      const on = (createdAt: Date) => <ProfilesSection initial={PROFILES} emails={[]} unfinished={[{ ...work, createdAt }]} search={{ section: "profiles", open: "f1" }} reach={null} frame={frame} />
      await draw(on(work.createdAt))
      await act(async () => new Promise((done) => setTimeout(done, 20)))
      const hours = Math.floor((EMAIL_TASK_LIFE_MS - 30 * 60_000) / 3_600_000)
      expect(words()).toContain(`A Gmail sign-up is unfinished. Dropped in ${hours} hours.`)
      await click("Show browser")
      expect(lastSearch()({ section: "profiles" })).toMatchObject({ open: "f1", browser: "f1" })
      await draw(on(new Date(Date.now() - EMAIL_TASK_LIFE_MS - 1)))
      await act(async () => new Promise((done) => setTimeout(done, 1_100)))
      expect(words()).not.toContain("is unfinished")
    })

    it("opens an account on the Projects dashboard from its line", async () => {
      const accounts = [{ id: "a1", platform: "reddit", handle: "quiet", blocked: false }] as unknown as ProfileRow["accounts"]
      const one = { ...PROFILES, profiles: [{ ...profile("f1", "Main"), accounts }] }
      await draw(<ProfilesSection initial={one} emails={[]} unfinished={[]} search={{ section: "profiles", open: "f1" }} reach={null} frame={frame} />)
      const link = Array.from(document.querySelectorAll("[data-panel=right] a")).find((a) => a.textContent?.includes("quiet"))
      expect(link?.getAttribute("data-to")).toBe("/admin/projects")
      expect(link?.getAttribute("data-search")).toBe(JSON.stringify({ section: "accounts", open: "a1" }))
    })

    it("goes back to the email its browser was opened from", async () => {
      await draw(<ProfilesSection initial={PROFILES} emails={[email()]} unfinished={[]} search={{ section: "profiles", open: "f1", browser: "f1", fromEmail: "e1" }} reach={null} frame={frame} />)
      await click("Back to the email")
      expect(lastSearch()).toEqual({ section: "emails", open: "e1" })
      // An email deleted since leaves the usual way back.
      await draw(<ProfilesSection key="gone" initial={PROFILES} emails={[]} unfinished={[]} search={{ section: "profiles", open: "f1", browser: "f1", fromEmail: "e1" }} reach={null} frame={frame} />)
      expect(button("Back to the profiles")).toBeDefined()
    })
  })

  describe("the email's record", () => {
    it("says where it was made, and nothing for an email typed in", async () => {
      await draw(emails(page(email()), { open: "e1" }))
      expect(words()).toContain("Made on proxy")
      const readIn = Array.from(container.querySelectorAll("[data-search]")).map((one) => one.getAttribute("data-search"))
      expect(readIn).toContain(JSON.stringify({ section: "profiles", open: "f1" }))
      expect(words()).toContain("Reads Gmail")
      expect(words()).toContain("DE-1, 91.2.3.4")
      expect(words()).not.toContain("DE-1 (Germany)")
      await draw(emails(page(email({ id: "e2", made: null })), { open: "e2" }))
      expect(words()).not.toContain("Made on proxy")
    })

    it("warns about another proxy and the provider's own warning", async () => {
      await draw(emails(page(email({ proxyWarnings: [{ accountId: "a1", words: "Made on proxy DE-1. This account goes out through proxy US-4." }], mail: { ...email().mail, warnedAt: new Date() } })), { open: "e1" }))
      await act(async () => document.querySelector<HTMLElement>("[data-slot=record-status]")?.click())
      expect(words()).toContain("Made on proxy DE-1. This account goes out through proxy US-4.")
      expect(words()).toContain("At risk: Google sent a warning about this mailbox")
    })

    it("opens the mailbox in its profile, and says why when it has none", async () => {
      await draw(emails(page(email()), { open: "e1" }))
      await click("Open mailbox")
      expect(api.openMailbox).toHaveBeenCalledWith("e1", undefined)
      expect(lastSearch()).toEqual({ section: "profiles", open: "f1", browser: "f1", fromEmail: "e1" })
      api.openMailbox.mockRejectedValueOnce(new Error("Make or sign in to this mailbox in a browser profile first."))
      await click("Open mailbox")
      expect(toasts.errors).toEqual(["Make or sign in to this mailbox in a browser profile first."])
    })

    it("holds a link that waits with Open, and an account found with New account", async () => {
      const mail = {
        ...email().mail,
        links: [{ id: "l1", network: "medium", sender: "noreply@medium.com", sites: ["medium.com"], words: "Confirm your email", error: "", opening: false, at: new Date() }],
        found: [{ network: "reddit", at: new Date() }],
      }
      await draw(emails(page(email({ mail })), { open: "e1" }))
      expect(words()).toContain("Found in the mailbox")
      expect(words()).toContain("Opens only on medium.com")
      accountsApi.loadRedditAccounts.mockResolvedValue({ accounts: [], voices: [], ruleNotes: {}, freePhones: { reddit: [] }, freeProfiles: { reddit: [] } })
      await click("New account on Reddit")
      expect(document.querySelector("[role=dialog]")).not.toBeNull()
      expect(accountsApi.loadRedditAccounts).toHaveBeenCalledTimes(1)
      await click("Open the link in Confirm your email")
      expect(api.openConfirmLink).toHaveBeenCalledWith("l1")
    })

    it("reads the mailbox from its card", async () => {
      await draw(emails(page(email()), { open: "e1" }))
      await click("Read now")
      expect(api.readMailNow).toHaveBeenCalledWith({ emailId: "e1" })
    })

    it("asks before it forgets the password, and Copy comes only with the eye", async () => {
      await draw(emails(page(email({ hasPassword: true })), { open: "e1" }))
      await click("PasswordStored")
      expect(button("Copy the password")).toBeUndefined()
      await click("Show the password")
      expect(button("Copy the password")).toBeDefined()
      await click("More for this email")
      await click("Remove the password")
      expect(emailsApi.saveEmail).not.toHaveBeenCalled()
      expect(words()).toContain("Content forgets it, and this can't be undone.")
      await click("Cancel")
      expect(emailsApi.saveEmail).not.toHaveBeenCalled()
      // Cancel goes back to the ⋮, which is still open.
      await click("Remove the password")
      await act(async () => (Array.from(document.querySelectorAll("[role=dialog] button")).filter((one) => one.textContent === "Remove the password").at(-1) as HTMLElement).click())
      expect(emailsApi.saveEmail).toHaveBeenCalledWith("e1", { password: "" })
    })

    it("counts the authenticator's code down with no read a second", async () => {
      emailsApi.loadEmailCode.mockResolvedValue({ code: "123456", secondsLeft: 20 } as never)
      await draw(emails(page(email({ hasAuthenticator: true })), { open: "e1" }))
      expect(button("Copy the code")).toBeDefined()
      await act(async () => new Promise((done) => setTimeout(done, 2_100)))
      expect(words()).toMatch(/1[78]s/)
      expect(emailsApi.loadEmailCode).toHaveBeenCalledTimes(1)
    })

    it("says on the Sign-in card that a new password was left unsaved", async () => {
      const work = { id: "t1", kind: "password" as const, provider: "gmail" as const, profileId: "f2", emailId: "e1", createdAt: new Date() }
      await draw(emails({ ...page(email()), unfinished: [work] }, { open: "e1" }))
      await act(async () => new Promise((done) => setTimeout(done, 20)))
      expect(words()).toContain("A new password is unfinished.")
      await click("Show browser")
      expect(lastSearch()).toEqual({ section: "profiles", open: "f2", browser: "f2", fromEmail: "e1" })
    })
  })

  describe("the Emails list", () => {
    const cells = () => Array.from(container.querySelectorAll("[data-panel=middle] tbody tr")).map((one) => one.textContent ?? "")

    it("says why New mail has no count", async () => {
      const mail = email().mail
      await draw(
        emails(
          page(
            email({ mail: { ...mail, error: "Signed out of the mailbox." } }),
            email({ id: "e2", address: "bo@mail.example", webInbox: null }),
            email({ id: "e3", address: "cy@gmail.com", mail: { ...mail, error: "Old trouble.", reading: true } })
          )
        )
      )
      expect(cells().find((one) => one.includes("sam@"))).toContain("Read failed")
      expect(cells().find((one) => one.includes("bo@"))).toContain("Can't be read")
      expect(cells().find((one) => one.includes("cy@"))).not.toContain("Read failed")
    })

    it("names both ways to add an email when there is none", async () => {
      await draw(emails(page()))
      expect(words()).toContain("pick Make an email there to make one in a browser profile")
    })

    it("names each profile in Open mailbox when there is more than one, even with one name twice", async () => {
      await draw(emails(page(email({ mailboxProfiles: [{ id: "f1", name: "Main" }, { id: "f2", name: "Main" }] }))))
      const line = container.querySelector("[data-panel=middle] tbody tr") as HTMLElement
      await act(async () => line.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, clientX: 5, clientY: 5 })))
      expect(button("Open mailbox")).toBeUndefined()
      expect(button("Open mailbox in Main, where it was made")).toBeDefined()
      await click("Open mailbox in Main (2)")
      expect(api.openMailbox).toHaveBeenCalledWith("e1", "f2")
    })
  })

  describe("on other dashboards", () => {
    it("lists the mail waiting in its Overview widget, and a click opens its inbox", async () => {
      api.loadMailWaiting.mockResolvedValue([
        { id: "e1", address: "sam@gmail.com", kind: "ban", network: "reddit", words: "Your account has been suspended", at: new Date() },
      ])
      const data = { emails: page(email()), profiles: PROFILES } as unknown as AntiDetectData
      await draw(<AntiDetectOverview data={data} reach={null} projectId="" layout={{ top: { columns: 1, spots: ["mail-waiting"] }, bottom: { columns: 0, spots: [] } }} onChange={() => {}} onNewRack={() => {}} />)
      expect(words()).toContain("Reddit: Your account has been suspended")
      await act(async () => Array.from(document.querySelectorAll("button")).find((one) => one.textContent?.includes("sam@gmail.com"))?.click())
      expect(lastSearch()).toMatchObject({ section: "emails", open: "e1", inbox: "e1" })
    })

    it("reads Mail waiting again by itself, and keeps the last list when a read fails", async () => {
      vi.useFakeTimers()
      try {
        const waiting = (words: string) => [{ id: "e1", address: "sam@gmail.com", kind: "code", network: "reddit", words, at: new Date() }]
        api.loadMailWaiting.mockResolvedValue([])
        const data = { emails: page(email()), profiles: PROFILES } as unknown as AntiDetectData
        await draw(<AntiDetectOverview data={data} reach={null} projectId="" layout={{ top: { columns: 1, spots: ["mail-waiting"] }, bottom: { columns: 0, spots: [] } }} onChange={() => {}} onNewRack={() => {}} />)
        api.loadMailWaiting.mockResolvedValue(waiting("482913"))
        await act(async () => vi.advanceTimersByTimeAsync(30_000))
        expect(words()).toContain("Reddit: 482913")
        api.loadMailWaiting.mockRejectedValue(new Error("No answer."))
        await act(async () => vi.advanceTimersByTimeAsync(30_000))
        expect(words()).not.toContain("No answer.")
        expect(words()).toContain("Reddit: 482913")
      } finally {
        vi.useRealTimers()
      }
    })

    it("counts the emailed code down and takes it away at 15 minutes", async () => {
      vi.useFakeTimers()
      try {
        api.loadAccountCode.mockResolvedValue({ code: "482913", at: new Date(Date.now() - 3 * 60_000), address: "sam@gmail.com" })
        await draw(<EmailedCodeCard accountId="a1" />)
        await act(async () => vi.advanceTimersByTimeAsync(100))
        expect(words()).toContain("Shows for 12 more minutes")
        await act(async () => vi.advanceTimersByTimeAsync(11 * 60_000))
        expect(words()).toContain("Shows for 1 more minute")
        await act(async () => vi.advanceTimersByTimeAsync(61_000))
        expect(words()).not.toContain("482913")
      } finally {
        vi.useRealTimers()
      }
    })

    it("shows an account's emailed code with Copy, and nothing when there is none", async () => {
      api.loadAccountCode.mockResolvedValue({ code: "482913", at: new Date(), address: "sam@gmail.com" })
      await draw(<EmailedCodeCard accountId="a1" />)
      expect(words()).toContain("482913")
      expect(button("Copy the code")).toBeDefined()
      api.loadAccountCode.mockResolvedValue(null)
      await draw(<EmailedCodeCard key="other" accountId="a2" />)
      expect(words()).not.toContain("Emailed code")
    })

    it("says YouTube needs a Google account in the picker, and says it for no other network", async () => {
      emailsApi.loadEmailsPage.mockResolvedValue(page(email()))
      await draw(<EmailPickField id="pick" value="" onChange={() => {}} platform="youtube" />)
      expect(words()).toContain("YouTube needs a Google account")
      await draw(<EmailPickField id="pick" value="" onChange={() => {}} platform="reddit" />)
      expect(words()).not.toContain("needs a Google account")
    })
  })

  describe("the inbox", () => {
    it("takes the list's place with the record still on the right, and the back arrow brings the list back", async () => {
      await draw(emails(page(email()), { open: "e1", inbox: "e1" }))
      const middle = container.querySelector("[data-panel=middle]")!
      expect(middle.textContent).toContain("Verify your email")
      expect(middle.textContent).toContain("Today")
      expect(container.querySelector("[data-panel=right]")?.textContent).toContain("Made on proxy")
      // Read a moment ago, so opening it does not read it again.
      expect(api.readMailNow).not.toHaveBeenCalled()
      await click("Back to the emails")
      expect(lastSearch()({ open: "e1", inbox: "e1" })).toEqual({ open: "e1" })
    })

    it("reads the mailbox as it opens when the last read is old", async () => {
      api.loadInbox.mockResolvedValue(inbox({ readAt: new Date(Date.now() - 3_600_000) }))
      await draw(emails(page(email()), { open: "e1", inbox: "e1" }))
      expect(api.readMailNow).toHaveBeenCalledWith({ emailId: "e1" })
    })

    it("says a read waits when the browser program is not running", async () => {
      api.loadInbox.mockResolvedValue(inbox({ reading: true, programRunning: false }))
      await draw(emails(page(email()), { open: "e1", inbox: "e1" }))
      expect(words()).toContain("The read waits: the browser program is not running.")
    })

    it("asks for a profile first when the mailbox is in none", async () => {
      api.loadInbox.mockResolvedValue(inbox({ profile: null, readAt: null, rows: [] }))
      await draw(emails(page(email({ mailboxProfiles: [] })), { open: "e1", inbox: "e1" }))
      expect(words()).toContain("Make or sign in to this mailbox in a browser profile first.")
      expect(api.readMailNow).not.toHaveBeenCalled()
    })

    // A wide window. The shell's table listens for the phone width, so the answer takes listeners too.
    const wideWindow = ((query: string) => ({ matches: !query.startsWith("not all"), addEventListener: () => undefined, removeEventListener: () => undefined })) as never

    it("shows an open message as text, never as the sender's own page", async () => {
      api.openMessage.mockResolvedValue({ senderName: "Reddit", senderAddress: "noreply@redditmail.com", subject: "Verify your email", text: "Hello <img src=x>", links: 0 })
      await draw(emails(page(email()), { open: "e1", inbox: "e1" }))
      const line = container.querySelector("[data-panel=middle] tbody tr:not([data-slot=table-group-row])") as HTMLElement
      window.matchMedia ??= wideWindow
      await act(async () => line.click())
      await act(async () => new Promise((done) => setTimeout(done, 300)))
      expect(api.openMessage).toHaveBeenCalledWith("e1", "k1", "", expect.anything())
      expect(words()).toContain("Hello <img src=x>")
      expect(container.querySelector("article img")).toBeNull()
      await click("Back to the inbox")
      expect(words()).toContain("Press the button")
    })

    const firstRow = () => container.querySelector("[data-panel=middle] tbody tr:not([data-slot=table-group-row])") as HTMLElement
    const unread = () => firstRow().querySelector("[aria-label=Unread]") !== null
    const openFirst = async () => {
      window.matchMedia ??= wideWindow
      await act(async () => firstRow().click())
      await act(async () => new Promise((done) => setTimeout(done, 300)))
    }
    const escape = () => act(async () => void window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true })))

    it("takes the blue dot off once a message opened, marks its row, and Escape goes back", async () => {
      api.openMessage.mockResolvedValue({ senderName: "Reddit", senderAddress: "noreply@redditmail.com", subject: "Verify your email", text: "Hello", links: 0 })
      await draw(emails(page(email()), { open: "e1", inbox: "e1" }))
      expect(unread()).toBe(true)
      await openFirst()
      expect(words()).toContain("Hello")
      await escape()
      expect(unread()).toBe(false)
      expect(firstRow().getAttribute("aria-current")).toBe("true")
    })

    it("keeps the dot when the message did not open", async () => {
      await draw(emails(page(email()), { open: "e1", inbox: "e1" }))
      let fail = (_error: Error) => {}
      api.openMessage.mockReturnValue(new Promise((_resolve, reject) => (fail = reject)))
      await openFirst()
      expect(words()).toContain("Opening the message in Main. The browser opens first when it is shut, which takes a minute or two.")
      await act(async () => fail(new Error("The browser did not answer.")))
      expect(words()).toContain("The browser did not answer.")
      await escape()
      expect(unread()).toBe(true)
    })

    it("opens the message the address names, and going back takes it out of the address", async () => {
      api.openMessage.mockResolvedValue({ senderName: "Reddit", senderAddress: "noreply@redditmail.com", subject: "Verify your email", text: "Hello", links: 0 })
      await draw(emails(page(email()), { open: "e1", inbox: "e1", message: "k1" }))
      expect(api.openMessage).toHaveBeenCalledWith("e1", "k1", "", expect.anything())
      await click("Back to the inbox")
      expect(lastSearch()({ open: "e1", inbox: "e1", message: "k1" })).toEqual({ open: "e1", inbox: "e1" })
    })

    it("searches on Enter, shows only what was found, and clearing goes back to the newest mail", async () => {
      api.searchMailbox.mockResolvedValue([row({ key: "k7", subject: "An old receipt" })])
      await draw(emails(page(email()), { open: "e1", inbox: "e1" }))
      const box = document.querySelector("input[name=mailbox-search]") as HTMLInputElement
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!
      const type = (value: string) =>
        act(async () => {
          set.call(box, value)
          box.dispatchEvent(new Event("input", { bubbles: true }))
        })
      await type("receipt")
      expect(api.searchMailbox).not.toHaveBeenCalled()
      expect(words()).toContain('Press Enter to search for "receipt"')
      await act(async () => box.form!.requestSubmit())
      expect(words()).not.toContain("Press Enter to search")
      expect(api.searchMailbox).toHaveBeenCalledWith("e1", "receipt", expect.anything())
      const middle = container.querySelector("[data-panel=middle]")!
      expect(middle.textContent).toContain("An old receipt")
      expect(middle.textContent).not.toContain("Verify your email")
      // Read now runs the search again: the newest mail is not what is on the screen.
      await click("Read now")
      expect(api.searchMailbox).toHaveBeenCalledTimes(2)
      expect(api.readMailNow).not.toHaveBeenCalled()
      await type("")
      expect(middle.textContent).toContain("Verify your email")
    })
  })
})
