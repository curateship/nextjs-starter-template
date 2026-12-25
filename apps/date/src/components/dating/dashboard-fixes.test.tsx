// @vitest-environment jsdom
import * as React from "react"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"

vi.mock("@/lib/toast/error-toast", async (original) => ({ ...(await original<object>()), showErrorToast: vi.fn(), dismissErrorToast: vi.fn() }))
const loadPhoneScreen = vi.hoisted(() => vi.fn())
vi.mock("@/lib/api/dating/phone", () => ({ loadPhoneScreen }))

import { FactTags, type DeletedTag } from "@/components/dating/chat-cards"
import { DatePlanDialog } from "@/components/dating/date-plan-dialog"
import { drawnChat, drawnMatch, drawnReplyActions } from "@/components/dating/fixtures/drawn"
import { secondLine } from "@/components/dating/lead-list"
import { NoDraftReason } from "@/components/dating/no-draft-reason"
import { NewestFive, PairingSteps, PhonePanel } from "@/components/dating/phone-panel"
import { PictureDialog } from "@/components/dating/picture-dialog"
import { ReplyBox } from "@/components/dating/reply-box"
import { StoppedLines } from "@/components/dating/stopped-lines"
import { useFoldedHeadings } from "@/components/dating/use-folded-headings"
import { passedDateWords } from "@/components/dating/words"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { DatingDashboard, MatchDetail } from "@/lib/api/dating/dashboard"
import type { LeadListItem } from "@/lib/dating/leads"
import { showErrorToast } from "@/lib/toast/error-toast"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

