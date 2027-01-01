// @vitest-environment jsdom
import * as React from "react"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const api = vi.hoisted(() => ({
  saveMatchFact: vi.fn(async () => {}),
  likeFromSecondLook: vi.fn(async () => {}),
  loadForgottenToo: vi.fn(),
  forgetLead: vi.fn(async () => ({ left: [] })),
}))
vi.mock("@/components/settings/use-reported-save-status", () => ({ useReportedSaveStatus: () => vi.fn() }))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: vi.fn(), dismissErrorToast: vi.fn(), useErrorToast: vi.fn() }))
vi.mock("@/lib/api/dating/chats", async (original) => ({ ...(await original<object>()), saveMatchFact: api.saveMatchFact }))
vi.mock("@/lib/api/dating/dashboard", async (original) => ({ ...(await original<object>()), likeFromSecondLook: api.likeFromSecondLook }))
vi.mock("@/lib/api/dating/leads", async (original) => ({ ...(await original<object>()), loadForgottenToo: api.loadForgottenToo, forgetLead: api.forgetLead }))

import { drawnChat, drawnLead, drawnMatch, drawnMessage } from "@/components/dating/fixtures/drawn"
import { drawnDating, InDating } from "@/components/dating/fixtures/in-dating"
import { LeadRecord, type LeadTab } from "@/components/dating/lead-record"
import { FactTags } from "@/components/dating/lead-tags"
import { appsOnPhone } from "@/components/dating/phone-apps"
import { ReplyBox } from "@/components/dating/reply-box"
import type { Dating } from "@/components/dating/use-dating"
import type { OpenLead } from "@/components/dating/use-open-lead"
import type { Sending } from "@/components/dating/use-sending"
import { useVisiblePolling } from "@/components/dating/use-visible-polling"
import type { DatingDashboard, MatchDetail, ProfileDetail } from "@/lib/api/dating/dashboard"
import type { ForgottenToo } from "@/lib/api/dating/leads"
import type { LeadListItem } from "@/lib/dating/leads"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

/**
 * What a browser would show of task "features/08-dashboard-polish" where the
 * local data has nothing to show it with: no real chat holds an AI
 * draft, no phone is paired and no lead fails to open. Drawn by the real
 * components with the data the dashboard sends.
 */

const at = new Date("2099-01-01T19:00:00Z")

/** Vera with a draft waiting and one thing she said. */
const match = (over: Partial<MatchDetail> = {}) =>
  drawnMatch({ draft: "The AI's own line.", draftMadeAt: at, facts: [{ id: "f1", text: "Her sourdough starter is called Gerald", edited: false }], ...over })

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>
let dating: Dating

async function mount(element: React.ReactElement) {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root.render(<InDating dating={dating}>{element}</InDating>))
}

beforeEach(() => {
  // The header's dot measures its point, which jsdom can't.
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
  dating = drawnDating()
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
  // Words typed and not sent are kept for the tab, which is one here for every test.
  window.sessionStorage.clear()
  vi.useRealTimers()
  vi.clearAllMocks()
})

function text(): string {
  return (host.textContent ?? "").replace(/\s+/g, " ")
}

function button(name: string): HTMLButtonElement {
  const found = [...host.querySelectorAll("button")].find((item) => (item.textContent ?? "").trim().startsWith(name))
  if (!found) throw new Error(`No button "${name}" in: ${text()}`)
  return found
}

/** Types into a box the way a browser does, so React hears it. */
async function type(box: HTMLTextAreaElement | HTMLInputElement, value: string) {
  const proto = box instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(box, value)
    box.dispatchEvent(new Event("input", { bubbles: true }))
  })
}

async function click(target: HTMLElement) {
  await act(async () => target.click())
}

async function key(target: HTMLElement, init: KeyboardEventInit) {
  await act(async () => {
    target.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init }))
  })
}

