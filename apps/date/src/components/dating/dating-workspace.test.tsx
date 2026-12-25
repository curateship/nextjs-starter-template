// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const api = vi.hoisted(() => ({
  sendFromPhone: vi.fn(),
  undoSend: vi.fn(),
  loadDeadMatches: vi.fn(),
  clearDeadMatchesNow: vi.fn(),
  loadDatingMatch: vi.fn(),
  searchEveryMessage: vi.fn(),
  sendDraftsNow: vi.fn(),
  loadForgottenToo: vi.fn(),
  forgetLead: vi.fn(),
  saveDatePlan: vi.fn(),
  loadDatingDashboard: vi.fn(),
  navigate: vi.fn(),
}))
/** What the dashboard hands its list and the open lead, which are drawn as nothing but the Send lines they are given. */
const drawn = vi.hoisted(() => ({ list: null as unknown, panel: null as unknown }))

vi.mock("@tanstack/react-router", async (original) => ({ ...(await original<object>()), useNavigate: () => api.navigate }))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: vi.fn(), dismissErrorToast: vi.fn() }))
vi.mock("@/lib/api/dating/chats", () => ({ loadDeadMatches: api.loadDeadMatches, clearDeadMatchesNow: api.clearDeadMatchesNow, saveDatePlan: api.saveDatePlan }))
vi.mock("@/lib/api/dating/apps", () => ({}))
vi.mock("@/lib/api/dating/dashboard", () => ({
  loadDatingDashboard: api.loadDatingDashboard,
  loadDatingMatch: api.loadDatingMatch,
  markDatingMatchSeen: async () => {},
  sendFromPhone: api.sendFromPhone,
  undoSend: api.undoSend,
}))
vi.mock("@/lib/api/dating/leads", () => ({ searchEveryMessage: api.searchEveryMessage, sendDraftsNow: api.sendDraftsNow, loadForgottenToo: api.loadForgottenToo, forgetLead: api.forgetLead }))
vi.mock("@/lib/api/dating/moves", () => ({}))
vi.mock("@/lib/api/dating/own-profile", () => ({}))
vi.mock("@/lib/api/dating/page", () => ({ loadDatingWidgets: () => new Promise(() => {}), saveDatingWidgetLayout: vi.fn() }))
vi.mock("@/lib/api/dating/phone", () => ({}))
vi.mock("@/components/shared/three-panels", () => ({
  ThreePanels: ({ middle, right, children }: { middle: { content: React.ReactNode }; right?: { content: React.ReactNode }; children: React.ReactNode }) => (
    <>
      {middle.content}
      {right?.content}
      {children}
    </>
  ),
  MiddleHeading: () => null,
  PanelReopenButton: () => null,
  useShowLeftPanel: () => null,
  middleGutterClassName: "",
}))
vi.mock("@/components/dating/apps", () => ({ AddAppDialog: () => null, AppTabs: () => null, AppTabsRow: () => null }))
vi.mock("@/components/dating/dating-overview", () => ({ DatingOverview: () => null }))
vi.mock("@/components/dating/phone-panel", () => ({ PhonePanel: () => null }))
vi.mock("@/components/dating/my-profile-panel", () => ({ MyProfilePanel: () => null }))
vi.mock("@/components/dating/lead-list", () => ({
  LeadList: (props: { sending: React.ReactNode }) => {
    drawn.list = props
    return <div data-list>{props.sending}</div>
  },
}))
vi.mock("@/components/dating/lead-panel", () => ({
  LeadPanel: (props: { sending: React.ReactNode }) => {
    drawn.panel = props
    return <div data-panel>{props.sending}</div>
  },
}))

