// @vitest-environment jsdom
import * as React from "react"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"

import { FactTags } from "@/components/dating/chat-cards"
import { drawnChat, drawnLead, drawnMatch, drawnMessage, drawnReplyActions } from "@/components/dating/fixtures/drawn"
import { LeadPanel, type LeadActions } from "@/components/dating/lead-panel"
import { appsOnPhone } from "@/components/dating/phone-apps"
import { ReplyBox } from "@/components/dating/reply-box"
import { useVisiblePolling } from "@/components/dating/use-visible-polling"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { DatingDashboard, MatchDetail, ProfileDetail } from "@/lib/api/dating/dashboard"
import type { ForgottenToo } from "@/lib/api/dating/leads"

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
    await mount(<ReplyBox match={match()} chat={drawnChat()} busy={null} actions={drawnReplyActions()} onChat={vi.fn()} />)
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
    await mount(<ReplyBox match={match()} chat={drawnChat()} busy={null} actions={drawnReplyActions()} onChat={vi.fn()} />)
    await click(button("Use this"))
    expect(text()).not.toContain("Undo")
  })

  it("sends on Cmd+Enter and on Ctrl+Enter, and leaves Enter alone a new line (part 29)", async () => {
    const actions = drawnReplyActions()
    await mount(<ReplyBox match={match()} chat={drawnChat()} busy={null} actions={actions} onChat={vi.fn()} />)
    const box = host.querySelector("textarea") as HTMLTextAreaElement
    await type(box, "see you at seven")
    await key(box, { key: "Enter" })
    expect(actions.send).not.toHaveBeenCalled()
    await key(box, { key: "Enter", metaKey: true })
    expect(actions.send).toHaveBeenCalledWith("see you at seven", { at: null, english: "", photo: null })
    await type(box, "and bring the dog")
    await key(box, { key: "Enter", ctrlKey: true })
    expect(actions.send).toHaveBeenLastCalledWith("and bring the dog", { at: null, english: "", photo: null })
  })

  it("says a sample reaches no phone, in a line and not an error (part 35)", async () => {
    await mount(<ReplyBox match={match({ sample: true })} chat={drawnChat()} busy={null} actions={drawnReplyActions()} onChat={vi.fn()} />)
    expect(text()).toContain("This is a sample. Nothing reaches a phone.")
  })

  it("opens Rules from the line under a draft that sends itself (part 38)", async () => {
    const actions = drawnReplyActions()
    await mount(<ReplyBox match={match({ draftSendAt: at, draftAutomate: true })} chat={drawnChat()} busy={null} actions={actions} onChat={vi.fn()} />)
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

const vera = drawnLead()

function leadPanel(over: Partial<React.ComponentProps<typeof LeadPanel>> = {}) {
  return (
    <LeadPanel
      lead={vera}
      loading={false}
      error={null}
      onRetry={vi.fn()}
      profile={null}
      match={null}
      chat={undefined}
      onChat={vi.fn()}
      strangers={[]}
      others={[]}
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
  const lena = { ...vera, app: "facebook" as const, apps: ["facebook" as const], name: "Lena", matchId: null, profileId: "m1", status: "passed" as const, waiting: "second-look" as const, secondLook: true }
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
    [{ outcome: "passed", flags: ["passed_here"], swipe: "pass" }, "You passed them here on December 3. Passed again."],
    [{ outcome: "liked", flags: ["liked_here"], swipe: "like" }, "You liked them here on December 3. Liked again."],
    [{ outcome: "liked", flags: ["known_person"], swipe: "pass" }, "You liked them here on December 3."],
    [{ outcome: "matched", flags: [], swipe: "none" }, "You matched with them here on December 3. Like or Pass is yours; the AI leaves it."],
  ])("says what came of them before: %o", async ({ outcome, flags, swipe }, words) => {
    vi.useFakeTimers({ now: new Date(2099, 11, 25, 12), toFake: ["Date"] })
    const profile = { ...card, flags, swipe, before: { outcome, at } } as ProfileDetail
    await mount(leadPanel({ lead: { ...vera, matchId: null, profileId: "p1" }, profile }))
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
    await click(host.querySelector("[data-more-button]") as HTMLElement)
    await press("Forget this person")
  }
  const draw = (element: React.ReactElement) => act(async () => root.render(<TooltipProvider>{element}</TooltipProvider>))
  const panel = (others: ForgottenToo[] | null, forget = vi.fn(async () => true)) => leadPanel({ actions: { forgottenToo: async () => others, forget } as unknown as LeadActions })

  it("shows every other card that goes too, and deletes nothing before the click", async () => {
    const forget = vi.fn(async () => true)
    await mount(panel([{ ...earlier, cardId: "c2", photosForgotten: false, matched: true, messages: 1 }, earlier], forget))
    await ask()
    expect(page()).toContain("Date has 2 other cards of Vera, and deletes them too. If one is somebody else, click Cancel.")
    expect(page()).toMatch(/Vera, 28Matched on Tinder, 3 Dec 2098, 1 messageVera, 28Passed on Tinder, 3 Dec 2098Photos deleted after 30 days\./)
    expect(forget).not.toHaveBeenCalled()
    await press("Forget this person")
    expect(forget).toHaveBeenCalledOnce()
    expect(document.body.querySelector("[role=dialog]")).toBeNull()
  })

  it("says nothing of other cards when there are none, and asks nothing when they could not be read", async () => {
    await mount(panel([]))
    await ask()
    expect(page()).toContain("Forget Vera?")
    expect(page()).not.toContain("other card")
    await press("Cancel")
    await draw(panel(null))
    await ask()
    expect(document.body.querySelector("[role=dialog]")).toBeNull()
  })

  it("never opens when another lead was opened before the answer came, on that one or once back", async () => {
    let answer: (others: ForgottenToo[]) => void = () => {}
    const actions = { forgottenToo: () => new Promise<ForgottenToo[]>((done) => (answer = done)) } as unknown as LeadActions
    await mount(leadPanel({ actions }))
    await ask()
    await draw(leadPanel({ actions, lead: { ...vera, id: "m2", matchId: "m2", name: "Ava" } }))
    await act(async () => answer([earlier]))
    expect(page()).not.toMatch(/Forget (Vera|Ava)\?/)
    await draw(leadPanel({ actions }))
    expect(page()).not.toMatch(/Forget (Vera|Ava)\?/)
  })
})

describe("the lead's header", () => {
  it("says the status before the app in a narrow panel, where a long app name would cut it off, and keeps a month's capital", async () => {
    await mount(leadPanel({ lead: { ...vera, app: "facebook", apps: ["facebook"], places: [{ ...vera.places[0], app: "facebook" }], changedAt: new Date("2025-10-22T12:00:00Z") } }))
    const line = host.querySelector("h2")?.nextElementSibling as HTMLElement
    const [narrow, wide] = [...line.children].map((part) => part.textContent ?? "")
    expect(narrow).toBe("Chatting, Facebook Dating")
    expect(wide).toMatch(/^Facebook Dating, matched 22 Oct 2025 /)
  })
})

describe("the Chat tab (features/11)", () => {
  const said = drawnMessage
  const open = (over: Partial<MatchDetail>) => {
    const shown = match({ draft: "", ...over })
    return leadPanel({ chat: shown.chats[0], match: shown })
  }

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
