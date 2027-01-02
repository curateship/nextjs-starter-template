// @vitest-environment jsdom
import * as React from "react"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const api = vi.hoisted(() => ({
  loadPhoneScreen: vi.fn(),
  resume: vi.fn(async () => {}),
  answerAiQuestion: vi.fn(async () => {}),
  tidyMyReply: vi.fn(),
  dismissAiDraft: vi.fn(async () => {}),
  bringDraftBack: vi.fn(async () => {}),
  restoreMatchFact: vi.fn(async () => {}),
  deleteMatchFact: vi.fn(async () => {}),
  saveDatePlan: vi.fn(async () => ({ googleWords: "" })),
}))
vi.mock("@/components/settings/use-reported-save-status", () => ({ useReportedSaveStatus: () => vi.fn() }))
vi.mock("@/lib/toast/error-toast", async (original) => ({ ...(await original<object>()), showErrorToast: vi.fn(), dismissErrorToast: vi.fn() }))
vi.mock("@/lib/api/dating/phone", () => ({ loadPhoneScreen: api.loadPhoneScreen, resume: api.resume }))
vi.mock("@/lib/api/dating/dashboard", async (original) => ({ ...(await original<object>()), answerAiQuestion: api.answerAiQuestion }))
vi.mock("@/lib/api/dating/chats", async (original) => {
  const { tidyMyReply, dismissAiDraft, bringDraftBack, restoreMatchFact, deleteMatchFact, saveDatePlan } = api
  return { ...(await original<object>()), tidyMyReply, dismissAiDraft, bringDraftBack, restoreMatchFact, deleteMatchFact, saveDatePlan }
})

import { DatePlanView } from "@/components/dating/date-views"
import { drawnChat, drawnDashboard, drawnLead, drawnMatch, TINDER, WHATSAPP } from "@/components/dating/fixtures/drawn"
import { drawnDating, InDating } from "@/components/dating/fixtures/in-dating"
import { secondLine } from "@/components/dating/lead-line"
import { FactTags, type DeletedTag } from "@/components/dating/lead-tags"
import { NoDraftReason } from "@/components/dating/no-draft-reason"
import { NewCodeButton, PairingSteps, useCodeExpired, type PairCode } from "@/components/dating/pairing-steps"
import { NewestFive } from "@/components/dating/phone-cards"
import { PhoneRecord } from "@/components/dating/phone-record"
import { PictureDialog } from "@/components/dating/picture-dialog"
import { ReplyBox } from "@/components/dating/reply-box"
import { StoppedLines } from "@/components/dating/stopped-lines"
import { useFoldedHeadings } from "@/components/dating/use-folded-headings"
import type { Dating } from "@/components/dating/use-dating"
import { passedDateWords } from "@/components/dating/words"
import { ViewDropdown } from "@/components/shared/clicked-dropdown"
import type { MatchDetail } from "@/lib/api/dating/dashboard"
import { showErrorToast } from "@/lib/toast/error-toast"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

/**
 * What a browser would show of task "features/11-thirty-dashboard-polish-fixes"
 * where the local data has nothing to show it with: no chat holds a real AI
 * draft and no phone is paired. Drawn by the real components.
 */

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
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
  window.sessionStorage.clear()
  window.localStorage.clear()
  vi.useRealTimers()
  vi.clearAllMocks()
})

/** Everything on screen, a window's words included. */
const text = () => (document.body.textContent ?? "").replace(/\s+/g, " ")

function find(name: string): HTMLButtonElement | undefined {
  // The newest first: a window opened over another has its own.
  return [...document.querySelectorAll("button")].reverse().find((item) => (item.getAttribute("aria-label") ?? item.textContent ?? "").trim() === name)
}

async function click(name: string) {
  const button = find(name)
  if (!button) throw new Error(`No button "${name}" in: ${text()}`)
  await act(async () => button.click())
}

async function type(value: string) {
  const box = host.querySelector("textarea") as HTMLTextAreaElement
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(box, value)
    box.dispatchEvent(new Event("input", { bubbles: true }))
  })
}

const box = () => host.querySelector("textarea") as HTMLTextAreaElement

