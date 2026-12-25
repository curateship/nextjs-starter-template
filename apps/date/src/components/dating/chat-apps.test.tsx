// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"

vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: vi.fn(), dismissErrorToast: vi.fn() }))

import { draftLine } from "@/components/dating/draft-box"
import { drawnChat, drawnLead, drawnMatch, drawnMessage, drawnReplyActions, drawnWhatsApp } from "@/components/dating/fixtures/drawn"
import { laterPicks } from "@/components/dating/later-menu"
import { LeadChat } from "@/components/dating/lead-chat"
import type { LeadActions } from "@/components/dating/lead-panel"
import { MoveDialog, type ChatAppRow, type MovingLead } from "@/components/dating/move-dialog"
import { slowerWords } from "@/components/dating/phone-apps"
import { ReplyBox } from "@/components/dating/reply-box"
import { SendingLine } from "@/components/dating/sending-line"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { MatchDetail } from "@/lib/api/dating/dashboard"
import { shownLeads } from "@/lib/dating/leads"
import { showErrorToast } from "@/lib/toast/error-toast"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

/**
 * Chats outside the dating app on screen (task "features/12"), drawn by the
 * real components with the data the dashboard sends: which chat Send goes to,
 * what a message that waits says, and the questions a lead asks the member.
 */

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>

const draw = (element: React.ReactElement) => act(async () => root.render(<TooltipProvider>{element}</TooltipProvider>))

async function mount(element: React.ReactElement) {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await draw(element)
}

afterEach(() => {
  act(() => root.unmount())
  host.remove()
  window.sessionStorage.clear()
  vi.useRealTimers()
  vi.clearAllMocks()
})

const text = () => (document.body.textContent ?? "").replace(/\s+/g, " ")
const find = (name: string) => [...document.body.querySelectorAll("button")].find((item) => (item.getAttribute("aria-label") ?? item.textContent ?? "").trim().startsWith(name))

async function click(name: string) {
  const button = find(name)
  if (!button) throw new Error(`No button "${name}" in: ${text()}`)
  await act(async () => button.click())
}

async function type(box: HTMLTextAreaElement | HTMLInputElement, value: string) {
  const proto = box instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(box, value)
    box.dispatchEvent(new Event("input", { bubbles: true }))
  })
}

const whatsapp: ChatAppRow = {
  app: "whatsapp",
  paused: false,
  pausedUntil: "",
  phoneId: "phone",
  stopped: null,
  testedAt: new Date("2098-12-24"),
  testAddress: "+14165550100",
  test: null,
  version: "2.26",
  buttonsOwed: false,
  giveAddress: "+14165550100",
  rules: { automate: false, messagesPerHour: 20, quietStart: 1, quietEnd: 7, timeZone: "UTC" },
  messagesThisHour: 0,
}

const both = [drawnWhatsApp(), drawnChat()]

describe("the reply box of a lead with two chats", () => {
  const box = (match: MatchDetail, chat = match.chats[0], over: Partial<React.ComponentProps<typeof ReplyBox>> = {}) => (
    <ReplyBox key={chat.id} match={match} chat={chat} busy={null} actions={drawnReplyActions()} onChat={vi.fn()} {...over} />
  )

  it("says the app Send goes to, and keeps each chat's own words", async () => {
    const match = drawnMatch({ chats: both })
    await mount(box(match))
    expect(find("Send on WhatsApp")).toBeDefined()
    expect(find("Photo")).toBeDefined()
    await type(host.querySelector("textarea")!, "for WhatsApp")
    await draw(box(match, both[1]))
    expect(find("Send on Tinder")).toBeDefined()
    // A photo goes out in a chat app only.
    expect(find("Photo")).toBeUndefined()
    expect(host.querySelector("textarea")!.value).toBe("")
    await draw(box(match))
    expect(host.querySelector("textarea")!.value).toBe("for WhatsApp")
  })

  it("shows the draft only in the chat it answers, and points to it from the other", async () => {
    const match = drawnMatch({ chats: both, draft: "Hey you.\n\nStill climbing?", draftChatId: "wa", draftMadeAt: new Date() })
    const onChat = vi.fn()
    await mount(box(match))
    // The two short messages it goes out as.
    expect([...host.querySelectorAll("p")].map((part) => part.textContent)).toEqual(expect.arrayContaining(["Hey you.", "Still climbing?"]))
    await draw(box(match, both[1], { onChat }))
    expect(text()).toContain("The AI's draft answers them on WhatsApp.")
    expect(find("Use this")).toBeUndefined()
    await click("WhatsApp")
    expect(onChat).toHaveBeenCalledWith("wa")
  })

  it("offers no Send in a chat that is closed", async () => {
    await mount(box(drawnMatch({ chats: [drawnWhatsApp({ open: false, blocked: true })] })))
    expect(text()).toContain("You blocked Vera on WhatsApp, so nothing can be sent.")
    expect(host.querySelector("textarea")).toBeNull()
  })

  it("offers the heart with Write a reply beside it, and no tones", async () => {
    const actions = drawnReplyActions()
    await mount(box(drawnMatch({ chats: both, draft: "❤️", draftKind: "react", draftChatId: "wa" }), both[0], { actions }))
    await click("React with ❤️")
    expect(actions.react).toHaveBeenCalledTimes(1)
    await click("Write a reply")
    expect(actions.writeReply).toHaveBeenCalledTimes(1)
    expect(find("Funnier")).toBeUndefined()
  })

  it("says nothing goes out after a date until its outcome is recorded", async () => {
    await mount(box(drawnMatch({ dateAt: new Date(Date.now() - 3_600_000) })))
    expect(text()).toContain("Nothing goes out to Vera until you say how the date went.")
  })
})