/**
 * What a browser would show of task "features/11-thirty-dashboard-polish-fixes"
 * where the local data has nothing to show it with: no chat holds a real AI
 * draft and no phone is paired. Drawn by the real components.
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
  window.localStorage.clear()
  vi.useRealTimers()
  vi.mocked(showErrorToast).mockClear()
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
  const drawn = (id: string, actions = drawnReplyActions(), over: Partial<MatchDetail> = {}) => <ReplyBox key={id} match={drawnMatch({ id, ...over })} chat={drawnChat()} busy={null} actions={actions} onChat={vi.fn()} />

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
    await mount(drawn("m1", drawnReplyActions({ send: vi.fn(async () => false) })))
    await type("half a thought")
    await act(async () => box().form?.requestSubmit())
    expect(box().value).toBe("half a thought")
  })

  it("puts the cursor in the box on an empty Send or Tidy, and asks nothing (part 24)", async () => {
    const actions = drawnReplyActions()
    await mount(drawn("m1", actions))
    await click("Tidy")
    expect(document.activeElement).toBe(box())
    box().blur()
    await act(async () => box().form?.requestSubmit())
    expect(document.activeElement).toBe(box())
    expect(actions.send).not.toHaveBeenCalled()
    expect(actions.tidy).not.toHaveBeenCalled()
  })

  it("offers Undo after Dismiss while the server still holds the draft (part 22)", async () => {
    const actions = drawnReplyActions()
    await mount(drawn("m1", actions, { draft: "Hi Vera", draftMadeAt: new Date("2099-01-01") }))
    expect(find("Undo the draft")).toBeUndefined()
    await click("Dismiss")
    await draw(drawn("m1", actions, { canUndoDraft: true }))
    expect(text()).toContain("Draft dismissed.")
    await click("Undo the draft")
    expect(actions.undoDraft).toHaveBeenCalledTimes(1)
    // They wrote again, so the draft is gone for good.
    await draw(drawn("m1", actions, { canUndoDraft: false }))
    expect(find("Undo the draft")).toBeUndefined()
  })
})

describe("why the AI drafts nothing", () => {
  it("answers its question from the chat (part 1)", async () => {
    const answer = vi.fn(async () => true)
    await mount(<NoDraftReason match={drawnMatch({ flagged: "missing_fact", askQuestion: "Do you have a dog?" })} busy={null} actions={{ answer, letDraft: vi.fn(), report: vi.fn(async () => true), block: vi.fn(async () => true) }} />)
    expect(text()).toContain("Do you have a dog?")
    await type("Yes, Biscuit")
    await act(async () => box().form?.requestSubmit())
    expect(answer).toHaveBeenCalledWith("Yes, Biscuit")
    expect(box().value).toBe("")
  })
})

describe("What they told you", () => {
  it("leaves Undo where a deleted fact was (part 16)", async () => {
    const facts = [
      { id: "f1", text: "Has a dog", edited: false },
      { id: "f2", text: "Runs", edited: false },
    ]
    const restored = vi.fn()
    function Facts() {
      const [deleted, setDeleted] = React.useState<DeletedTag[]>([])
      return (
        <FactTags
          match={drawnMatch({ facts: facts.filter((fact) => !deleted.some((gone) => gone.id === fact.id)) })}
          deleted={deleted}
          onSave={async () => true}
          onDelete={async (fact) => {
            setDeleted([...deleted, fact])
            return true
          }}
          onRestore={async (fact) => {
            restored(fact.matchId, fact.id)
            setDeleted(deleted.filter((gone) => gone.id !== fact.id))
            return true
          }}
        />
      )
    }
    const order = () => [...host.querySelectorAll("li")].map((item) => item.textContent)
    await mount(<Facts />)
    await click('Delete "Has a dog". The AI will not add it back.')
    expect(order().slice(0, 2)).toEqual(["DeletedUndo", "Runs"])
    await click('Undo, and bring back "Has a dog"')
    expect(restored).toHaveBeenCalledWith("m1", "f1")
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
    const row = (lastLineOurs: boolean) => ({ status: "chatting", matchId: "m1", lastLine: "Bold.", lastLineOurs }) as unknown as LeadListItem
    expect(secondLine(row(true))).toBe("You: Bold.")
    expect(secondLine(row(false))).toBe("Bold.")
  })
})

describe("the line for a stopped app", () => {
  it("resumes that app, and says nothing for one that runs or has no phone (part 12)", async () => {
    const resume = vi.fn()
    const stopped = { reason: "verification", at: new Date("2099-01-01"), lookAgainAt: null, pictureId: null, words: "" }
    const apps = [
      { app: "tinder", phoneId: "p1", stopped },
      { app: "facebook", phoneId: null, stopped },
    ] as unknown as DatingDashboard["apps"]
    const data = { apps, phones: [{ id: "p1", paired: true }] } as unknown as DatingDashboard
    await mount(<StoppedLines data={data} apps={apps} busy={null} onResume={resume} onOpenPicture={vi.fn()} />)
    expect(host.querySelectorAll('[role="alert"]')).toHaveLength(1)
    await click("Resume")
    expect(resume).toHaveBeenCalledWith("tinder")
  })

  it("names a chat app's missing button, and does not send the member to the phone for it (task \"features/12\")", async () => {
    const app = { app: "whatsapp", phoneId: "p1", stopped: { reason: "app_changed", at: new Date("2099-01-01"), lookAgainAt: null, pictureId: null, words: "Can't find: Send button" } }
    const data = { phones: [{ id: "p1", paired: true }] } as unknown as DatingDashboard
    await mount(<StoppedLines data={data} apps={[app] as unknown as DatingDashboard["chatApps"]} busy={null} onResume={vi.fn()} onOpenPicture={vi.fn()} />)
    expect(text()).toContain("Can't find: Send button. Nothing runs on WhatsApp until its new label is in Date's code. Resume looks for it again.")
  })
})

describe("the date window", () => {
  const target = { matchId: "m1", calendarConnected: true, usualPlaces: [], theirName: "Sofia", saidYes: "", otherDay: "", pick: null, daysOff: [], dateAt: new Date(2099, 0, 14, 19, 0), datePlace: "Bar Luce", dateMap: "", sample: false, inGoogleCalendar: true }

  it("asks before Clear the time, naming the calendar's event only when there is one (part 15)", async () => {
    const save = vi.fn(async () => true)
    const at = (over: object) => ({ ...target, ...over })
    const drawn = (over: object) => <DatePlanDialog key={JSON.stringify(over)} target={at(over)} busy={false} onSave={save} onClose={vi.fn()} />
    await mount(drawn({}))
    await click("Clear the time")
    expect(text()).toContain("at Bar Luce is taken off your date with Sofia. Its event in your Google Calendar is deleted too.")
    expect(save).not.toHaveBeenCalled()
    await click("Clear the time")
    expect(save).toHaveBeenCalledWith({ dateAt: null, place: "", map: "" })
    await draw(drawn({ inGoogleCalendar: false }))
    await click("Clear the time")
    expect(text()).not.toContain("Its event in your Google Calendar")
  })

  it("opens with the time they picked, over the one that is set, and saves it as it stands (features/14, part 4)", async () => {
    const save = vi.fn(async () => true)
    const close = vi.fn()
    const pick = { day: "2099-01-08", time: "20:00", place: "Snakes & Lattes", line: "Thursday, but 8?" }
    const filled = <DatePlanDialog target={{ ...target, saidYes: "Sure", pick, daysOff: ["2099-01-08"], dateMap: "https://maps.app.goo.gl/x" }} busy={false} onSave={save} onClose={close} />
    await mount(filled)
    expect(text()).toContain("Sofia picked a time: “Thursday, but 8?”It is filled in below. Nothing is set until you save it.")
    expect(text()).toContain("You marked this day not free.")
    expect((document.querySelector('input[type="time"]') as HTMLInputElement).value).toBe("20:00")
    // Closed as it opened, it asks nothing.
    await click("Cancel")
    expect(close).toHaveBeenCalled()
    expect(save).not.toHaveBeenCalled()
    await click("Save changes")
    // The link was the other place's.
    expect(save).toHaveBeenCalledWith({ dateAt: new Date(2099, 0, 8, 20, 0), place: "Snakes & Lattes", map: "" })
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

describe("the Phone panel", () => {
  it("says a code ran out, with New code in its place (part 23)", async () => {
    vi.useFakeTimers()
    const again = vi.fn()
    await mount(<PairingSteps code={{ code: "123456", expiresAt: new Date(Date.now() + 5_000) }} busy={false} onNew={again} />)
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
    const fail = () => loadPhoneScreen.mockRejectedValueOnce(new Error("down"))
    const works = () => loadPhoneScreen.mockResolvedValueOnce({ phones: [], walks: {}, stops: {}, buttons: {}, hasSamples: false })
    const wait = () => act(async () => vi.advanceTimersByTimeAsync(4_000))
    fail()
    await mount(<PhonePanel data={{ apps: [], chatApps: [] } as unknown as DatingDashboard} onChanged={vi.fn()} onAddApp={vi.fn()} onFillIn={vi.fn()} />)
    expect(text()).toContain("The phone's page could not be loaded.")
    works()
    await click("Try again")
    expect(text()).toContain("Add an app")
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
    expect(text()).toContain("Add an app")
  })
})
