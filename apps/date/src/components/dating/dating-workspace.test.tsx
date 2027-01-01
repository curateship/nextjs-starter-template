// @vitest-environment jsdom
import * as React from "react"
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
}))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: vi.fn(), dismissErrorToast: vi.fn(), useErrorToast: vi.fn() }))
vi.mock("@/lib/api/dating/chats", async (original) => ({ ...(await original<object>()), loadDeadMatches: api.loadDeadMatches, clearDeadMatchesNow: api.clearDeadMatchesNow, saveDatePlan: api.saveDatePlan }))
vi.mock("@/lib/api/dating/dashboard", async (original) => ({ ...(await original<object>()), loadDatingMatch: api.loadDatingMatch, sendFromPhone: api.sendFromPhone, undoSend: api.undoSend }))
vi.mock("@/lib/api/dating/leads", async (original) => ({ ...(await original<object>()), searchEveryMessage: api.searchEveryMessage, sendDraftsNow: api.sendDraftsNow, loadForgottenToo: api.loadForgottenToo, forgetLead: api.forgetLead }))

import { drawnChat, drawnDashboard, drawnLead, drawnMatch, WHATSAPP } from "@/components/dating/fixtures/drawn"
import { drawnDating, InDating, WithQuestions } from "@/components/dating/fixtures/in-dating"
import { leadActions, planAction, type LeadActionTools } from "@/components/dating/lead-actions"
import { leadBulk } from "@/components/dating/lead-bulk"
import { SendingLine } from "@/components/dating/sending-line"
import type { Dating } from "@/components/dating/use-dating"
import { useMessageSearch } from "@/components/dating/use-message-search"
import type { OpenLead } from "@/components/dating/use-open-lead"
import { useSending, type Sending } from "@/components/dating/use-sending"
import type { RecordAction } from "@/components/shared/record-footer"
import type { RecordsListState } from "@/components/shared/three-panel/records-list"
import type { LeadListItem } from "@/lib/dating/leads"
import { readUnsent, readUnsentPhoto } from "@/lib/dating/unsent-words"
import { showErrorToast } from "@/lib/toast/error-toast"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

/**
 * What the Dating dashboard itself decides (task "features/13"): which Send
 * each Undo takes back, which chats Unmatch dead chats names, whose every
 * record Forget deletes, and what shows while the server is still answering.
 */

const lead = (id: string, name: string, over: Partial<LeadListItem> = {}) =>
  drawnLead({ id, matchId: id, name, waiting: "draft", places: [{ matchId: id, chatId: null, app: "tinder", at: new Date("2099-01-01"), open: true, address: "", canBlock: false }], ...over })
const leads = [lead("vera", "Vera"), lead("noor", "Noor"), lead("ana", "Ana"), lead("sam", "Sam", { sample: true })]

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>
let dating: Dating

const draw = (element: React.ReactElement) => act(async () => root.render(<InDating dating={dating}>{element}</InDating>))