import { DatingWorkspace } from "@/components/dating/dating-workspace"
import { drawnLead, drawnMatch } from "@/components/dating/fixtures/drawn"
import type { LeadList } from "@/components/dating/lead-list"
import type { LeadPanel } from "@/components/dating/lead-panel"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { DatingDashboard } from "@/lib/api/dating/dashboard"
import type { LeadListItem } from "@/lib/dating/leads"
import { readUnsent, readUnsentPhoto } from "@/lib/dating/unsent-words"
import { showErrorToast } from "@/lib/toast/error-toast"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

/**
 * What the Dating dashboard itself decides (task "features/13"): which Send
 * each Undo takes back, which chats Unmatch dead chats names, and what shows
 * while the server is still answering.
 */

const lead = (id: string, name: string, over: Partial<LeadListItem> = {}) =>
  drawnLead({ id, matchId: id, name, waiting: "draft", places: [{ matchId: id, chatId: null, app: "tinder", at: new Date("2099-01-01"), open: true }], ...over })
const leads = [lead("vera", "Vera"), lead("noor", "Noor"), lead("ana", "Ana"), lead("sam", "Sam", { sample: true })]
const dashboard = {
  siteId: "site",
  apps: [],
  chatApps: [],
  chatAppOrder: [],
  reads: [],
  phones: [],
  strangers: [],
  usualPlaces: [],
  daysOff: [],
  leads,
  own: null,
} as unknown as DatingDashboard

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>

const show = (search: React.ComponentProps<typeof DatingWorkspace>["search"], initial = dashboard) =>
  act(async () =>
    root.render(
      <TooltipProvider>
        <DatingWorkspace initial={initial} views={[]} initialPage={{ error: "" }} search={search} />
      </TooltipProvider>
    )
  )

beforeEach(async () => {
  vi.clearAllMocks()
  api.loadDatingDashboard.mockResolvedValue(dashboard)
  api.loadDatingMatch.mockImplementation(async (id: string) => drawnMatch({ id, theirName: leads.find((item) => item.id === id)!.name }))
  api.sendFromPhone.mockImplementation(async (id: string) => ({ batchId: `batch-${id}`, sendAt: new Date(Date.now() + 10_000) }))
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
  window.sessionStorage.clear()
})

const list = () => drawn.list as React.ComponentProps<typeof LeadList>
const panel = () => drawn.panel as React.ComponentProps<typeof LeadPanel>
const lines = (part: "list" | "panel") => [...host.querySelectorAll(`[data-${part}] > div`)].map((line) => (line.textContent ?? "").replace(/in \d+/, "in N"))
const dialog = () => (document.querySelector("[role=dialog], [role=alertdialog]")?.textContent ?? "").replace(/\s+/g, " ")
const buttonIn = (part: ParentNode, words: string) => [...part.querySelectorAll("button")].find((item) => item.textContent?.trim() === words)
const click = (button: HTMLButtonElement | undefined) => act(async () => button!.click())
const escape = () => act(async () => void document.querySelector("[role=dialog]")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })))
/** Opens a lead and waits for their chat. */
const openLead = (id: string) => show({ open: id })
const send = (words: string) => act(async () => void (await panel().actions.send(words, { at: null, english: "", photo: null })))

