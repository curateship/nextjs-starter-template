// @vitest-environment jsdom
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
 * local profiles have nothing to show it with: no real chat holds an AI
 * draft, no phone is paired and no lead fails to open. Drawn by the real
 * components with the data the dashboard sends.
 */

const at = new Date("2099-01-01T19:00:00Z")

function match(over: Partial<MatchDetail> = {}): MatchDetail {
  return {
    id: "m1",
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
    aiBusy: false,
    dateProposedAt: null,
    unmatchedAt: null,
    messagesFromThem: 0,
    messagesFromUs: 0,
    draftKind: "reply",
    draftChoices: [],
    facts: [{ id: "f1", text: "Her sourdough starter is called Gerald", edited: false }],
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
    trend: { trend: "too_early", reason: "" },
    sample: false,
    profile: null,
    pending: [],
    reportedAt: null,
    canReport: false,
    ...over,
  }
}

function replyActions(over: Partial<ReplyActions> = {}): ReplyActions {
  return {
    send: vi.fn(async () => true),
    showThree: vi.fn(),
    dismissDraft: vi.fn(),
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
    await mount(<FactTags match={match()} onSave={save} onDelete={vi.fn(async () => true)} />)
    await click(host.querySelector('[aria-label^="Change"]') as HTMLElement)
    const box = host.querySelector("input") as HTMLInputElement
    await type(box, "Something else")
    await key(box, { key: "Escape" })
    expect(host.querySelector("input")).toBeNull()
    expect(text()).toContain("Her sourdough starter is called Gerald")
    expect(save).not.toHaveBeenCalled()
    expect(text()).toContain("Add a fact")
  })
})

describe("a lead that fails to open", () => {
  it("says why and has Try again (part 21)", async () => {
    const lead: LeadListItem = {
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
      changedAt: at,
      unreadCount: 0,
      trend: "too_early",
      dateAccepted: false,
      dateAt: null,
      datePlace: "",
      sample: false,
      source: null,
    }
    const retry = vi.fn()
    await mount(
      <LeadPanel
        app="tinder"
        lead={lead}
        loading={false}
        error="That match is gone."
        onRetry={retry}
        profile={null}
        match={null}
        automate={false}
        likeAbove={70}
        calendarConnected={false}
        secondLook={false}
        busy={null}
        actions={{} as LeadActions}
      />
    )
    expect(text()).toContain("That match is gone.")
    await click(button("Try again"))
    expect(retry).toHaveBeenCalledTimes(1)
  })
})

describe("the Phone card's apps", () => {
  type Profiles = DatingDashboard["profiles"]
  const profile = (id: string, app: Profiles[number]["app"], phoneId: string | null): Profiles[number] => ({
    id,
    name: id,
    app,
    paused: false,
    phone: phoneId ? { id: phoneId, name: "Pixel 8a", here: true } : null,
    waiting: 0,
    photoId: null,
  })

  it("shows the open profile's app alone when no other profile runs on the phone (part 41)", () => {
    const profiles = [profile("a", "tinder", "phone-1"), profile("b", "facebook", "phone-2")]
    expect(appsOnPhone({ profile: { id: "a", name: "a", app: "tinder", paused: false }, profiles }, "phone-1")).toEqual(["tinder"])
  })

  it("shows both once a second profile runs its app on the same phone", () => {
    const profiles = [profile("a", "tinder", "phone-1"), profile("b", "facebook", "phone-1")]
    expect(appsOnPhone({ profile: { id: "b", name: "b", app: "facebook", paused: false }, profiles }, "phone-1")).toEqual(["tinder", "facebook"])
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
