// @vitest-environment jsdom
import * as React from "react"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"

import { FactTags } from "@/components/dating/chat-cards"
import { LeadPanel, type LeadActions } from "@/components/dating/lead-panel"
import { appsOnPhone } from "@/components/dating/phone-apps"
import { ReplyBox, type ReplyActions } from "@/components/dating/reply-box"
import { useVisiblePolling } from "@/components/dating/use-visible-polling"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { DatingDashboard, MatchDetail } from "@/lib/api/dating/dashboard"
import type { LeadListItem } from "@/lib/dating/leads"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

/**
 * What a browser would show of task "features/08-dashboard-polish" where the
 * local data has nothing to show it with: no real chat holds an AI
 * draft, no phone is paired and no lead fails to open. Drawn by the real
 * components with the data the dashboard sends.
 */

const at = new Date("2099-01-01T19:00:00Z")

function match(over: Partial<MatchDetail> = {}): MatchDetail {
  return {
    id: "m1",
    app: "tinder",
    theirName: "Vera",
    photoId: null,
    matchedAt: at,
    messages: [],
    draft: "The AI's own line.",
    draftMadeAt: at,
    draftSendAt: null,
    draftProposesDate: false,
    flagged: null,
    askQuestion: "",
    aiError: "",
    draftHeld: false,
    aiBusy: false,
    dateProposedAt: null,
    unmatchedAt: null,
    messagesFromThem: 0,
    messagesFromUs: 0,
    draftKind: "reply",
    draftChoices: [],
    facts: [{ id: "f1", text: "Her sourdough starter is called Gerald", edited: false }],
    otherFacts: [],
    memberNote: "",
    aiOff: false,
    endedAt: null,
    endedLine: "",
    movedToTextAt: null,
    unmatchedBy: null,
    nudgedAt: null,
    dateAcceptedAt: null,
    dateAcceptedLine: "",
    theirNumber: "",
    dateAt: null,
    datePlace: "",
    briefLines: [],
    briefMadeAt: null,
    briefError: "",
    dateOutcome: null,
    trend: { trend: "too_early", reason: "" },
    sample: false,
    profile: null,
    pending: [],
    reportedAt: null,
    canReport: false,
    draftWaits: false,
    canUndoDraft: false,
    inGoogleCalendar: false,
    ...over,
  }
}

function replyActions(over: Partial<ReplyActions> = {}): ReplyActions {
  return {
    send: vi.fn(async () => true),
    showThree: vi.fn(async () => true),
    tone: vi.fn(async () => true),
    dismissDraft: vi.fn(async () => true),
    undoDraft: vi.fn(),
    tidy: vi.fn(async () => null),
    setAiDrafts: vi.fn(),
    saveNote: vi.fn(async () => true),
    openRules: vi.fn(),
    ...over,
  }
}

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>

async function mount(element: React.ReactElement) {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root.render(<TooltipProvider>{element}</TooltipProvider>))
}