describe("the reply box", () => {
  const onSend = vi.fn(async () => true)
  const box = (shown: MatchDetail) => <ReplyBox match={shown} chat={drawnChat()} shown actions={[]} onMove={vi.fn()} onSend={onSend} onChat={vi.fn()} />

  it("brings back what was typed with Undo after Use this (part 25)", async () => {
    await mount(box(match()))
    const field = host.querySelector("textarea") as HTMLTextAreaElement
    await type(field, "my own words")
    await click(button("Use this"))
    expect(field.value).toBe("The AI's own line.")
    await click(button("Undo"))
    expect(field.value).toBe("my own words")
    // One Undo.
    expect(text()).not.toContain("Undo")
  })

  it("offers no Undo when the box was empty, since there is nothing to bring back", async () => {
    await mount(box(match()))
    await click(button("Use this"))
    expect(text()).not.toContain("Undo")
  })

  it("sends on Cmd+Enter and on Ctrl+Enter, and leaves Enter alone a new line (part 29)", async () => {
    await mount(box(match()))
    const field = host.querySelector("textarea") as HTMLTextAreaElement
    await type(field, "see you at seven")
    await key(field, { key: "Enter" })
    expect(onSend).not.toHaveBeenCalled()
    await key(field, { key: "Enter", metaKey: true })
    expect(onSend).toHaveBeenCalledWith("see you at seven", { at: null, english: "", photo: null })
    await type(field, "and bring the dog")
    await key(field, { key: "Enter", ctrlKey: true })
    expect(onSend).toHaveBeenLastCalledWith("and bring the dog", { at: null, english: "", photo: null })
  })

  it("says a sample reaches no phone, in a line and not an error (part 35)", async () => {
    await mount(box(match({ sample: true })))
    expect(text()).toContain("This is a sample. Nothing reaches a phone.")
  })

  it("opens the app's own settings from the line under a draft that sends itself (part 38)", async () => {
    await mount(box(match({ draftSendAt: at, draftAutomate: true })))
    expect(text()).toContain("switch it off in the Tinder settings.")
    await click(button("Tinder settings"))
    expect(dating.openAppSettings).toHaveBeenCalledWith("tinder")
  })
})

describe("What they told you", () => {
  const tags = (shown: MatchDetail) => <FactTags match={shown} deleted={[]} setDeleted={vi.fn()} />
  const leave = (box: HTMLElement) => act(async () => box.dispatchEvent(new FocusEvent("focusout", { bubbles: true })))

  it("shuts a tag's box on Escape and keeps the tag as it was (part 31)", async () => {
    await mount(tags(match()))
    await click(host.querySelector('[aria-label^="Change"]') as HTMLElement)
    const box = host.querySelector("input") as HTMLInputElement
    await type(box, "Something else")
    await key(box, { key: "Escape" })
    expect(host.querySelector("input")).toBeNull()
    expect(text()).toContain("Her sourdough starter is called Gerald")
    expect(api.saveMatchFact).not.toHaveBeenCalled()
    expect(text()).toContain("Add a fact")
  })

  it("shows what a joined person said on both apps, and saves a fact in the chat it is from once its box is left", async () => {
    await mount(tags(match({ otherFacts: [{ matchId: "m2", app: "facebook", facts: [{ id: "f2", text: "Allergic to cats", edited: false }] }] })))
    expect(text()).toContain("Her sourdough starter is called Gerald")
    expect(text()).toContain("Allergic to cats")
    await click(host.querySelector('[aria-label*="Allergic to cats"]') as HTMLElement)
    const box = host.querySelector("input") as HTMLInputElement
    await type(box, "Allergic to dogs")
    await leave(box)
    expect(api.saveMatchFact).toHaveBeenCalledWith("m2", "f2", "Allergic to dogs")
  })
})

const vera = drawnLead()