describe("when the draft goes", () => {
  const at = new Date(Date.now() + 20 * 60_000)
  const drafted = (over: Partial<MatchDetail>) => draftLine(drawnMatch({ draft: "Hey", draftAutomate: true, draftSendAt: at, ...over }))

  it("says what holds it, and says nothing while automate is off", () => {
    expect(drafted({ draftAutomate: false })).toBeNull()
    expect(drafted({})?.itself).toBe(true)
    expect(drafted({ draftGate: { go: false, until: null, why: "You starred this lead, so it waits for your Send." } })).toEqual({ words: "You starred this lead, so it waits for your Send.", itself: false })
    // A first message to a new number waits, automate or not.
    expect(drafted({ draftAutomate: false, draftKind: "first" })).toEqual({ words: "The first message to a new number waits for your Send.", itself: false })
  })

  it("waits for the later of its own time and what holds it", () => {
    const until = new Date(at.getTime() + 5 * 3_600_000)
    const line = drafted({ draftGate: { go: false, until, why: "It is late where Vera is." } })
    expect(line?.itself).toBe(true)
    expect(line?.words).toContain("It is late where Vera is. Sends by itself")
    expect(line?.words).toContain(until.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }))
  })

  it("offers Send later only times still ahead", () => {
    expect(laterPicks(new Date(2099, 0, 1, 12, 0)).map((pick) => pick.label)).toEqual(["In an hour", "This evening", "Tomorrow morning"])
    expect(laterPicks(new Date(2099, 0, 1, 20, 0)).map((pick) => pick.label)).toEqual(["In an hour", "Tomorrow morning"])
  })
})

describe("a chat in a chat app", () => {
  const actions = () => ({ answerStranger: vi.fn(), notALead: vi.fn(async () => true), moveTo: vi.fn(), stayHere: vi.fn(), backOnDatingApp: vi.fn(), sendNow: vi.fn(), undoSend: vi.fn(), startNow: vi.fn(), openPicture: vi.fn(), outcome: vi.fn(async () => true), itsThem: vi.fn(), block: vi.fn(async () => true) })
  const chat = (match: MatchDetail, on = actions(), over: Partial<React.ComponentProps<typeof LeadChat>> = {}) => (
    <LeadChat match={match} chat={match.chats[0]} strangers={[]} others={[]} busy={null} actions={on as unknown as LeadActions & React.ComponentProps<typeof LeadChat>["actions"]} onPutBack={vi.fn()} {...over} />
  )

  it("holds only its own messages, says when it moved, and goes back with one click", async () => {
    const on = actions()
    await mount(chat(drawnMatch({ chats: both, messages: [drawnMessage("1", { text: "On Tinder" }), drawnMessage("2", { text: "On WhatsApp", chatId: "wa" })] }), on))
    expect(text()).toContain("Moved to WhatsApp")
    expect(text()).toContain("On WhatsApp")
    expect(text()).not.toContain("On Tinder")
    await click("Back on Tinder")
    expect(on.backOnDatingApp).toHaveBeenCalledTimes(1)
  })

  it("asks where to go on when they want to move, with their words", async () => {
    const on = actions()
    await mount(chat(drawnMatch({ wantsMove: "Are you on WhatsApp?" }), on))
    expect(text()).toContain("Vera wants to move")
    expect(text()).toContain("“Are you on WhatsApp?”")
    await click("Move to")
    await click("Stay on Tinder")
    expect(on.moveTo).toHaveBeenCalledTimes(1)
    expect(on.stayHere).toHaveBeenCalledTimes(1)
  })

  it("never joins a new number by itself, and asks for the number when only a name shows", async () => {
    const on = actions()
    const stranger = (sender: string) => ({ id: "s1", app: "whatsapp" as const, sender, words: "Found you!", at: new Date(), couldBe: [{ matchId: "m1", name: "Vera", from: "Tinder" }] })
    await mount(chat(drawnMatch(), on, { strangers: [stranger("~Vera")] }))
    expect(text()).toContain("Is this Vera from Tinder?")
    await click("Yes, it's Vera")
    expect(on.answerStranger).not.toHaveBeenCalled()
    expect(showErrorToast).toHaveBeenCalledWith("WhatsApp shows only a name. Type their number first, such as +1 416 555 0134.")
    await type(host.querySelector("input")!, "+1 416 555 0134")
    await click("Yes, it's Vera")
    expect(on.answerStranger).toHaveBeenLastCalledWith("s1", "m1", "+1 416 555 0134")
    await draw(chat(drawnMatch(), on, { strangers: [stranger("+1 416 555 0134")] }))
    expect(host.querySelector("input")).toBeNull()
    await click("Yes, it's Vera")
    expect(on.answerStranger).toHaveBeenLastCalledWith("s1", "m1", "")
    // It deletes their words for good, so it asks first, and Cancel leaves the question (features/13, part 1).
    await click("Not a lead")
    expect(on.notALead).not.toHaveBeenCalled()
    expect(document.querySelector("[role=dialog]")?.textContent).toContain("never asks about them again")
    await click("Cancel")
    expect(document.querySelector("[role=dialog]")).toBeNull()
    expect(find("Yes, it's Vera")).toBeDefined()
    await click("Not a lead")
    await act(async () => [...document.querySelectorAll<HTMLButtonElement>("[role=dialog] button")].find((item) => item.textContent === "Not a lead")!.click())
    expect(on.notALead).toHaveBeenCalledWith("s1")
  })
})

