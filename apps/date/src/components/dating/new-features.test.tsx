// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: vi.fn(), dismissErrorToast: vi.fn() }))
const teachAppButton = vi.hoisted(() => vi.fn(async (_app: string, _button: string, _box: number) => {}))
vi.mock("@/lib/api/dating/phone", () => ({ teachAppButton }))

import { DateBriefCard } from "@/components/dating/chat-cards"
import { MissingButtons } from "@/components/dating/missing-buttons"
import { StopsCard } from "@/components/dating/phone-panel"
import { ReplyBox, type ReplyActions } from "@/components/dating/reply-box"
import { NoAboutMeDialog, PauseDialog, SendDraftsDialog } from "@/components/dating/swiping-dialogs"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { MatchDetail } from "@/lib/api/dating/dashboard"
import { asksHowItWent, draftsToSend, type LeadListItem } from "@/lib/dating/leads"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

/**
 * What a browser would show of task "features/10-thirty-four-new-features"
 * where the local data has nothing to show it with: no real chat holds an AI
 * draft, no app has a button missing and nothing has stopped swiping. Drawn
 * by the real components with the data the dashboard sends.
 */

const HOUR = 60 * 60 * 1000
const ago = (hours: number) => new Date(Date.now() - hours * HOUR)

function match(over: Partial<MatchDetail> = {}): MatchDetail {
  return {
    id: "m1",
    app: "tinder",
    theirName: "Vera",
    photoId: null,
    matchedAt: ago(100),
    messages: [],
    draft: "",
    draftMadeAt: null,
    draftSendAt: null,
    draftProposesDate: false,
    flagged: null,
    askQuestion: "",
    aiError: "",
    draftHeld: false,
    aiBusy: false,
    dateProposedAt: null,
    unmatchedAt: null,
    messagesFromThem: 4,
    messagesFromUs: 4,
    draftKind: "reply",
    draftChoices: [],
    facts: [],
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

function replyActions(): ReplyActions {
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

beforeEach(() => {
  // The pictures are fetched by address; the test has none to give.
  vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 404 })))
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

/** The whole page, since a window is drawn outside the element that opens it. */
const text = () => (document.body.textContent ?? "").replace(/\s+/g, " ")
const buttons = () => [...document.body.querySelectorAll("button")]

function button(name: string): HTMLButtonElement {
  const found = buttons().find((item) => (item.getAttribute("aria-label") ?? item.textContent ?? "").trim().startsWith(name))
  if (!found) throw new Error(`No button "${name}" in: ${text()}`)
  return found
}

const click = (target: HTMLElement) => act(async () => target.click())

describe("the date's card", () => {
  const card = (over: Partial<MatchDetail>, on: { onOutcome?: () => void; onWriteAgain?: () => void } = {}) => (
    <DateBriefCard
      match={match({ dateAcceptedAt: ago(50), ...over })}
      calendarConnected={false}
      busy={null}
      onPlan={vi.fn()}
      onOpenPhoto={vi.fn()}
      onOutcome={on.onOutcome ?? vi.fn()}
      onWriteAgain={on.onWriteAgain ?? vi.fn()}
    />
  )

  it("asks how it went from three hours after its time, with the three answers (part 1)", async () => {
    expect(asksHowItWent(match({ dateAcceptedAt: ago(50), dateAt: ago(2) }))).toBe(false)
    expect(asksHowItWent(match({ dateAcceptedAt: ago(50), dateAt: ago(4) }))).toBe(true)
    // Nothing to ask once they unmatched, or once it is answered.
    expect(asksHowItWent(match({ dateAcceptedAt: ago(50), dateAt: ago(4), unmatchedAt: ago(1) }))).toBe(false)
    expect(asksHowItWent(match({ dateAcceptedAt: ago(50), dateAt: ago(4), dateOutcome: "well" }))).toBe(false)

    const answer = vi.fn()
    await mount(card({ dateAt: ago(4) }, { onOutcome: answer }))
    expect(text()).toContain("How did it go?")
    expect(buttons().map((item) => item.textContent?.trim())).toEqual(expect.arrayContaining(["Went well", "No spark", "Didn't happen"]))
    await click(button("No spark"))
    expect(answer).toHaveBeenCalledWith("no_spark")
  })

  it("is gone after No spark and Didn't happen", async () => {
    await mount(card({ dateAt: ago(40), dateOutcome: "no_spark" }))
    expect(host.textContent).toBe("")
    await act(async () => root.render(<TooltipProvider>{card({ dateAt: ago(40), dateOutcome: "missed" })}</TooltipProvider>))
    expect(host.textContent).toBe("")
  })

  it("says why the three lines failed, and writes them again on a click (part 4)", async () => {
    const again = vi.fn()
    await mount(card({ briefLines: ["Vera climbs."], briefMadeAt: ago(3), briefError: "The AI did not answer." }, { onWriteAgain: again }))
    expect(text()).toContain("The AI did not answer.")
    await click(button("Write it again"))
    expect(again).toHaveBeenCalledTimes(1)
  })
})

describe("the draft in the reply box", () => {
  it("rewrites the draft it is showing in the tone clicked (part 7)", async () => {
    const actions = replyActions()
    await mount(<ReplyBox match={match({ draft: "First draft.", draftChoices: ["Second draft."] })} automate={false} busy={null} actions={actions} />)
    await click(button("Next"))
    await click(button("Funnier"))
    expect(actions.tone).toHaveBeenCalledWith("funnier", "Second draft.")
  })

  it("says why a draft waits for Send though automate is on (parts 2 and 3)", async () => {
    await mount(<ReplyBox match={match({ draft: "Thursday or Saturday?", draftHeld: true })} automate busy={null} actions={replyActions()} />)
    expect(text()).toContain("This draft names a day. It waits for your Send.")
    await act(async () =>
      root.render(
        <TooltipProvider>
          <ReplyBox match={match({ draft: "Still on for tonight?", draftHeld: true, draftKind: "confirm" })} automate busy={null} actions={replyActions()} />
        </TooltipProvider>
      )
    )
    expect(text()).toContain("This draft confirms your date. It waits for your Send.")
  })
})

function lead(over: Partial<LeadListItem>): LeadListItem {
  return {
    app: "tinder",
    apps: ["tinder"],
    halves: [],
    id: "l1",
    profileId: null,
    matchId: "l1",
    name: "Vera",
    age: 29,
    photoId: null,
    score: null,
    swipe: "none",
    swipedBy: null,
    status: "chatting",
    overWhy: null,
    waiting: "draft",
    lastLine: "",
    lastLineOurs: false,
    movedToText: false,
    changedAt: ago(1),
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
    ...over,
  }
}

describe("Send drafts (part 12)", () => {
  it("sends only a ticked chat with a draft the phone may send, and says what it left out", () => {
    const ticked = [
      lead({ id: "a", matchId: "a", name: "Ana", draft: "Hi Ana" }),
      lead({ id: "b", matchId: "b" }),
      lead({ id: "c", matchId: "c", waiting: "flag", draft: "No" }),
      lead({ id: "d", matchId: "d", sample: true, draft: "No" }),
      lead({ id: "e", matchId: "e", status: "over", draft: "No" }),
      // A card with no chat yet is not a chat left out.
      lead({ id: "f", matchId: null, profileId: "f" }),
    ]
    const { drafts, skipped } = draftsToSend(ticked)
    expect(drafts).toEqual([{ matchId: "a", name: "Ana", text: "Hi Ana" }])
    expect(skipped).toBe("1 with no draft waiting, 1 flagged, 1 sample, 1 over")
  })

  it("shows every draft's words before the phone gets them", async () => {
    const send = vi.fn()
    await mount(<SendDraftsDialog ticked={[lead({ draft: "Hi Vera" }), lead({ id: "l2", matchId: "l2", name: "Ana", draft: "Hi Ana" })]} busy={false} onClose={vi.fn()} onSend={send} />)
    expect(text()).toContain("Send these 2 drafts?")
    expect(text()).toContain("Hi Vera")
    expect(send).not.toHaveBeenCalled()
    await click(button("Send drafts"))
    expect(send.mock.calls[0][0]).toHaveLength(2)
  })
})

describe("the small windows about swiping", () => {
  it("pauses until Resume, or until the day picked (part 23)", async () => {
    const pause = vi.fn()
    await mount(<PauseDialog what="tinder" busy={false} onClose={vi.fn()} onPause={pause} />)
    expect(text()).toContain("Pause Tinder until when?")
    await click(button("Pause until I resume"))
    expect(pause).toHaveBeenLastCalledWith("tinder", "")

    const free = () => [...document.body.querySelectorAll<HTMLButtonElement>("[role=gridcell] button")].filter((item) => !item.disabled)
    // On the last day of a month every day it has left is gone.
    if (!free().length) await click(button("Go to the Next Month"))
    await click(free().at(-1) as HTMLButtonElement)
    await click(button("Pause until "))
    expect(pause.mock.lastCall?.[1]).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it("offers to fill About me in, and starts anyway on a click (part 17)", async () => {
    const start = vi.fn()
    await mount(<NoAboutMeDialog open onClose={vi.fn()} onFillIn={vi.fn()} onStart={start} />)
    expect(text()).toContain("Fill it in")
    await click(button("Start anyway"))
    expect(start).toHaveBeenCalledTimes(1)
  })
})

describe("the Phone panel", () => {
  it("draws a missing button's screen, and asks before a clicked box is kept (part 32)", async () => {
    const act = vi.fn(async (_key: string, work: () => Promise<unknown>) => {
      await work()
      return true
    })
    const missing = [
      {
        button: "send" as const,
        name: "Send button",
        pictureId: "pic",
        screen: {
          width: 1000,
          height: 2000,
          boxes: [
            { text: "", label: "", name: "app:id/send_btn", bounds: [900, 1800, 1000, 1900] as [number, number, number, number] },
            { text: "", label: "", name: "", bounds: [0, 0, 1000, 2000] as [number, number, number, number] },
            { text: "Hello", label: "", name: "", bounds: [0, 100, 500, 200] as [number, number, number, number] },
          ],
        },
      },
    ]
    await mount(<MissingButtons app="tinder" missing={missing} stopped acts={{ busy: null, act, pair: vi.fn(), code: null, openPicture: vi.fn() }} />)
    expect(text()).toContain("Click Tinder's Send button on this picture")
    // A box with no words could not be found again, so it is not one to click.
    expect(host.querySelectorAll("button")).toHaveLength(2)
    const box = button("send_btn")
    expect(box.style.left).toBe("90%")
    expect(box.style.height).toBe("5%")
    await click(box)
    expect(text()).toContain("Use this as the Send button?")
    expect(text()).toContain('"send_btn"')
    expect(teachAppButton).not.toHaveBeenCalled()
    await click(button("Use this"))
    // The box's own place in the picture's list, whatever order they are drawn in.
    expect(teachAppButton).toHaveBeenCalledWith("tinder", "send", 0)
  })

  it("lists what stopped swiping and for how long (part 33)", async () => {
    const at = ago(20)
    await mount(
      <StopsCard
        app="tinder"
        named={false}
        stops={[
          { id: "s2", why: "Out of likes", at: ago(2), startedAt: null },
          { id: "s1", why: "Update required", at, startedAt: new Date(at.getTime() + 3 * HOUR) },
        ]}
      />
    )
    expect(text()).toContain("Stops this week")
    expect(text()).toContain("so far")
    expect(text()).toMatch(/Update required.*, for 3h/)
  })
})