/** The open lead, as the list hands it over. */
function leadRecord({ lead = vera, tab = "chat", ...over }: { lead?: LeadListItem; tab?: LeadTab } & Partial<OpenLead> = {}) {
  const open: OpenLead = { profile: null, match: null, chat: over.match?.chats[0], chatId: null, place: lead.places[0] ?? null, pick: null, setPick: vi.fn(), loading: false, error: null, active: false, prefetch: vi.fn(), ...over }
  const sending = { sentNow: [], typeHere: false, undoHere: vi.fn(), undo: vi.fn(), send: vi.fn() } as unknown as Sending
  const gone = async (_lead: LeadListItem, job: () => Promise<void>) => {
    await job()
    return true
  }
  return <LeadRecord key={lead.id} lead={lead} open={open} tools={{ dating, gone, moved: vi.fn(), dateSet: vi.fn() }} sending={sending} tab={tab} onTab={vi.fn()} />
}

describe("a Second Look card's foot", () => {
  const lena = { ...vera, app: "facebook" as const, apps: ["facebook" as const], name: "Lena", matchId: null, profileId: "m1", status: "passed" as const, swipe: "pass" as const, waiting: "second-look" as const, secondLook: true, places: [] }
  const like = () => [...host.querySelectorAll("button")].find((button) => button.textContent?.trim() === "Like")

  it("likes them on Facebook's Second Look", async () => {
    await mount(leadRecord({ lead: lena }))
    await click(like() as HTMLElement)
    expect(api.likeFromSecondLook).toHaveBeenCalledWith("m1")
  })

  it("is gone once the card is off Second Look", async () => {
    await mount(leadRecord({ lead: { ...lena, waiting: null, secondLook: false } }))
    expect(like()).toBeUndefined()
  })
})

describe("somebody already swiped here (features/14, part 5)", () => {
  const at = new Date(2099, 11, 3, 12)
  const card: ProfileDetail = {
    ...({ photoIds: [], instagramPhotoIds: [], sections: [], handles: {}, mutualNames: [], sharedGroups: [], read: [], dealbreakers: [], seenOn: null } as unknown as ProfileDetail),
    id: "p1",
    app: "tinder",
    source: "card",
    name: "Vera",
    flags: [],
    swipe: "none",
    readAt: at,
  }
  it.each([
    [{ outcome: "passed", flags: ["passed_here"], swipe: "pass" }, "You passed them here on Dec 3. Passed again."],
    [{ outcome: "liked", flags: ["liked_here"], swipe: "like" }, "You liked them here on Dec 3. Liked again."],
    [{ outcome: "liked", flags: ["known_person"], swipe: "pass" }, "You liked them here on Dec 3."],
    [{ outcome: "matched", flags: [], swipe: "none" }, "You matched with them here on Dec 3. Like or Pass is yours; the AI leaves it."],
  ])("says what came of them before: %o", async ({ outcome, flags, swipe }, words) => {
    vi.useFakeTimers({ now: new Date(2099, 11, 25, 12), toFake: ["Date"] })
    const profile = { ...card, flags, swipe, before: { outcome, at } } as ProfileDetail
    await mount(leadRecord({ lead: { ...vera, matchId: null, profileId: "p1", places: [] }, profile }))
    const line = [...host.querySelectorAll("p")].find((one) => one.textContent?.startsWith("You "))
    expect(line?.textContent).toBe(words)
    vi.useRealTimers()
  })
})