afterEach(() => {
  act(() => root.unmount())
  host.remove()
  // Words typed and not sent are kept for the tab, which is one here for every test.
  window.sessionStorage.clear()
  vi.useRealTimers()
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
  it("brings back what was typed with Undo after Use this (part 25)", async () => {
    await mount(<ReplyBox match={match()} automate={false} busy={null} actions={replyActions()} />)
    const box = host.querySelector("textarea") as HTMLTextAreaElement
    await type(box, "my own words")
    await click(button("Use this"))
    expect(box.value).toBe("The AI's own line.")
    await click(button("Undo"))
    expect(box.value).toBe("my own words")
    // One Undo, then Tidy is back in its place.
    expect(text()).not.toContain("Undo")
    expect(text()).toContain("Tidy")
  })

  it("offers no Undo when the box was empty, since there is nothing to bring back", async () => {
    await mount(<ReplyBox match={match()} automate={false} busy={null} actions={replyActions()} />)
    await click(button("Use this"))
    expect(text()).not.toContain("Undo")
  })

  it("sends on Cmd+Enter and on Ctrl+Enter, and leaves Enter alone a new line (part 29)", async () => {
    const actions = replyActions()
    await mount(<ReplyBox match={match()} automate={false} busy={null} actions={actions} />)
    const box = host.querySelector("textarea") as HTMLTextAreaElement
    await type(box, "see you at seven")
    await key(box, { key: "Enter" })
    expect(actions.send).not.toHaveBeenCalled()
    await key(box, { key: "Enter", metaKey: true })
    expect(actions.send).toHaveBeenCalledWith("see you at seven")
    await type(box, "and bring the dog")
    await key(box, { key: "Enter", ctrlKey: true })
    expect(actions.send).toHaveBeenLastCalledWith("and bring the dog")
  })

  it("says a sample reaches no phone, in a line and not an error (part 35)", async () => {
    await mount(<ReplyBox match={match({ sample: true })} automate={false} busy={null} actions={replyActions()} />)
    expect(text()).toContain("This is a sample. Nothing reaches a phone.")
  })

  it("opens Rules from the line under a draft that sends itself (part 38)", async () => {
    const actions = replyActions()
    await mount(<ReplyBox match={match({ draftSendAt: at })} automate busy={null} actions={actions} />)
    expect(text()).toContain("switch automate off in Rules.")
    await click(button("Rules"))
    expect(actions.openRules).toHaveBeenCalledTimes(1)
  })
})

describe("What they told you", () => {
  it("shuts a tag's box on Escape and keeps the tag as it was (part 31)", async () => {
    const save = vi.fn(async () => true)
    await mount(<FactTags match={match()} deleted={[]} onSave={save} onDelete={vi.fn(async () => true)} onRestore={vi.fn(async () => true)} />)
    await click(host.querySelector('[aria-label^="Change"]') as HTMLElement)
    const box = host.querySelector("input") as HTMLInputElement
    await type(box, "Something else")
    await key(box, { key: "Escape" })
    expect(host.querySelector("input")).toBeNull()
    expect(text()).toContain("Her sourdough starter is called Gerald")
    expect(save).not.toHaveBeenCalled()
    expect(text()).toContain("Add a fact")
  })

  it("shows what a joined person said on both apps, and changes a fact in the chat it is from", async () => {
    const save = vi.fn(async () => true)
    const joined = match({ otherFacts: [{ matchId: "m2", app: "facebook", facts: [{ id: "f2", text: "Allergic to cats", edited: false }] }] })
    await mount(<FactTags match={joined} deleted={[]} onSave={save} onDelete={vi.fn(async () => true)} onRestore={vi.fn(async () => true)} />)
    expect(text()).toContain("Her sourdough starter is called Gerald")
    expect(text()).toContain("Allergic to cats")
    await click(host.querySelector('[aria-label*="Allergic to cats"]') as HTMLElement)
    const box = host.querySelector("input") as HTMLInputElement
    await type(box, "Allergic to dogs")
    await act(async () => box.closest("form")?.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })))
    expect(save).toHaveBeenCalledWith("m2", "f2", "Allergic to dogs")
  })
})

const vera: LeadListItem = {
  app: "tinder",
  apps: ["tinder"],
  halves: [],
  id: "m1",
  profileId: null,
  matchId: "m1",
  name: "Vera",
  age: 29,
  photoId: null,
  score: null,
  swipe: "none",
  swipedBy: null,
  status: "chatting",
  overWhy: null,
  waiting: null,
  lastLine: "",
  lastLineOurs: false,
  movedToText: false,
  changedAt: at,
  unreadCount: 0,
  trend: "too_early",
  dateAccepted: false,
  dateAt: null,
  datePlace: "",
  sample: false,
  source: null,
  laterUntil: null,
  starred: false,
  canPutOff: true,
  secondLook: false,
  draft: "",
}

