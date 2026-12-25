// @vitest-environment jsdom
import * as React from "react"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"

const picked = vi.hoisted(() => ({ base64: "QUJD", url: "data:image/jpeg;base64,QUJD" }))
const watchPhoneScreen = vi.hoisted(() => vi.fn())

vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: vi.fn(), dismissErrorToast: vi.fn() }))
vi.mock("@/lib/dating/photo-to-send", async (original) => ({ ...(await original<object>()), photoToSend: async () => picked, photoOfMessage: async () => picked }))
vi.mock("@/lib/api/dating/phone", () => ({ watchPhoneScreen, closePhoneScreen: async () => {} }))

import { JokeTags, type DeletedTag } from "@/components/dating/chat-cards"
import { drawnChat, drawnLead, drawnMatch, drawnMessage, drawnReplyActions, drawnWhatsApp } from "@/components/dating/fixtures/drawn"
import { nextDayAt, theirTimeWords } from "@/components/dating/later-menu"
import { LeadChat } from "@/components/dating/lead-chat"
import { secondLine } from "@/components/dating/lead-list"
import type { LeadActions } from "@/components/dating/lead-panel"
import { NeedsLine } from "@/components/dating/lead-status"
import { needsWords } from "@/components/dating/lead-status-style"
import { AddLeadDialog, type ChatAppRow } from "@/components/dating/move-dialog"
import { NoDraftReason } from "@/components/dating/no-draft-reason"
import { ReplyBox, type ReplyBoxHandle } from "@/components/dating/reply-box"
import { ScreenWindow } from "@/components/dating/screen-window"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { MatchDetail } from "@/lib/api/dating/dashboard"
import { bringBack, readUnsent } from "@/lib/dating/unsent-words"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

/** Task "features/13-twenty-six-polish-fixes", drawn by the real components with the data the dashboard sends. */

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
const find = (name: string) => [...document.body.querySelectorAll<HTMLElement>("button, [role=menuitem]")].find((item) => (item.getAttribute("aria-label") ?? item.textContent ?? "").trim().startsWith(name))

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

const leave = (box: HTMLElement) => act(async () => box.dispatchEvent(new FocusEvent("focusout", { bubbles: true })))

describe("the reply box", () => {
  const onWhatsApp = (id: string, over: Partial<MatchDetail> = {}) => drawnMatch({ id, chats: [drawnWhatsApp(), drawnChat()], ...over })
  const box = (match: MatchDetail, over: Partial<React.ComponentProps<typeof ReplyBox>> = {}) => (
    <ReplyBox key={match.id} match={match} chat={match.chats[0]} busy={null} actions={drawnReplyActions()} onChat={vi.fn()} {...over} />
  )
  const photo = () => host.querySelector<HTMLImageElement>('img[alt="The photo to send"]')
  const words = () => host.querySelector("textarea")!
  const pick = () =>
    act(async () => {
      const input = host.querySelector<HTMLInputElement>('input[type="file"]')!
      Object.defineProperty(input, "files", { value: [new File(["x"], "me.jpg")], configurable: true })
      input.dispatchEvent(new Event("change", { bubbles: true }))
    })

  it("keeps a picked photo with its words while another lead is open, and lets both go once sent (part 2)", async () => {
    await mount(box(onWhatsApp("photo-a")))
    await type(words(), "Me at the lake")
    await pick()
    expect(photo()?.src).toBe(picked.url)
    await draw(box(onWhatsApp("photo-b")))
    expect(photo()).toBeNull()
    await draw(box(onWhatsApp("photo-a")))
    expect(photo()?.src).toBe(picked.url)
    expect(words().value).toBe("Me at the lake")
    await click("Send on WhatsApp")
    expect(photo()).toBeNull()
    await draw(box(onWhatsApp("photo-b")))
    await draw(box(onWhatsApp("photo-a")))
    expect(photo()).toBeNull()
  })

  it("puts a message back with its photo, and joins it to what was typed in a chat not on screen", async () => {
    const ref = React.createRef<ReplyBoxHandle>()
    await mount(box(onWhatsApp("photo-c"), { ref }))
    await type(words(), "typed since")
    await act(async () => ref.current!.putIn({ text: "Me at the lake", photo: picked }))
    expect(words().value).toBe("Me at the lake")
    expect(photo()?.src).toBe(picked.url)
    await click("Undo")
    expect(words().value).toBe("typed since")
    expect(photo()).toBeNull()

    bringBack("photo-c", "wa", { text: "Me at the lake", photo: null })
    expect(readUnsent("photo-c", "wa")).toBe("Me at the lake\n\ntyped since")
  })

  it("keeps Tidy beside Undo, so it can be clicked twice (part 4)", async () => {
    const tidy = vi.fn(async (mine: string) => ({ text: `${mine}!`, english: "" }))
    await mount(box(onWhatsApp("tidy"), { actions: drawnReplyActions({ tidy }) }))
    await type(words(), "hey")
    await click("Tidy")
    await click("Tidy")
    expect(words().value).toBe("hey!!")
    await click("Undo tidy")
    expect(words().value).toBe("hey!")
  })

  it("offers Move to in a chat that went back, and none in one they are blocked in (part 7)", async () => {
    const moveTo = vi.fn()
    const closed = (over: Parameters<typeof drawnWhatsApp>[0]) => box(drawnMatch({ id: "closed", chats: [drawnWhatsApp({ open: false, leftAt: new Date(), ...over })] }), { actions: drawnReplyActions({ moveTo }) })
    await mount(closed({}))
    await click("Move to")
    expect(moveTo).toHaveBeenCalledTimes(1)
    await draw(closed({ blocked: true }))
    expect(find("Move to")).toBeUndefined()
  })
})

