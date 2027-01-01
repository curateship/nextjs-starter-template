// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const api = vi.hoisted(() => ({
  teachAppButton: vi.fn(async (_app: string, _button: string, _box: number) => {}),
  startSwiping: vi.fn(async () => {}),
  saveDateOutcome: vi.fn(async () => ({ googleWords: "" })),
  writeBriefAgain: vi.fn(async () => {}),
  redraftWithTone: vi.fn(async () => {}),
  sendDraftsNow: vi.fn(async () => ({ batchId: "b", sent: ["l1", "l2"], left: 0, skipped: 0, words: "" })),
}))
vi.mock("@/components/settings/use-reported-save-status", () => ({ useReportedSaveStatus: () => vi.fn() }))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: vi.fn(), dismissErrorToast: vi.fn(), useErrorToast: vi.fn() }))
vi.mock("@/lib/api/dating/phone", () => ({ teachAppButton: api.teachAppButton }))
vi.mock("@/lib/api/dating/dashboard", async (original) => ({ ...(await original<object>()), startSwiping: api.startSwiping }))
vi.mock("@/lib/api/dating/chats", async (original) => ({ ...(await original<object>()), saveDateOutcome: api.saveDateOutcome, writeBriefAgain: api.writeBriefAgain, redraftWithTone: api.redraftWithTone }))
vi.mock("@/lib/api/dating/leads", async (original) => ({ ...(await original<object>()), sendDraftsNow: api.sendDraftsNow }))

import { DateCard } from "@/components/dating/date-card"
import { drawnChat, drawnDashboard, drawnLead, drawnMatch, TINDER } from "@/components/dating/fixtures/drawn"
import { drawnDating, InDating, WithQuestions } from "@/components/dating/fixtures/in-dating"
import { leadBulk } from "@/components/dating/lead-bulk"
import { MissingButtons } from "@/components/dating/missing-buttons"
import { StopsCard } from "@/components/dating/phone-cards"
import { ReplyBox } from "@/components/dating/reply-box"
import { StartSwiping } from "@/components/dating/start-swiping"
import type { Dating } from "@/components/dating/use-dating"
import type { RecordAction } from "@/components/shared/record-footer"
import type { RecordsListState } from "@/components/shared/three-panel/records-list"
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

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>
let dating: Dating

const draw = (element: React.ReactElement) => act(async () => root.render(<InDating dating={dating}>{element}</InDating>))

async function mount(element: React.ReactElement) {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await draw(element)
}

beforeEach(() => {
  dating = drawnDating()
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
  const card = (over: Partial<MatchDetail>) => <DateCard match={drawnMatch({ dateAcceptedAt: ago(50), ...over })} asks={{ start: vi.fn(), move: vi.fn(), plan: vi.fn(), outcome: onChange, moved: vi.fn() }} />
  const onChange = vi.fn()

  it("asks how it went from three hours after its time, with the three answers (part 1)", async () => {
    expect(asksHowItWent(drawnMatch({ dateAcceptedAt: ago(50), dateAt: ago(2) }))).toBe(false)
    expect(asksHowItWent(drawnMatch({ dateAcceptedAt: ago(50), dateAt: ago(4) }))).toBe(true)
    // Nothing to ask once they unmatched, or once it is answered.
    expect(asksHowItWent(drawnMatch({ dateAcceptedAt: ago(50), dateAt: ago(4), unmatchedAt: ago(1), gone: true }))).toBe(false)
    expect(asksHowItWent(drawnMatch({ dateAcceptedAt: ago(50), dateAt: ago(4), dateOutcome: "well" }))).toBe(false)

    await mount(card({ dateAt: ago(4) }))
    expect(text()).toContain("How did it go?")
    expect(buttons().map((item) => item.textContent?.trim())).toEqual(expect.arrayContaining(["Went well", "No spark", "Didn't happen"]))
    await click(button("No spark"))
    expect(api.saveDateOutcome).toHaveBeenCalledWith("m1", "no_spark", "")
  })

  it("is gone after No spark and Didn't happen", async () => {
    await mount(card({ dateAt: ago(40), dateOutcome: "no_spark" }))
    expect(host.textContent).toBe("")
    await draw(card({ dateAt: ago(40), dateOutcome: "missed" }))
    expect(host.textContent).toBe("")
  })

  it("stays after one that went well, with when, where and Change (part 44 of \"Polish/01\")", async () => {
    await mount(card({ dateAt: ago(40), dateOutcome: "well", datePlace: "Bar Luce", dateNote: "Likes jazz" }))
    expect(text()).toContain('You said it went well. You noted: "Likes jazz"')
    expect(text()).toContain("Bar Luce")
    await click(button("Change"))
    expect(onChange).toHaveBeenCalledTimes(1)
  })

  it("says why the three lines failed, and writes them again on a click (part 4)", async () => {
    await mount(card({ briefLines: ["Vera climbs."], briefMadeAt: ago(3), briefError: "The AI did not answer." }))
    expect(text()).toContain("The AI did not answer.")
    await click(button("Try again"))
    expect(api.writeBriefAgain).toHaveBeenCalledWith("m1")
  })
})