describe("the reply box", () => {
  const onSend = vi.fn(async () => true)
  const drawn = (id: string, over: Partial<MatchDetail> = {}) => <ReplyBox key={id} match={drawnMatch({ id, ...over })} chat={drawnChat()} shown actions={[]} onMove={vi.fn()} onSend={onSend} onChat={vi.fn()} />

  it("keeps each chat's unsent words while another is open, and drops them once sent (part 2)", async () => {
    await mount(drawn("m1"))
    await type("half a thought")
    await draw(drawn("m2"))
    expect(box().value).toBe("")
    await draw(drawn("m1"))
    expect(box().value).toBe("half a thought")
    await act(async () => box().form?.requestSubmit())
    expect(box().value).toBe("")
    await draw(drawn("m2"))
    await draw(drawn("m1"))
    expect(box().value).toBe("")
  })

  it("keeps the words of a message that did not go", async () => {
    onSend.mockResolvedValueOnce(false)
    await mount(drawn("m1"))
    await type("half a thought")
    await act(async () => box().form?.requestSubmit())
    expect(box().value).toBe("half a thought")
  })

  it("puts the cursor in the box on an empty Send or Tidy, and asks nothing (part 24)", async () => {
    await mount(drawn("m1"))
    await click("Tidy")
    expect(document.activeElement).toBe(box())
    box().blur()
    await act(async () => box().form?.requestSubmit())
    expect(document.activeElement).toBe(box())
    expect(onSend).not.toHaveBeenCalled()
    expect(api.tidyMyReply).not.toHaveBeenCalled()
  })

  it("offers Undo after Dismiss while the server still holds the draft (part 22)", async () => {
    await mount(drawn("m1", { draft: "Hi Vera", draftMadeAt: new Date("2099-01-01") }))
    expect(find("Undo the draft")).toBeUndefined()
    await click("Dismiss")
    await draw(drawn("m1", { canUndoDraft: true }))
    expect(text()).toContain("Draft dismissed.")
    await click("Undo the draft")
    expect(api.bringDraftBack).toHaveBeenCalledWith("m1")
    // They wrote again, so the draft is gone for good.
    await draw(drawn("m1", { canUndoDraft: false }))
    expect(find("Undo the draft")).toBeUndefined()
  })
})

describe("why the AI drafts nothing", () => {
  it("answers its question from the chat (part 1)", async () => {
    await mount(<NoDraftReason match={drawnMatch({ flagged: "missing_fact", askQuestion: "Do you have a dog?" })} start={vi.fn()} />)
    expect(text()).toContain("Do you have a dog?")
    await type("Yes, Biscuit")
    await act(async () => box().form?.requestSubmit())
    expect(api.answerAiQuestion).toHaveBeenCalledWith("m1", "Yes, Biscuit")
    expect(box().value).toBe("")
  })
})

describe("What they told you", () => {
  it("leaves Undo where a deleted fact was (part 16)", async () => {
    const facts = [
      { id: "f1", text: "Has a dog", edited: false },
      { id: "f2", text: "Runs", edited: false },
    ]
    function Facts() {
      const [deleted, setDeleted] = React.useState<DeletedTag[]>([])
      return <FactTags match={drawnMatch({ facts })} deleted={deleted} setDeleted={setDeleted} />
    }
    const order = () => [...host.querySelectorAll("li")].map((item) => item.textContent)
    await mount(<Facts />)
    await click('Delete "Has a dog". The AI will not add it back.')
    expect(order().slice(0, 2)).toEqual(["DeletedUndo", "Runs"])
    await click('Undo, and bring back "Has a dog"')
    expect(api.restoreMatchFact).toHaveBeenCalledWith("m1", "f1")
    expect(order().slice(0, 2)).toEqual(["Has a dog", "Runs"])
  })
})

describe("the list's headings", () => {
  function Headings({ section, over }: { section: string; over: boolean }) {
    const headings = useFoldedHeadings(section, over)
    return (
      <>
        <button onClick={() => headings.toggle("matched")}>{headings.isFolded("matched") ? "matched shut" : "matched open"}</button>
        <button onClick={() => headings.toggle("over")}>{headings.isFolded("over") ? "over shut" : "over open"}</button>
      </>
    )
  }

  it("stay closed on the next visit, each section by itself, and Over opens whenever it is asked for (parts 5 and 18)", async () => {
    await mount(<Headings key="1" section="leads" over />)
    await click("matched open")
    await click("over open")
    expect(text()).toContain("matched shutover shut")
    await draw(<Headings key="2" section="leads" over />)
    expect(text()).toContain("matched shutover open")
    await draw(<Headings key="3" section="matches" over />)
    expect(text()).toContain("matched open")
  })
})