describe("a chat", () => {
  const actions = () => ({ itsThem: vi.fn(), block: vi.fn(async () => true), openPicture: vi.fn(), undoSend: vi.fn(), sendNow: vi.fn(), meaning: vi.fn(), takeBack: vi.fn(), moveTo: vi.fn(), outcome: vi.fn(async () => true) })
  const chat = (match: MatchDetail, on = actions(), onPutBack = vi.fn()) => (
    <LeadChat match={match} chat={match.chats[0]} strangers={[]} others={[]} busy={null} actions={on as unknown as LeadActions & React.ComponentProps<typeof LeadChat>["actions"]} onPutBack={onPutBack} />
  )

  it("answers Is this really Vera with It's them, and asks before Block (part 6)", async () => {
    const on = actions()
    await mount(chat(drawnMatch({ chats: [drawnWhatsApp()], moveWarnings: ["WhatsApp shows them as Mara."] }), on))
    await click("It's them")
    expect(on.itsThem).toHaveBeenCalledTimes(1)
    await click("Block on WhatsApp")
    expect(on.block).not.toHaveBeenCalled()
    await act(async () => [...document.querySelectorAll<HTMLButtonElement>("[role=dialog] button")].find((item) => item.textContent?.startsWith("Block"))!.click())
    expect(on.block).toHaveBeenCalledWith("whatsapp")
  })

  it("puts a photo that failed back in the box with its words, and never one that may have gone (part 2)", async () => {
    const back = vi.fn()
    const batch = { direction: "out" as const, sentBy: "member" as const, chatId: "wa", batchId: "b1" }
    const messages = (status: "failed" | "unsure") => [
      drawnMessage("1", { ...batch, kind: "photo", text: "", photoId: "pic", status }),
      drawnMessage("2", { ...batch, text: "Me at the lake", status }),
    ]
    await mount(chat(drawnMatch({ chats: [drawnWhatsApp()], messages: messages("unsure") }), actions(), back))
    expect(find("Put it back in the box")).toBeUndefined()
    await draw(chat(drawnMatch({ chats: [drawnWhatsApp()], messages: messages("failed") }), actions(), back))
    await click("Put it back in the box")
    expect(back).toHaveBeenCalledWith({ text: "Me at the lake", photo: picked })
  })

  it("copies a message with its line breaks, theirs and yours (part 3)", async () => {
    const writeText = vi.fn(async () => {})
    vi.stubGlobal("navigator", Object.assign(Object.create(window.navigator), { clipboard: { writeText } }))
    await mount(chat(drawnMatch({ messages: [drawnMessage("1", { direction: "out", sentBy: "member", text: "one\ntwo" })] })))
    const bubble = [...host.querySelectorAll("button")].find((item) => item.textContent === "one\ntwo")!
    await act(async () => void bubble.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })))
    await click("Copy")
    expect(writeText).toHaveBeenCalledWith("one\ntwo")
    vi.unstubAllGlobals()
  })
})