describe("Undo for each Send (part 14)", () => {
  it("keeps two Sends' Undos side by side, each taking back its own", async () => {
    await openLead("vera")
    await send("Hi Vera")
    await openLead("noor")
    await send("Hi Noor")
    // On a lead she just wrote to, that one's Undo is in the chat itself.
    expect(lines("panel")).toEqual(["Sending to Vera in NUndo"])
    await openLead("ana")
    expect(lines("panel")).toEqual(["Sending to Vera in NUndo", "Sending to Noor in NUndo"])

    api.undoSend.mockResolvedValueOnce([{ matchId: "vera", text: "Hi Vera", photo: "QUJD" }])
    await click(buttonIn(host.querySelector("[data-panel] > div")!, "Undo"))
    expect(api.undoSend).toHaveBeenCalledWith("batch-vera", "vera")
    expect(lines("panel")).toEqual(["Sending to Noor in NUndo"])
    // Both the words and the photo are back in her box (part 2).
    expect(readUnsent("vera", null)).toBe("Hi Vera")
    expect(readUnsentPhoto("vera", null)?.base64).toBe("QUJD")
  })

  it("keeps Send drafts as one line under the list, beside a Send to one lead", async () => {
    await openLead("vera")
    await send("Hi Vera")
    await openLead("ana")
    api.sendDraftsNow.mockResolvedValueOnce({ batchId: "batch-all", sent: ["vera", "noor"], left: 0, skipped: 0, words: "" })
    await act(async () => list().onSendDrafts([{ ...leads[0], draft: "Hey", draftApp: "whatsapp" }, { ...leads[1], draft: "Hi", draftApp: "tinder" }]))
    // Where each goes, which is the chat it answers and not the app they are from (part 9).
    expect(dialog()).toContain("Vera on WhatsApp")
    expect(dialog()).toContain("Noor on Tinder")
    await click(buttonIn(document.querySelector("[role=dialog]")!, "Send drafts"))
    expect(lines("list")).toEqual(["Sending 2 drafts in NUndo"])
    expect(lines("panel")).toEqual(["Sending to Vera in NUndo"])
  })

  it("says so when the photo could not come back, and gives the words", async () => {
    await openLead("vera")
    await send("Look")
    await openLead("ana")
    api.undoSend.mockResolvedValueOnce([{ matchId: "vera", text: "Look", photo: null }])
    await click(buttonIn(host.querySelector("[data-panel] > div")!, "Undo"))
    expect(readUnsent("vera", null)).toBe("Look")
    expect(showErrorToast).toHaveBeenCalledWith("The photo could not be brought back. Pick it again.")
  })
})

describe("Unmatch dead chats (part 22)", () => {
  it("names the dead ones only, with their last day, and sends no other", async () => {
    await show({})
    api.loadDeadMatches.mockResolvedValueOnce([
      { id: "vera", theirName: "Vera", lastAt: new Date("2025-01-05T12:00:00"), noMessages: false },
      { id: "ana", theirName: "Ana", lastAt: new Date("2025-01-02T12:00:00"), noMessages: true },
    ])
    await act(async () => list().onClearDead(leads))
    // A sample is never asked about: the server refuses a whole list for one.
    expect(api.loadDeadMatches).toHaveBeenCalledWith(["vera", "noor", "ana"])
    expect(dialog()).toContain("VeraLast message 5 Jan")
    expect(dialog()).toContain("AnaMatched 2 Jan")
    expect(dialog()).toContain("no messages")
    expect(dialog()).not.toContain("Noor")
    expect(dialog()).toContain("The other 2 chats you ticked are not dead")

    api.clearDeadMatchesNow.mockResolvedValueOnce({ queued: ["ana"], skipped: ["vera"] })
    await click(buttonIn(document.querySelector("[role=dialog]")!, "Unmatch dead chats"))
    expect(api.clearDeadMatchesNow).toHaveBeenCalledWith(["vera", "ana"])
    expect(showErrorToast).toHaveBeenCalledWith("1 chat left as it is: not dead any more.")
    expect(dialog()).toBe("")
  })

  it("says none is dead, with no Unmatch button", async () => {
    await show({})
    api.loadDeadMatches.mockResolvedValueOnce([])
    await act(async () => list().onClearDead(leads.slice(0, 2)))
    expect(dialog()).toContain("None of these 2 chats is dead")
    expect(buttonIn(document.querySelector("[role=dialog]")!, "Unmatch dead chats")).toBeUndefined()
    await act(async () => buttonIn(document.querySelector("[role=dialog]")!, "Done")!.click())
    expect(dialog()).toBe("")
  })
})