describe("Move to", () => {
  const moving = (match: MatchDetail): MovingLead => ({ matchId: match.id, name: match.theirName, read: { value: match } })
  const dialog = (apps: ChatAppRow[], over: Partial<React.ComponentProps<typeof MoveDialog>> = {}) => (
    <MoveDialog lead={moving(drawnMatch({ reach: { whatsapp: "+14165550134" } }))} apps={apps} busy={null} onClose={vi.fn()} onMove={vi.fn(async () => true)} onTest={vi.fn(async () => true)} onSetUp={vi.fn()} {...over} />
  )

  it("moves them with the number Date has", async () => {
    const move = vi.fn(async () => true)
    await mount(dialog([whatsapp], { onMove: move }))
    expect(document.querySelector<HTMLInputElement>("input")!.value).toBe("+14165550134")
    await click("Move to WhatsApp")
    expect(move).toHaveBeenCalledWith("whatsapp", "+14165550134")
  })

  it("says what a corrected number takes with it, before the click", async () => {
    const move = vi.fn(async () => true)
    await mount(dialog([whatsapp], { lead: moving(drawnMatch({ chats: both, reach: { whatsapp: drawnWhatsApp().address } })), onMove: move }))
    expect(text()).toContain("Their chat is on WhatsApp with this number.")
    const input = document.querySelector<HTMLInputElement>("input")!
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "+14165550177")
      input.dispatchEvent(new Event("input", { bubbles: true }))
    })
    expect(text()).toContain("so do the messages you sent it if nobody ever wrote back")
    await click("Change the number")
    expect(move).toHaveBeenCalledWith("whatsapp", "+14165550177")
  })

  it("offers Test it in place of Move to for an app that was never tested", async () => {
    const test = vi.fn(async () => true)
    await mount(dialog([{ ...whatsapp, testedAt: null }], { onTest: test }))
    expect(text()).toContain("WhatsApp has not been tested.")
    expect(find("Move to WhatsApp")).toBeUndefined()
    await click("Test it")
    expect(test).toHaveBeenCalledWith("whatsapp", "")
  })

  it("opens Chat apps when none is set up", async () => {
    const setUp = vi.fn()
    await mount(dialog([], { onSetUp: setUp }))
    await click("Open Chat apps")
    expect(setUp).toHaveBeenCalledTimes(1)
  })
})

describe("the ten seconds after Send", () => {
  it("counts down with Undo, and is gone after them", async () => {
    vi.useFakeTimers()
    const undo = vi.fn()
    await mount(<SendingLine sent={{ batchId: "b", sendAt: new Date(Date.now() + 10_000), to: { leadId: "l", matchId: "m", chatId: null, name: "Vera" }, count: 1 }} busy={null} onUndo={undo} />)
    expect(text()).toContain("Vera")
    await click("Undo")
    expect(undo).toHaveBeenCalledTimes(1)
    await act(async () => vi.advanceTimersByTime(11_000))
    expect(find("Undo")).toBeUndefined()
  })
})

describe("the list", () => {
  it("shows a lead whose messages hold the words searched, though the row does not", () => {
    const leads = [drawnLead({ id: "m1", matchId: "m1" }), drawnLead({ id: "m2", matchId: "m2", name: "Bea" })]
    const found = new Map([["m2", { chatId: "wa", messageId: "x", line: "I play the cello" }]])
    expect(shownLeads(leads, { q: "cello" }, new Date(), found).map((lead) => lead.name)).toEqual(["Bea"])
    expect(shownLeads(leads, { q: "cello" }, new Date(), new Map())).toEqual([])
  })

  it("says why a chat app's messages come late, until the phone tells Date about them", () => {
    expect(slowerWords({ can: [] }, [])).toBeNull()
    expect(slowerWords({ can: ["open-link", "notifications"] }, [whatsapp])).toBeNull()
    expect(slowerWords({ can: ["open-link"] }, [whatsapp])).toContain("tap Allow beside Notifications")
    expect(slowerWords({ can: [] }, [whatsapp])).toContain("Update the Date app")
  })
})