describe("a row's grey line", () => {
  it("says You: before a line of ours only (part 21)", () => {
    const row = (lastLineOurs: boolean) => drawnLead({ lastLine: "Bold.", lastLineOurs })
    expect(secondLine(row(true))).toBe("You: Bold.")
    expect(secondLine(row(false))).toBe("Bold.")
  })
})

describe("the line for a stopped app", () => {
  it("resumes that app, and says nothing for one that runs or has no phone (part 12)", async () => {
    const stopped = { reason: "verification" as const, at: new Date("2099-01-01"), lookAgainAt: null, pictureId: null, words: "" }
    await mount(<StoppedLines apps={[{ ...TINDER, stopped }, { ...TINDER, app: "facebook", phoneId: null, stopped }]} />)
    expect(host.querySelectorAll('[role="alert"]')).toHaveLength(1)
    await click("Resume")
    expect(api.resume).toHaveBeenCalledWith("tinder")
  })

  it("names a chat app's missing button, and does not send the member to the phone for it (task \"features/12\")", async () => {
    const stopped = { reason: "app_changed" as const, at: new Date("2099-01-01"), lookAgainAt: null, pictureId: null, words: "Can't find: Send button" }
    await mount(<StoppedLines apps={[{ ...WHATSAPP, stopped }]} />)
    expect(text()).toContain("Can't find: Send button. Nothing runs on WhatsApp until its new label is in Date's code. Resume looks for it again.")
  })
})

describe("the date's form", () => {
  const sofia = (over: Partial<MatchDetail> = {}) => drawnMatch({ theirName: "Sofia", dateAcceptedAt: new Date("2099-01-01"), dateAt: new Date(2099, 0, 14, 19, 0), datePlace: "Bar Luce", inGoogleCalendar: true, ...over })
  const close = vi.fn()
  const form = (match: MatchDetail) => <ViewDropdown key={JSON.stringify(match)} label="The date" onClose={close} view={(view) => <DatePlanView {...view} name="Sofia" matchId={match.id} match={match} />} />

  it("asks before Delete the time, naming the calendar's event only when there is one (part 15)", async () => {
    await mount(form(sofia()))
    await click("Delete the time")
    expect(text()).toContain("at Bar Luce is taken off your date with Sofia. Its event in your Google Calendar is deleted too.")
    expect(api.saveDatePlan).not.toHaveBeenCalled()
    await click("Delete the time")
    expect(api.saveDatePlan).toHaveBeenCalledWith("m1", null, "", "", false)
    await draw(form(sofia({ inGoogleCalendar: false })))
    await click("Delete the time")
    expect(text()).not.toContain("Its event in your Google Calendar")
  })

  it("opens with the time they picked, over the one that is set, and saves it as it stands (features/14, part 4)", async () => {
    dating = drawnDating({ data: drawnDashboard({ daysOff: ["2099-01-08"] }) })
    const pick = { day: "2099-01-08", time: "20:00", place: "Snakes & Lattes", line: "Thursday, but 8?" }
    await mount(form(sofia({ datePick: pick, dateMap: "https://maps.app.goo.gl/x" })))
    expect(text()).toContain("Sofia picked a time: “Thursday, but 8?” It is filled in below.")
    expect(text()).toContain("You marked this day not free.")
    expect(text()).toContain("8:00 PM")
    await click("Save changes")
    // The link was the other place's.
    expect(api.saveDatePlan).toHaveBeenCalledWith("m1", new Date(2099, 0, 8, 20, 0), "Snakes & Lattes", "", false)
    expect(close).toHaveBeenCalled()
  })

  it("says that saving is a yes, when the chat has none (part 61 of \"Polish/01\")", async () => {
    await mount(form(sofia({ dateAcceptedAt: null, dateAt: null, datePlace: "" })))
    expect(text()).toContain("Saving this says Sofia said yes to a date.")
    await click("Set the time and place")
    expect(text()).toContain("Pick the day of the date.")
    expect(api.saveDatePlan).not.toHaveBeenCalled()
  })

  it("says a day or a time has passed (part 25)", () => {
    const now = new Date(2099, 0, 14, 12, 0)
    expect(passedDateWords(new Date(2099, 0, 13, 19, 0), now)).toBe("That day has passed. Date will ask how it went.")
    expect(passedDateWords(new Date(2099, 0, 14, 9, 0), now)).toBe("That time has passed. Date will ask how it went.")
    expect(passedDateWords(new Date(2099, 0, 14, 19, 0), now)).toBeNull()
    expect(passedDateWords(null, now)).toBeNull()
  })
})