describe("Set the time", () => {
  it("shows the line they said yes with, or the one asking for another day (part 17), and turns the month to the day saved (part 29)", async () => {
    const yes = drawnMatch({ id: "vera", dateAcceptedAt: new Date(), dateAcceptedLine: "Friday works, after eight" })
    api.loadDatingMatch.mockResolvedValue(yes)
    await openLead("vera")
    await act(async () => panel().actions.planDate())
    expect(dialog()).toContain("Vera said yes: “Friday works, after eight”")
    expect(list().dateSet).toBeNull()

    api.loadDatingMatch.mockResolvedValue({ ...yes, otherDay: "Can we do Sunday?", dateAt: new Date(2099, 1, 7, 19, 0), datePlace: "Bar Luce" })
    await escape()
    await show({ open: "noor" })
    await openLead("vera")
    await act(async () => panel().actions.planDate())
    expect(dialog()).toContain("Vera wants another day: “Can we do Sunday?”")
    api.saveDatePlan.mockResolvedValueOnce({ googleWords: "" })
    await click(buttonIn(document.querySelector("[role=dialog]")!, "Save changes"))
    expect(api.saveDatePlan).toHaveBeenCalledWith("vera", new Date(2099, 1, 7, 19, 0), "Bar Luce", "")
    await act(async () => {})
    expect(list().dateSet).toEqual(new Date(2099, 1, 7, 19, 0))
  })

  it("shows nothing where there is no line", async () => {
    await openLead("ana")
    await act(async () => panel().actions.planDate())
    expect(dialog()).not.toContain("said yes")
  })
})

describe("Forget this person", () => {
  it("asks about, and deletes, the open lead on every app they are on, and says why when it could not ask", async () => {
    const both = lead("vera", "Vera", { profileId: "card", halves: [lead("vera", "Vera", { profileId: "card" }), lead("fb", "Vera", { app: "facebook", profileId: "fb", matchId: null })] })
    await show({ open: "vera" }, { ...dashboard, leads: [both] })
    api.loadForgottenToo.mockResolvedValueOnce([])
    api.forgetLead.mockResolvedValueOnce({ left: [] })
    const records = [{ cardId: "card", matchId: "vera" }, { cardId: "fb", matchId: null }]
    expect(await act(() => panel().actions.forgottenToo())).toEqual([])
    expect(api.loadForgottenToo).toHaveBeenCalledWith(records)
    expect(api.forgetLead).not.toHaveBeenCalled()
    expect(await act(() => panel().actions.forget())).toBe(true)
    expect(api.forgetLead).toHaveBeenCalledWith(records)

    api.loadForgottenToo.mockRejectedValueOnce(new Error("down"))
    expect(await act(() => panel().actions.forgottenToo())).toBeNull()
    expect(showErrorToast).toHaveBeenCalled()
  })
})

describe("while the server answers", () => {
  it("is still looking in the messages until they answer, and stops when that fails (part 27)", async () => {
    let answer: (rows: unknown[]) => void = () => {}
    api.searchEveryMessage.mockReturnValueOnce(new Promise((done) => (answer = done)))
    await show({ q: "bold" })
    expect(list().searching).toBe(true)
    await act(async () => answer([]))
    expect(list().searching).toBe(false)
    api.searchEveryMessage.mockRejectedValueOnce(new Error("down"))
    await show({ q: "bolder" })
    expect(list().searching).toBe(false)
    expect(showErrorToast).toHaveBeenCalled()
  })

  it("opens Move to at once with the lead's name, and stays shut when it was closed before the answer (part 30)", async () => {
    await show({})
    let answer: (match: unknown) => void = () => {}
    api.loadDatingMatch.mockReturnValue(new Promise((done) => (answer = done)))
    await act(async () => list().onRowAction("move", leads[1]))
    expect(dialog()).toContain("Noor")
    await escape()
    expect(dialog()).toBe("")
    await act(async () => answer(drawnMatch({ id: "noor" })))
    expect(dialog()).toBe("")
  })
})