describe("the draft in the reply box", () => {
  const box = (match: MatchDetail) => <ReplyBox match={match} chat={drawnChat()} shown actions={[]} onMove={vi.fn()} onSend={async () => true} onChat={vi.fn()} />

  it("rewrites the draft it is showing in the tone clicked (part 7)", async () => {
    await mount(box(drawnMatch({ draft: "First draft.", draftChoices: ["Second draft."] })))
    await click(button("Next"))
    await click(button("Funnier"))
    expect(api.redraftWithTone).toHaveBeenCalledWith("m1", "funnier", "Second draft.")
  })

  it("says why a draft waits for Send though automate is on (parts 2 and 3)", async () => {
    await mount(box(drawnMatch({ draft: "Thursday or Saturday?", draftHeld: true })))
    expect(text()).toContain("This draft names a day. It waits for your Send.")
    await draw(box(drawnMatch({ draft: "Still on for tonight?", draftHeld: true, draftKind: "confirm" })))
    expect(text()).toContain("This draft confirms your date. It waits for your Send.")
  })
})

const lead = (over: Partial<LeadListItem>) => drawnLead({ id: "l1", matchId: "l1", waiting: "draft", ...over })

describe("Send drafts (part 12)", () => {
  it("sends only a ticked chat with a draft the phone may send, and says what it left out", () => {
    const ticked = [
      lead({ id: "a", matchId: "a", name: "Ana", draft: "Hi Ana", draftApp: "whatsapp" }),
      lead({ id: "b", matchId: "b" }),
      lead({ id: "c", matchId: "c", waiting: "flag", draft: "No" }),
      lead({ id: "d", matchId: "d", sample: true, draft: "No" }),
      lead({ id: "e", matchId: "e", status: "over", draft: "No" }),
      // A card with no chat yet is not a chat left out.
      lead({ id: "f", matchId: null, profileId: "f" }),
    ]
    const { drafts, skipped } = draftsToSend(ticked)
    expect(drafts).toEqual([{ matchId: "a", name: "Ana", app: "whatsapp", text: "Hi Ana" }])
    expect(skipped).toBe("1 with no draft waiting, 1 flagged, 1 sample, 1 over")
  })

  it("shows every draft's words before the phone gets them", async () => {
    const onSent = vi.fn()
    const ticked = [lead({ draft: "Hi Vera", draftApp: "whatsapp" }), lead({ id: "l2", matchId: "l2", name: "Ana", draft: "Hi Ana", draftApp: "tinder" })]
    const { picks } = leadBulk({ list: {} as RecordsListState, ticked, dating, leaves: false, onSent, run: vi.fn() })
    await mount(<WithQuestions>{(start) => <button onClick={() => start(picks[0] as RecordAction)}>Ask</button>}</WithQuestions>)
    await click(button("Ask"))
    expect(text()).toContain("Send 2 drafts?")
    // Where each goes, which is the chat it answers and not the app they are from.
    expect(text()).toContain("Vera on WhatsAppHi Vera")
    expect(text()).toContain("Ana on TinderHi Ana")
    expect(api.sendDraftsNow).not.toHaveBeenCalled()
    await click(button("Send 2 drafts"))
    expect(api.sendDraftsNow).toHaveBeenCalledWith([{ matchId: "l1", text: "Hi Vera" }, { matchId: "l2", text: "Hi Ana" }])
    expect(onSent).toHaveBeenCalledWith(expect.objectContaining({ batchId: "b", count: 2, to: null }))
  })

  it("says so in the menu when none of the ticked has a draft to send", async () => {
    const { picks } = leadBulk({ list: {} as RecordsListState, ticked: [lead({ draft: "" })], dating, leaves: false, onSent: vi.fn(), run: vi.fn() })
    expect(picks[0].label).toBe("No drafts to send")
  })
})

describe("Start swiping", () => {
  const off = { ...TINDER, running: false, runningSince: null, startedBy: null }

  it("offers to fill About me in, and starts anyway on a click (part 17)", async () => {
    dating = drawnDating({ data: drawnDashboard({ apps: [off], filledIn: { lookingFor: true, aboutMe: false } }) })
    await mount(<StartSwiping apps={dating.data.apps} app={undefined} />)
    await click(button("Start swiping"))
    expect(api.startSwiping).not.toHaveBeenCalled()
    expect(text()).toContain("Fill it in")
    await click(button("Start anyway"))
    expect(api.startSwiping).toHaveBeenCalledWith("tinder")
  })
})

describe("an open phone", () => {
  it("draws a missing button's screen, and asks before a clicked box is kept (part 32)", async () => {
    const change = vi.fn(async (_key: string, work: () => Promise<unknown>) => {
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
    await mount(<WithQuestions>{(start) => <MissingButtons app="tinder" missing={missing} stopped start={start} change={change} />}</WithQuestions>)
    expect(text()).toContain("Click Tinder's Send button on this picture")
    // A box with no words could not be found again, so it is not one to click.
    expect(host.querySelectorAll("button")).toHaveLength(2)
    const box = button("send_btn")
    expect(box.style.left).toBe("90%")
    expect(box.style.height).toBe("5%")
    await click(box)
    expect(text()).toContain("Use this as the Send button?")
    expect(text()).toContain('"send_btn"')
    expect(api.teachAppButton).not.toHaveBeenCalled()
    await click(button("Use this"))
    // The box's own place in the picture's list, whatever order they are drawn in.
    expect(api.teachAppButton).toHaveBeenCalledWith("tinder", "send", 0)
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
    expect(text()).toContain("Stops in the last 7 days")
    expect(text()).toContain("so far")
    expect(text()).toMatch(/Update required.*, for 3h/)
  })
})