describe("a photo full size", () => {
  it("steps through its own set by the buttons and the keys, and stops at both ends (part 9)", async () => {
    const key = (name: string) => act(async () => void window.dispatchEvent(new KeyboardEvent("keydown", { key: name, cancelable: true })))
    await mount(<PictureDialog picture={{ id: "b", title: "Vera", set: ["a", "b", "c"] }} onClose={vi.fn()} />)
    expect(text()).toContain("2 of 3")
    await click("Next photo")
    expect(text()).toContain("3 of 3")
    expect(find("Next photo")).toBeUndefined()
    await key("ArrowRight")
    expect(text()).toContain("3 of 3")
    await key("ArrowLeft")
    await key("ArrowLeft")
    expect(text()).toContain("1 of 3")
    expect(find("Previous photo")).toBeUndefined()
  })
})

describe("an open phone", () => {
  it("says a code ran out, with New code in its place (part 23)", async () => {
    vi.useFakeTimers()
    const again = vi.fn()
    // As the views that show a code draw it: the steps, and New code in their footer once it ran out.
    function Code({ code }: { code: PairCode }) {
      const expired = useCodeExpired(code)
      return (
        <>
          <PairingSteps code={code} expired={expired} />
          {expired ? <NewCodeButton busy={false} onNew={again} /> : null}
        </>
      )
    }
    await mount(<Code code={{ code: "123456", expiresAt: new Date(Date.now() + 5_000) }} />)
    expect(text()).toContain("123 456")
    await act(async () => vi.advanceTimersByTimeAsync(6_000))
    expect(text()).toContain("This code has expired.")
    expect(text()).not.toContain("123 456")
    await click("New code")
    expect(again).toHaveBeenCalledTimes(1)
  })

  it("shows the newest five and any that failed, and all of them on a click (part 27)", async () => {
    const items = Array.from({ length: 9 }, (_, at) => ({ id: `s${at}`, status: at === 7 ? "failed" : "done" }))
    await mount(<NewestFive items={items} noun="steps">{(item) => <li key={item.id}>{item.id}</li>}</NewestFive>)
    const shown = () => [...host.querySelectorAll("li")].map((item) => item.textContent)
    expect(shown()).toEqual(["s0", "s1", "s2", "s3", "s4", "s7"])
    await click("Show all 9 steps")
    expect(shown()).toHaveLength(9)
    await click("Show fewer")
    expect(shown()).toHaveLength(6)
  })

  it("says a first load failed with Try again, and a later failure once until a read works (part 6)", async () => {
    vi.useFakeTimers()
    const fail = () => api.loadPhoneScreen.mockRejectedValueOnce(new Error("down"))
    const works = () => api.loadPhoneScreen.mockResolvedValueOnce({ phones: [], walks: {}, stops: {}, buttons: {}, hasSamples: false })
    const wait = () => act(async () => vi.advanceTimersByTimeAsync(4_000))
    fail()
    await mount(<PhoneRecord phone={dating.data.phones[0]} />)
    expect(find("Try again")).toBeDefined()
    expect(text()).not.toContain("Stops in the last 7 days")
    works()
    await click("Try again")
    expect(text()).toContain("Stops in the last 7 days")
    vi.mocked(showErrorToast).mockClear()

    fail()
    await wait()
    fail()
    await wait()
    expect(showErrorToast).toHaveBeenCalledTimes(1)
    works()
    await wait()
    fail()
    await wait()
    expect(showErrorToast).toHaveBeenCalledTimes(2)
    expect(text()).toContain("Stops in the last 7 days")
  })
})