function leadPanel(over: Partial<React.ComponentProps<typeof LeadPanel>> = {}) {
  return (
    <LeadPanel
      lead={vera}
      loading={false}
      error={null}
      onRetry={vi.fn()}
      profile={null}
      match={null}
      chatApp={null}
      onChatApp={vi.fn()}
      automate={false}
      likeAbove={70}
      calendarConnected={false}
      swipeable={false}
      secondLook={false}
      busy={null}
      actions={{} as LeadActions}
      {...over}
    />
  )
}

describe("a Second Look card's foot", () => {
  const lena: LeadListItem = { ...vera, app: "facebook", apps: ["facebook"], name: "Lena", matchId: null, profileId: "m1", status: "passed", waiting: "second-look", secondLook: true }
  const like = () => [...host.querySelectorAll("button")].find((button) => button.textContent?.trim() === "Like")

  it("likes them on Facebook's Second Look", async () => {
    const likeFromSecondLook = vi.fn()
    await mount(leadPanel({ lead: lena, secondLook: true, actions: { likeFromSecondLook } as unknown as LeadActions }))
    expect(host.textContent).toContain("Passed by the AI, score -")
    await click(like() as HTMLElement)
    expect(likeFromSecondLook).toHaveBeenCalled()
  })

  it("is gone once the card is off Second Look", async () => {
    await mount(leadPanel({ lead: { ...lena, waiting: null, secondLook: false } }))
    expect(like()).toBeUndefined()
  })
})

describe("the lead's header", () => {
  it("says the status before the app in a narrow panel, where a long app name would cut it off, and keeps a month's capital", async () => {
    await mount(leadPanel({ lead: { ...vera, app: "facebook", apps: ["facebook"], changedAt: new Date("2025-10-22T12:00:00Z") } }))
    const line = host.querySelector("h2")?.nextElementSibling as HTMLElement
    const [narrow, wide] = [...line.children].map((part) => part.textContent ?? "")
    expect(narrow).toBe("Chatting, Facebook Dating")
    expect(wide).toMatch(/^Facebook Dating, matched 22 Oct 2025 /)
  })
})

describe("the Chat tab (features/11)", () => {
  const said = (id: string, over: Partial<MatchDetail["messages"][number]> = {}) => ({ id, direction: "in" as const, sentBy: "them" as const, kind: "text" as const, text: `line ${id}`, status: "sent" as const, error: "", sentAt: at, createdAt: at, ...over })
  const open = (over: Partial<MatchDetail>) => leadPanel({ match: match({ draft: "", ...over }) })

  it("puts a message that did not go back in the box, keeps what the box held behind Undo, and never offers one that may have gone (part 3)", async () => {
    await mount(open({ messages: [said("1", { direction: "out", sentBy: "member", text: "see you at seven", status: "unsure" })] }))
    expect(text()).not.toContain("Put it back in the box")
    act(() => root.unmount())
    host.remove()
    await mount(open({ messages: [said("1", { direction: "out", sentBy: "member", text: "see you at seven", status: "failed", error: "The phone went away." })] }))
    const box = host.querySelector("textarea") as HTMLTextAreaElement
    await type(box, "something else")
    await click(button("Put it back in the box"))
    expect(box.value).toBe("see you at seven")
    await click(button("Undo"))
    expect(box.value).toBe("something else")
  })

  it("leaves somebody reading older messages where they are, with New message to go down (part 13)", async () => {
    const draw = (messages: MatchDetail["messages"]) => act(async () => root.render(<TooltipProvider>{open({ messages })}</TooltipProvider>))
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
    const retry = vi.fn()
    await mount(leadPanel({ error: "That match is gone.", onRetry: retry }))
    expect(text()).toContain("That match is gone.")
    await click(button("Try again"))
    expect(retry).toHaveBeenCalledTimes(1)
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