describe("the answer to the AI's question", () => {
  it("stays with its lead on both tabs, until it is saved (part 5)", async () => {
    const asked = (id: string, key: string) => <NoDraftReason key={key} match={drawnMatch({ id, flagged: "missing_fact", askQuestion: "Do you have a dog?" })} busy={null} actions={{ answer, letDraft: vi.fn(), openRules: vi.fn() } as unknown as React.ComponentProps<typeof NoDraftReason>["actions"]} />
    const answer = vi.fn(async () => true)
    const field = () => host.querySelector<HTMLTextAreaElement | HTMLInputElement>("textarea, input")!
    await mount(asked("ask-a", "chat"))
    await type(field(), "Yes, a sma")
    await draw(asked("ask-a", "profile"))
    expect(field().value).toBe("Yes, a sma")
    await draw(asked("ask-b", "chat"))
    expect(field().value).toBe("")
    await draw(asked("ask-a", "chat"))
    expect(field().value).toBe("Yes, a sma")
    await act(async () => field().form!.requestSubmit())
    expect(answer).toHaveBeenCalledWith("Yes, a sma")
    await draw(asked("ask-b", "chat"))
    await draw(asked("ask-a", "chat"))
    expect(field().value).toBe("")
  })
})

describe("jokes", () => {
  function Jokes({ onSave = async () => true, onRestore = () => {} }: { onSave?: (id: string, words: string) => Promise<boolean>; onRestore?: (id: string) => void }) {
    const [deleted, setDeleted] = React.useState<DeletedTag[]>([])
    return (
      <JokeTags
        match={drawnMatch({ jokes: [{ id: "j1", text: "Gerald the starter" }, { id: "j2", text: "Team no olives" }] })}
        deleted={deleted}
        onSave={onSave}
        onDelete={async (joke) => {
          setDeleted([...deleted, joke])
          return true
        }}
        onRestore={async (joke) => {
          onRestore(joke.id)
          setDeleted(deleted.filter((gone) => gone.id !== joke.id))
          return true
        }}
      />
    )
  }
  const order = () => [...host.querySelectorAll("li")].map((item) => item.querySelector("textarea, input") ? "box" : item.textContent)

  it("leaves Undo where a deleted one was, also when its box was saved empty (part 15)", async () => {
    const restored = vi.fn()
    await mount(<Jokes onRestore={restored} />)
    await click('Delete "Gerald the starter"')
    expect(order()).toEqual(["DeletedUndo", "Team no olives"])
    await click('Undo, and bring back "Gerald the starter"')
    expect(restored).toHaveBeenCalledWith("j1")
    expect(order()).toEqual(["Gerald the starter", "Team no olives"])

    await click('Change "Team no olives"')
    await type(host.querySelector<HTMLTextAreaElement>("textarea, input")!, "")
    await click("Save")
    expect(order()).toEqual(["Gerald the starter", "DeletedUndo"])
  })

  it("opens the box where the tag is, and saves it when another is clicked, unless that fails (part 16)", async () => {
    const save = vi.fn(async () => true)
    await mount(<Jokes onSave={save} />)
    await click('Change "Gerald the starter"')
    expect(order()).toEqual(["box", "Team no olives"])
    await type(host.querySelector<HTMLTextAreaElement>("textarea, input")!, "Gerald the sourdough")
    await click('Change "Team no olives"')
    expect(save).toHaveBeenCalledWith("j1", "Gerald the sourdough")
    expect(order()).toEqual(["Gerald the starter", "box"])

    save.mockResolvedValueOnce(false)
    await type(host.querySelector<HTMLTextAreaElement>("textarea, input")!, "Team olives")
    await click('Change "Gerald the starter"')
    expect(order()).toEqual(["Gerald the starter", "box"])
    expect(host.querySelector<HTMLTextAreaElement>("textarea, input")!.value).toBe("Team olives")
  })
})

describe("a lead's row", () => {
  const ours = { lastLine: "Bold.", lastLineOurs: true }

  it("says a message has not gone, and why (part 11)", () => {
    const soon = new Date(Date.now() + 26 * 3_600_000)
    const line = (over: Parameters<typeof drawnLead>[0]) => secondLine(drawnLead({ ...ours, ...over }))
    expect(line({})).toBe("You: Bold.")
    expect(line({ lastLineUnsent: { why: "failed", at: null } })).toBe("Not sent: Bold.")
    expect(line({ lastLineUnsent: { why: "waiting", at: null } })).toBe("Not sent yet: Bold.")
    expect(line({ lastLineUnsent: { why: "waiting", at: soon } })).toMatch(/^Sends .+: Bold\.$/)
    // A date's row holds the place, unless a message to them did not go.
    expect(line({ status: "date", datePlace: "Bar Luce" })).toBe("Bar Luce")
    expect(line({ status: "date", datePlace: "Bar Luce", lastLineUnsent: { why: "failed", at: null } })).toBe("Not sent: Bold.")
  })

  it("starts the grey line with what the lead needs, or when one put off is back, as the hidden column has it (parts 19 and 26)", async () => {
    const line = async (over: Parameters<typeof drawnLead>[0]) => {
      if (!host?.isConnected) await mount(<NeedsLine lead={drawnLead(over)} />)
      else await draw(<NeedsLine lead={drawnLead(over)} />)
      return host.textContent
    }
    const later = new Date(2099, 0, 2, 7, 0)
    expect(needsWords(drawnLead({ laterUntil: later }))).toEqual({ words: "Later, 7:00 AM", urgent: false })
    expect(needsWords(drawnLead({ laterUntil: later, status: "over" }))).toBeNull()
    // A scam warning shows through Later.
    expect(needsWords(drawnLead({ laterUntil: later, waiting: "flag" }))?.words).not.toContain("Later")
    expect(await line({ laterUntil: later })).toBe("Later, 7:00 AM, ")
    expect(await line({ waiting: "draft" })).toBe(`${needsWords(drawnLead({ waiting: "draft" }))!.words}, `)
    expect(await line({})).toBe("")
    // A date's day leads the line already, so it is never there twice.
    expect(await line({ status: "date", dateAccepted: true, dateAt: new Date(2099, 0, 14, 19, 0) })).toBe("")
  })
})

