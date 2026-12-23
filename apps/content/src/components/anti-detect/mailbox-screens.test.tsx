// @vitest-environment jsdom

import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { EmailsPage, EmailView } from "@/lib/api/account-emails"
import type { ProfileRow, ProfilesPage } from "@/lib/api/browser/profiles"
import type { EmailTaskView, InboxRow, MailboxInbox } from "@/lib/api/mailboxes"

const navigation = vi.hoisted(() => ({ navigate: vi.fn(), invalidate: vi.fn(async () => {}) }))
vi.mock("@tanstack/react-router", () => ({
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
const emailsApi = vi.hoisted(() => ({ changeEmailFolderOrLabel: vi.fn(), loadEmailsPage: vi.fn(), loadEmailCode: vi.fn(async () => null), loadEmailHistory: vi.fn(async () => []) }))
vi.mock("@/lib/api/account-emails", () => ({ ...emailsApi, getEmailsErrorMessage: () => "failed" }))
const accountsApi = vi.hoisted(() => ({ loadRedditAccounts: vi.fn(), addRedditAccount: vi.fn(async () => ({ id: "a9" })) }))
vi.mock("@/lib/api/social/reddit-accounts", () => ({ ...accountsApi, getRedditAccountsErrorMessage: () => "failed" }))
vi.mock("@/lib/api/social/projects", () => ({ putAccountInProject: vi.fn() }))
vi.mock("@/lib/api/phone-numbers", () => ({ quoteNumber: vi.fn(() => new Promise(() => {})), getNumbersErrorMessage: () => "failed" }))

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
import { EmailsSection } from "@/components/anti-detect/emails-section"
import { ProfilesSection } from "@/components/anti-detect/profiles-section"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { EmailPickField } from "@/components/social/accounts/email-pick-field"
import { EmailedCodeCard } from "@/components/social/accounts/emailed-code-card"
import { TooltipProvider } from "@/components/ui/tooltip"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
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
const page = (...emails: EmailView[]): EmailsPage => ({ folders: [], labels: [], emails })

function profile(id: string, name: string): ProfileRow {
  return {
    id, name, notes: "", tags: [], folderId: null, labelId: null, proxy: null, accounts: [], browser: "open", closing: false, checking: false, siteChecking: false,
    backingUp: false, waitingForProgram: false, onOldProxy: false, lastRanAt: null, lastCountry: "", lastCity: "", identity: null, siteCheck: null, siteCheckedAt: null,
  } as unknown as ProfileRow
}
const PROFILES = { profiles: [profile("f1", "Main"), profile("f2", "Spare")], folders: [], labels: [], proxies: [] } as unknown as ProfilesPage

const task = (patch: Partial<EmailTaskView>): EmailTaskView => ({
  id: "t1", kind: "sign_up", state: "open", provider: "gmail", network: "", email: null, hasPassword: true, proxy: { name: "DE-1", country: "DE" }, notes: [],
  foundAddress: "", foundPhone: "", numberId: null, working: false, error: "", createdAt: new Date(), ...patch,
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
  const emails = (data: EmailsPage, search = {}) => <EmailsSection initial={data} profiles={PROFILES.profiles} search={{ section: "emails", ...search }} projectId="" frame={frame} />
  const browser = (list: EmailView[] = []) => <ProfilesSection initial={PROFILES} emails={list} search={{ section: "profiles", open: "f1", browser: "f1" }} reach={null} frame={frame} />
  const lastSearch = () => navigation.navigate.mock.calls.at(-1)![0].search

  describe("Make an email", () => {
    const check = { profileId: "f1", proxy: { name: "DE-1", country: "DE", ip: "91.2.3.4", grade: "good" }, refusal: null, notes: [], offCountry: [] }

    async function openFor(answer: object) {
      api.checkProfile.mockResolvedValue({ ...check, ...answer })
      await draw(<ProfilesSection initial={PROFILES} emails={[]} search={{ section: "profiles", open: "f1" }} reach={null} frame={frame} />)
      await click("New email")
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
      await click("Restart the browser")
      expect(profilesApi.profileJob).toHaveBeenCalledWith("f1", "restart")
      expect(words()).toContain("The browser is restarting.")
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

    it("opens Add account with the network, profile and email filled in, and is done once it is added", async () => {
      accountsApi.loadRedditAccounts.mockResolvedValue({
        accounts: [], voices: [], ruleNotes: {}, freePhones: { reddit: [] }, freeProfiles: { reddit: [{ id: "f1", name: "Main", proxy: { id: "x1", name: "DE-1" } }] },
      })
      emailsApi.loadEmailsPage.mockResolvedValue(page())
      api.loadEmailTask.mockResolvedValue(task({ state: "joining", network: "reddit", hasPassword: false, email: { id: "e5", address: "new.one@gmail.com" } }))
      await draw(browser())
      await click("Add account")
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
      await click("Save it")
      expect(api.actOnEmailTask).toHaveBeenCalledWith("t1", "save")
      api.loadEmailTask.mockResolvedValue(task({ kind: "recovery", hasPassword: false, email: { id: "e1", address: "sam@gmail.com" } }))
      await click("Stop")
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
      await draw(<ProfilesSection initial={PROFILES} emails={[email()]} search={{ section: "profiles", profileEmail: "none" }} reach={null} frame={frame} />)
      const rows = Array.from(container.querySelectorAll("tbody tr"))
      expect(rows).toHaveLength(1)
      expect(rows[0].textContent).toContain("Spare")
    })

    it("lists a profile's mailboxes, or says there is none", async () => {
      await draw(<ProfilesSection initial={PROFILES} emails={[email()]} search={{ section: "profiles", open: "f1" }} reach={null} frame={frame} />)
      expect(container.querySelector("[data-panel=right]")?.textContent).toContain("sam@gmail.com")
      await draw(<ProfilesSection initial={PROFILES} emails={[email()]} search={{ section: "profiles", open: "f2" }} reach={null} frame={frame} />)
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
      await draw(<ProfilesSection initial={PROFILES} emails={[email()]} search={{ section: "profiles", open: "f1" }} reach={null} frame={frame} />)
      expect(right()).not.toContain("Newest mail")
    })
  })

  describe("the email's record", () => {
    it("says where it was made, and nothing for an email typed in", async () => {
      await draw(emails(page(email()), { open: "e1" }))
      expect(words()).toContain("Made on")
      expect(words()).toContain("DE-1 (Germany), 91.2.3.4")
      await draw(emails(page(email({ id: "e2", made: null })), { open: "e2" }))
      expect(words()).not.toContain("Made on")
    })

    it("warns about another proxy and the provider's own warning", async () => {
      await draw(emails(page(email({ proxyWarnings: [{ accountId: "a1", words: "Made on proxy DE-1. This account goes out through proxy US-4." }], mail: { ...email().mail, warnedAt: new Date() } })), { open: "e1" }))
      expect(words()).toContain("Made on proxy DE-1. This account goes out through proxy US-4.")
      expect(words()).toContain("At risk: Google sent a warning about this mailbox")
    })

    it("opens the mailbox in its profile, and says why when it has none", async () => {
      await draw(emails(page(email()), { open: "e1" }))
      await click("Open mailbox")
      expect(api.openMailbox).toHaveBeenCalledWith("e1", undefined)
      expect(lastSearch()).toEqual({ section: "profiles", open: "f1", browser: "f1" })
      api.openMailbox.mockRejectedValueOnce(new Error("Make or sign in to this mailbox in a browser profile first."))
      await click("Open mailbox")
      expect(toasts.errors).toEqual(["Make or sign in to this mailbox in a browser profile first."])
    })

    it("holds a link that waits with Open, and an account found with Add account", async () => {
      const mail = {
        ...email().mail,
        links: [{ id: "l1", network: "medium", sender: "noreply@medium.com", words: "Confirm your email", error: "", opening: false, at: new Date() }],
        found: [{ network: "reddit", at: new Date() }],
      }
      await draw(emails(page(email({ mail })), { open: "e1" }))
      expect(words()).toContain("Found in the mailbox")
      expect(button("Add account on Reddit")).toBeDefined()
      await click("Open the link in Confirm your email")
      expect(api.openConfirmLink).toHaveBeenCalledWith("l1")
    })
  })

  describe("on other dashboards", () => {
    it("lists the mail waiting in its Overview widget, and a click opens the email", async () => {
      api.loadMailWaiting.mockResolvedValue([
        { id: "e1", address: "sam@gmail.com", kind: "ban", network: "reddit", words: "Your account has been suspended", at: new Date() },
      ])
      const data = { emails: page(email()), profiles: PROFILES } as unknown as AntiDetectData
      await draw(<AntiDetectOverview data={data} reach={null} projectId="" layout={{ top: { columns: 1, spots: ["mail-waiting"] }, bottom: { columns: 0, spots: [] } }} onChange={() => {}} />)
      expect(words()).toContain("Reddit: Your account has been suspended")
      await act(async () => Array.from(document.querySelectorAll("button")).find((one) => one.textContent?.includes("sam@gmail.com"))?.click())
      expect(navigation.navigate).toHaveBeenCalled()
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
      expect(container.querySelector("[data-panel=right]")?.textContent).toContain("Made on")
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

    it("shows an open message as text, never as the sender's own page", async () => {
      api.openMessage.mockResolvedValue({ senderName: "Reddit", senderAddress: "noreply@redditmail.com", subject: "Verify your email", text: "Hello <img src=x>", links: 0 })
      await draw(emails(page(email()), { open: "e1", inbox: "e1" }))
      const line = container.querySelector("[data-panel=middle] tbody tr:not([data-slot=table-group-row])") as HTMLElement
      window.matchMedia ??= (() => ({ matches: true })) as never
      await act(async () => line.click())
      await act(async () => new Promise((done) => setTimeout(done, 300)))
      expect(api.openMessage).toHaveBeenCalledWith("e1", "k1", "", expect.anything())
      expect(words()).toContain("Hello <img src=x>")
      expect(container.querySelector("article img")).toBeNull()
      await click("Back to the inbox")
      expect(words()).toContain("Press the button")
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
      await act(async () => box.form!.requestSubmit())
      expect(api.searchMailbox).toHaveBeenCalledWith("e1", "receipt", expect.anything())
      const middle = container.querySelector("[data-panel=middle]")!
      expect(middle.textContent).toContain("An old receipt")
      expect(middle.textContent).not.toContain("Verify your email")
      await type("")
      expect(middle.textContent).toContain("Verify your email")
    })
  })
})