describe("Forget this person, on somebody who came round again", () => {
  const earlier: ForgottenToo = { cardId: "c1", app: "tinder", name: "Vera", age: 28, photoId: null, photosForgotten: true, swipe: "pass", matched: false, messages: 0, at: new Date(2098, 11, 3, 12) }
  // The menu and the window are drawn outside the panel.
  const page = () => (document.body.textContent ?? "").replace(/\s+/g, " ")
  const press = (words: string) => click([...document.body.querySelectorAll<HTMLElement>("button")].filter((each) => each.textContent?.trim() === words).at(-1) as HTMLElement)
  const ask = async () => {
    await click(host.querySelector('[aria-label="More for this lead"]') as HTMLElement)
    await press("Forget this person")
  }
  const dropdown = () => document.body.querySelector("[role=dialog]")
  const draw = (element: React.ReactElement) => act(async () => root.render(<InDating dating={dating}>{element}</InDating>))

  it("shows every other card that goes too, and deletes nothing before the click", async () => {
    api.loadForgottenToo.mockResolvedValueOnce([{ ...earlier, cardId: "c2", photosForgotten: false, matched: true, messages: 1 }, earlier])
    await mount(leadRecord())
    await ask()
    expect(page()).toContain("Date has 2 other cards of Vera, and deletes them too. If one is somebody else, click Cancel.")
    expect(page()).toMatch(/Vera, 28Matched on Tinder, Dec 3, 2098, 1 messageVera, 28Passed on Tinder, Dec 3, 2098Photos deleted after 30 days\./)
    expect(api.forgetLead).not.toHaveBeenCalled()
    await press("Forget this person")
    expect(api.forgetLead).toHaveBeenCalledWith([{ cardId: null, matchId: "m1" }])
    expect(dropdown()).toBeNull()
  })

  it("says nothing of other cards when there are none, and asks nothing when they could not be read", async () => {
    api.loadForgottenToo.mockResolvedValueOnce([])
    await mount(leadRecord())
    await ask()
    expect(page()).toContain("Forget Vera?")
    expect(page()).not.toContain("other card")
    await press("Cancel")
    // Cancel went back to the ⋮'s list.
    dating = drawnDating({ fetchIt: async () => null })
    await draw(leadRecord())
    await press("Forget this person")
    expect(page()).not.toContain("Forget Vera?")
  })

  it("never opens when another lead was opened before the answer came, on that one or once back", async () => {
    let answer: (others: ForgottenToo[]) => void = () => {}
    api.loadForgottenToo.mockReturnValueOnce(new Promise<ForgottenToo[]>((done) => (answer = done)))
    await mount(leadRecord())
    await ask()
    await draw(leadRecord({ lead: { ...vera, id: "m2", matchId: "m2", name: "Ava" } }))
    await act(async () => answer([earlier]))
    expect(page()).not.toMatch(/Forget (Vera|Ava)\?/)
    await draw(leadRecord())
    expect(page()).not.toMatch(/Forget (Vera|Ava)\?/)
  })
})

describe("the lead's header", () => {
  it("has the apps and the day under the name, and how they stand on the dot", async () => {
    await mount(leadRecord({ lead: { ...vera, app: "facebook", apps: ["facebook"], places: [{ ...vera.places[0], app: "facebook" }], changedAt: new Date("2025-10-22T12:00:00Z") } }))
    expect(text()).toMatch(/Facebook Dating, matched Oct 22, 2025/)
    expect(host.querySelector('[aria-label*="Chatting"]')).not.toBeNull()
  })

  it("turns the dot orange and says why, while something needs a look", async () => {
    await mount(leadRecord({ match: match({ draft: "", flagged: "missing_fact", askQuestion: "Do you have a dog?" }) }))
    await click(host.querySelector('[aria-label="Status: Chatting, needs a look"]') as HTMLElement)
    expect(document.querySelector("[data-slot=record-status-tip]")?.textContent).toContain("The AI asks: Do you have a dog?")
  })
})