describe("Send later", () => {
  it("starts on the next day its time can be, and says what time that is for them (part 8)", () => {
    expect(nextDayAt("09:00", new Date(2099, 0, 1, 8, 0))).toEqual(new Date(2099, 0, 1))
    expect(nextDayAt("09:00", new Date(2099, 0, 1, 10, 0))).toEqual(new Date(2099, 0, 2))
    const at = new Date("2099-01-02T14:00:00Z")
    expect(theirTimeWords("Noor", at, { zone: "Asia/Bangkok", from: "phone" })).toBeNull()
    expect(theirTimeWords("Noor", at, { zone: "Asia/Bangkok", from: "said" })).toMatch(/^That is Fri 9:00.PM for Noor\.$/)
    expect(theirTimeWords("Noor", at, { zone: "Asia/Bangkok", from: "card" })).toContain("a guess")
  })
})

describe("Add a lead", () => {
  const app = (over: Partial<ChatAppRow> = {}): ChatAppRow => ({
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
    ...over,
  })
  const dialog = (row: ChatAppRow, onTest = vi.fn(async () => true)) => <AddLeadDialog open apps={[row]} busy={null} onClose={vi.fn()} onAdd={vi.fn(async () => true)} onTest={onTest} onSetUp={vi.fn()} />

  it("says what is wrong with a number when the field is left, and never while it is typed (part 10)", async () => {
    await mount(dialog(app()))
    const number = document.querySelector<HTMLInputElement>('input[inputmode="tel"]')!
    // Written the way your own number is, it takes its country from that.
    await type(number, "416 555 0134")
    await leave(number)
    expect(number.getAttribute("aria-invalid")).toBeNull()
    await type(number, "66 81 234")
    expect(number.getAttribute("aria-invalid")).toBeNull()
    await leave(number)
    expect(number.getAttribute("aria-invalid")).toBe("true")
    expect(text()).toContain("Type the number with its country")
  })

  it("offers Test it right there for an app that was never tested (part 7)", async () => {
    await mount(dialog(app({ testedAt: null })))
    expect(find("Test it")).toBeDefined()
  })
})

describe("the phone's screen", () => {
  it("fades and says how old the picture is once new ones stop, and not for a screen that has not changed (part 20)", async () => {
    vi.useFakeTimers()
    const frame = { jpeg: "QUJD", screenWidth: 900, screenHeight: 1_600, at: 1 }
    watchPhoneScreen.mockResolvedValue({ frame, ageMs: 900 })
    await mount(<ScreenWindow phone={{ id: "p1", name: "Pixel 8a" }} onClose={vi.fn()} />)
    await act(async () => vi.advanceTimersByTimeAsync(3_000))
    expect(text()).not.toContain("The phone stopped sending")
    watchPhoneScreen.mockResolvedValue({ frame, ageMs: 24_000 })
    await act(async () => vi.advanceTimersByTimeAsync(3_000))
    expect(text()).toContain("This picture is 24s old. The phone stopped sending new ones.")
    watchPhoneScreen.mockResolvedValue({ frame: { ...frame, at: 2 }, ageMs: 500 })
    await act(async () => vi.advanceTimersByTimeAsync(3_000))
    expect(text()).not.toContain("The phone stopped sending")
    // The server restarted and has none: the one on screen still gets older.
    watchPhoneScreen.mockResolvedValue({ frame: null, ageMs: 0 })
    await act(async () => vi.advanceTimersByTimeAsync(12_000))
    expect(text()).toContain("The phone stopped sending new ones.")
  })
})