beforeEach(() => {
  vi.clearAllMocks()
  dating = drawnDating({ data: drawnDashboard({ leads }) })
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

const dropdown = () => (document.querySelector("[data-slot=popover-content], [role=dialog]")?.textContent ?? "").replace(/\s+/g, " ")
const buttonIn = (part: ParentNode, words: string) => [...part.querySelectorAll("button")].find((item) => item.textContent?.trim() === words)
const click = (button: HTMLButtonElement | undefined) => act(async () => button!.click())
/** An action as a row, the footer or the "N selected" menu starts it, with its question open. */
async function ask(action: RecordAction) {
  await draw(<div key={Math.random()}><WithQuestions>{(start) => <button onClick={() => start(action)}>Start it</button>}</WithQuestions></div>)
  await click(buttonIn(host, "Start it"))
  await act(async () => {})
}

describe("Undo for each Send (part 14)", () => {
  let sending: Sending
  const open = { chatId: null, setPick: vi.fn() } as unknown as OpenLead
  function Lines({ on }: { on: LeadListItem }) {
    const now = useSending({ dating, lead: on, open, shown: leads })
    React.useEffect(() => {
      sending = now
    })
    return now.sentNow.map((sent) => <SendingLine key={sent.batchId} sent={sent} busy={null} onUndo={() => void now.undo(sent)} />)
  }
  const show = (on: LeadListItem) => draw(<Lines on={on} />)
  const send = (on: LeadListItem, words: string) => act(async () => void (await sending.send(drawnMatch({ id: on.id }), words, { at: null, english: "", photo: null })))
  const lines = () => [...host.querySelectorAll("div")].map((line) => (line.textContent ?? "").replace(/in \d+/, "in N"))

  it("keeps two Sends' Undos side by side, each taking back its own", async () => {
    await show(leads[0])
    await send(leads[0], "Hi Vera")
    // Send goes on to the next lead that waits.
    expect(dating.openLead).toHaveBeenLastCalledWith("noor", true)
    await show(leads[1])
    await send(leads[1], "Hi Noor")
    expect(dating.openLead).toHaveBeenLastCalledWith("ana", true)
    await show(leads[2])
    expect(lines()).toEqual(["Sending to Vera in NUndo", "Sending to Noor in NUndo"])

    api.undoSend.mockResolvedValueOnce([{ matchId: "vera", text: "Hi Vera", photo: "QUJD" }])
    await click(buttonIn(host, "Undo"))
    expect(api.undoSend).toHaveBeenCalledWith("batch-vera", "vera")
    expect(lines()).toEqual(["Sending to Noor in NUndo"])
    expect(dating.openLead).toHaveBeenLastCalledWith("vera", true)
    // Both the words and the photo are back in her box (part 2).
    expect(readUnsent("vera", null)).toBe("Hi Vera")
    expect(readUnsentPhoto("vera", null)?.base64).toBe("QUJD")
  })

  it("has one Undo for Send drafts, which opens nobody", async () => {
    await show(leads[2])
    await act(async () => sending.addSent({ batchId: "batch-all", sendAt: new Date(Date.now() + 10_000), to: null, count: 2 }))
    expect(lines()).toEqual(["Sending 2 drafts in NUndo"])
    api.undoSend.mockResolvedValueOnce([])
    await click(buttonIn(host, "Undo"))
    expect(api.undoSend).toHaveBeenCalledWith("batch-all", null)
    expect(dating.openLead).not.toHaveBeenCalled()
  })

  it("says so when the photo could not come back, and gives the words", async () => {
    await show(leads[0])
    await send(leads[0], "Look")
    await show(leads[2])
    api.undoSend.mockResolvedValueOnce([{ matchId: "vera", text: "Look", photo: null }])
    await click(buttonIn(host, "Undo"))
    expect(readUnsent("vera", null)).toBe("Look")
    expect(showErrorToast).toHaveBeenCalledWith("The photo could not be brought back. Pick it again.")
  })
})

describe("Unmatch dead chats (part 22)", () => {
  const unmatch = (ticked: LeadListItem[]) =>
    leadBulk({ list: {} as RecordsListState, ticked, dating, leaves: false, onSent: vi.fn(), run: vi.fn() }).actions.find((action) => action.tick === "dead") as RecordAction

  it("names the dead ones only, with their last day, and sends no other", async () => {
    api.loadDeadMatches.mockResolvedValueOnce([
      { id: "vera", theirName: "Vera", lastAt: new Date("2025-01-05T12:00:00"), noMessages: false },
      { id: "ana", theirName: "Ana", lastAt: new Date("2025-01-02T12:00:00"), noMessages: true },
    ])
    await ask(unmatch(leads))
    // A sample is never asked about: the server refuses a whole list for one.
    expect(api.loadDeadMatches).toHaveBeenCalledWith(["vera", "noor", "ana"])
    expect(dropdown()).toContain("Unmatch 2 dead chats?")
    expect(dropdown()).toContain("VeraLast message Jan 5, 2025")
    expect(dropdown()).toContain("AnaMatched Jan 2, 2025, no messages")
    expect(dropdown()).not.toContain("Noor")
    expect(dropdown()).toContain("The other 2 chats you ticked are not dead")

    api.clearDeadMatchesNow.mockResolvedValueOnce({ queued: ["ana"], skipped: ["vera"] })
    await click(buttonIn(document, "Unmatch 2 dead chats"))
    expect(api.clearDeadMatchesNow).toHaveBeenCalledWith(["vera", "ana"])
    expect(showErrorToast).toHaveBeenCalledWith("1 chat left as it is: not dead any more.")
    expect(dropdown()).toBe("")
  })

  it("says none is dead, with no Unmatch button", async () => {
    api.loadDeadMatches.mockResolvedValueOnce([])
    await ask(unmatch(leads.slice(0, 2)))
    expect(dropdown()).toContain("None of these 2 chats is dead")
    expect([...document.querySelectorAll("button")].some((button) => button.textContent?.startsWith("Unmatch"))).toBe(false)
  })
})

const tools = (over: Partial<LeadActionTools> = {}): LeadActionTools => ({ dating, gone: async (_lead, job) => await job(), moved: vi.fn(), dateSet: vi.fn(), ...over })

describe("Set the time", () => {
  it("shows the line they said yes with, or the one asking for another day (part 17), and turns the month to the day saved (part 29)", async () => {
    const dateSet = vi.fn()
    const plan = () => ask(planAction(tools({ dateSet }), leads[0], leads[0]))
    const yes = drawnMatch({ id: "vera", dateAcceptedAt: new Date(), dateAcceptedLine: "Friday works, after eight" })
    api.loadDatingMatch.mockResolvedValue(yes)
    await plan()
    expect(dropdown()).toContain("Vera said yes: “Friday works, after eight”")

    api.loadDatingMatch.mockResolvedValue({ ...yes, otherDay: "Can we do Sunday?", dateAt: new Date(2099, 1, 7, 19, 0), datePlace: "Bar Luce" })
    await plan()
    expect(dropdown()).toContain("Vera wants another day: “Can we do Sunday?”")
    expect(dateSet).not.toHaveBeenCalled()
    api.saveDatePlan.mockResolvedValueOnce({ googleWords: "" })
    await click(buttonIn(document, "Save changes"))
    expect(api.saveDatePlan).toHaveBeenCalledWith("vera", new Date(2099, 1, 7, 19, 0), "Bar Luce", "", false)
    expect(dateSet).toHaveBeenCalledWith(new Date(2099, 1, 7, 19, 0))
  })

  it("shows no line where there is none, and says what saving it means", async () => {
    api.loadDatingMatch.mockResolvedValue(drawnMatch({ id: "ana", dateAcceptedAt: null }))
    await ask(planAction(tools(), leads[2], leads[2]))
    expect(dropdown()).not.toContain("said yes: ")
    expect(dropdown()).toContain("Saving this says Ana said yes to a date.")
  })
})

describe("Forget this person", () => {
  it("asks about, and deletes, the lead on every app they are on, and says why when it could not ask", async () => {
    const both = lead("vera", "Vera", { profileId: "card", halves: [lead("vera", "Vera", { profileId: "card" }), lead("fb", "Vera", { app: "facebook", profileId: "fb", matchId: null })] })
    const gone = vi.fn(async (_lead: LeadListItem, job: () => Promise<void>) => await job())
    const forget = () => leadActions(tools({ gone }), both).find((action) => action.tick === "forget") as RecordAction
    api.loadForgottenToo.mockResolvedValueOnce([])
    api.forgetLead.mockResolvedValueOnce({ left: [] })
    const records = [{ cardId: "card", matchId: "vera" }, { cardId: "fb", matchId: null }]
    await ask(forget())
    expect(api.loadForgottenToo).toHaveBeenCalledWith(records)
    expect(api.forgetLead).not.toHaveBeenCalled()
    await click(buttonIn(document, "Forget this person"))
    expect(api.forgetLead).toHaveBeenCalledWith(records)
    expect(gone).toHaveBeenCalledTimes(1)

    // The dashboard says why it could not, and nothing is asked.
    dating = drawnDating({ fetchIt: async () => null })
    await ask(forget())
    expect(dropdown()).toBe("")
  })
})

describe("while the server answers", () => {
  it("is still looking in the messages until they answer, and stops when that fails (part 27)", async () => {
    function Search({ words }: { words: string }) {
      const { searching, found } = useMessageSearch(words)
      return <p>{searching ? "looking" : `found ${found.size}`}</p>
    }
    let answer: (rows: unknown[]) => void = () => {}
    api.searchEveryMessage.mockReturnValueOnce(new Promise((done) => (answer = done)))
    await draw(<Search words="bold" />)
    expect(host.textContent).toBe("looking")
    await act(async () => answer([{ matchId: "vera", chatId: null, messageId: "m", text: "bold" }]))
    expect(host.textContent).toBe("found 1")
    api.searchEveryMessage.mockRejectedValueOnce(new Error("down"))
    await draw(<Search words="bolder" />)
    expect(host.textContent).toBe("found 0")
    expect(showErrorToast).toHaveBeenCalled()
  })

  it("opens Move to at once with the lead's name, before their chats are read (part 30)", async () => {
    dating = drawnDating({ data: drawnDashboard({ leads, chatApps: [WHATSAPP] }) })
    let answer: (match: unknown) => void = () => {}
    api.loadDatingMatch.mockReturnValue(new Promise((done) => (answer = done)))
    await ask(leadActions(tools(), leads[1]).find((action) => action.tick === "move") as RecordAction)
    expect(dropdown()).toContain("Move Noor to another app")
    expect(buttonIn(document, "Move to WhatsApp")).toBeUndefined()
    await act(async () => answer(drawnMatch({ id: "noor", chats: [drawnChat()] })))
    expect(buttonIn(document, "Move to WhatsApp")).toBeDefined()
  })
})