describe("the Chat tab (features/11)", () => {
  const said = drawnMessage
  const open = (over: Partial<MatchDetail>) => {
    const shown = match({ draft: "", ...over })
    return leadRecord({ match: shown })
  }

  it("puts a message that did not go back in the box, keeps what the box held behind Undo, and never offers one that may have gone (part 3)", async () => {
    await mount(open({ messages: [said("1", { direction: "out", sentBy: "member", text: "see you at seven", status: "unsure" })] }))
    expect(text()).not.toContain("Put it back in the box")
    act(() => root.unmount())
    host.remove()
    await mount(open({ messages: [said("1", { direction: "out", sentBy: "member", text: "see you at seven", status: "failed", error: "The phone went away." })] }))
    const field = host.querySelector("textarea") as HTMLTextAreaElement
    await type(field, "something else")
    await click(button("Put it back in the box"))
    expect(field.value).toBe("see you at seven")
    await click(button("Undo"))
    expect(field.value).toBe("something else")
  })

  it("leaves somebody reading older messages where they are, with New message to go down (part 13)", async () => {
    const draw = (messages: MatchDetail["messages"]) => act(async () => root.render(<InDating dating={dating}>{open({ messages })}</InDating>))
    await mount(open({ messages: [said("1"), said("2")] }))
    const scroller = host.querySelector('[aria-label="Chat"]')?.closest("[data-slot=scroll-area-viewport]") as HTMLElement
    Object.defineProperties(scroller, { scrollHeight: { value: 1_000, configurable: true }, clientHeight: { value: 300, configurable: true } })
    const scrollTo = (top: number) =>
      act(async () => {
        scroller.scrollTop = top
        scroller.dispatchEvent(new Event("scroll"))
      })
    const offered = () => text().includes("New message")

    await scrollTo(700)
    await draw([said("1"), said("2"), said("3")])
    expect(scroller.scrollTop).toBe(1_000)

    await scrollTo(100)
    expect(offered()).toBe(false)
    await draw([said("1"), said("2"), said("3"), said("4")])
    expect(scroller.scrollTop).toBe(100)
    expect(offered()).toBe(true)
    await scrollTo(700)
    expect(offered()).toBe(false)

    // The member's own Send always goes down.
    await scrollTo(100)
    await draw([said("1"), said("5", { direction: "out", sentBy: "member" })])
    expect(scroller.scrollTop).toBe(1_000)
  })
})

describe("a lead that fails to open", () => {
  it("says why and has Try again (part 21)", async () => {
    await mount(leadRecord({ error: "That match is gone." }))
    expect(text()).toContain("That match is gone.")
    await click(button("Try again"))
    expect(dating.reload).toHaveBeenCalledTimes(1)
  })
})

describe("the Phone card's apps", () => {
  const onPhone = (app: "tinder" | "facebook", phoneId: string | null) => ({ app, phoneId }) as DatingDashboard["apps"][number]

  it("shows one app alone when the other runs on another phone (part 41)", () => {
    const apps = [onPhone("tinder", "phone-1"), onPhone("facebook", "phone-2")]
    expect(appsOnPhone({ apps }, "phone-1").map((app) => app.app)).toEqual(["tinder"])
  })

  it("shows both once they share the phone", () => {
    const apps = [onPhone("tinder", "phone-1"), onPhone("facebook", "phone-1")]
    expect(appsOnPhone({ apps }, "phone-1").map((app) => app.app)).toEqual(["tinder", "facebook"])
  })
})

describe("reading again while the tab is hidden", () => {
  function Reader({ read }: { read: () => Promise<void> }) {
    useVisiblePolling(read, 1_000)
    return null
  }

  function setHidden(hidden: boolean) {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden })
    document.dispatchEvent(new Event("visibilitychange"))
  }

  it("stops asking, and asks at once when the tab shows again (part 42)", async () => {
    vi.useFakeTimers()
    const read = vi.fn(async () => {})
    await mount(<Reader read={read} />)
    expect(read).toHaveBeenCalledTimes(1)
    await act(async () => vi.advanceTimersByTimeAsync(1_000))
    expect(read).toHaveBeenCalledTimes(2)

    await act(async () => setHidden(true))
    await act(async () => vi.advanceTimersByTimeAsync(20_000))
    expect(read).toHaveBeenCalledTimes(2)

    await act(async () => setHidden(false))
    expect(read).toHaveBeenCalledTimes(3)
    await act(async () => vi.advanceTimersByTimeAsync(1_000))
    expect(read).toHaveBeenCalledTimes(4)
  })
})
