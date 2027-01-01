// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import type { Editor } from "@tiptap/core"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { DashboardPagePanel } from "@/components/shared/three-panel/page-panel"
import { SavingDocument } from "@/components/travel/saving-document"
import { TripProvider, type TripContextValue } from "@/components/travel/trip-context"
import { useHeldPage } from "@/components/travel/use-held-page"
import { useCaughtUp, type OpenTrip } from "@/components/travel/use-caught-up"
import { useTripAction } from "@/components/travel/use-trip-action"
import { TooltipProvider } from "@/components/ui/tooltip"
import { loadTrip, type TripPage } from "@/lib/api/travel/trips"
import { saveTripsPage } from "@/lib/api/travel/trips-dashboard"
import { todayIn } from "@/lib/travel/dates"
import { dropHeldNotes, heldNote, openHeldNotes } from "@/lib/travel/held-notes"

/** Travel polish 8: a note whose save was refused (part 14), and a trip left open catching up (part 17). */

vi.mock("@/lib/api/travel/trips", () => ({ loadTrip: vi.fn() }))
vi.mock("@/lib/api/travel/saved-places", () => ({ loadYourPlaces: vi.fn(async () => null) }))
vi.mock("@/lib/api/travel/trips-dashboard", () => ({ saveTripsPage: vi.fn() }))
vi.mock("@/lib/api/travel/services", () => ({
  loadTravelServices: vi.fn(async () => ({ google: false, unsplash: false, mapsKey: null })),
}))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(() => "toast-1"), dismiss: vi.fn() } }))

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>

// jsdom measures no text, and the editor measures the cursor to scroll to it; an empty answer stands in.
const noRects = () => Object.assign([], { item: () => null }) as unknown as DOMRectList
Range.prototype.getClientRects = noRects
Range.prototype.getBoundingClientRect = () => new DOMRect()
Object.assign(Text.prototype, { getClientRects: noRects, getBoundingClientRect: () => new DOMRect() })

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  openHeldNotes("anna")
})

afterEach(() => {
  act(() => root.unmount())
  document.body.innerHTML = ""
  dropHeldNotes(["trip", "trips-page"])
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.resetAllMocks()
})

const settle = (ms = 0) => act(async () => await new Promise((resolve) => setTimeout(resolve, ms)))
const online = () => act(async () => void window.dispatchEvent(new Event("online")))

/** Writing as it is stored. */
const stored = (words: string) => JSON.stringify({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: words }] }] })
const editor = () => host.querySelector<HTMLElement & { editor?: Editor }>(".tiptap")!.editor!
const type = (words: string) => act(async () => void editor().commands.insertContentAt(editor().state.doc.content.size, words))
const leave = () => act(async () => void editor().view.dom.dispatchEvent(new FocusEvent("focusout", { bubbles: true })))

describe("a note's words after a refused save (part 14)", () => {
  /** What the server took, and whether it takes the next one. */
  let saved: string[]
  let refuse: boolean
  let asked: number
  beforeEach(() => {
    saved = []
    refuse = false
    asked = 0
  })
  const save = async (json: string) => {
    asked += 1
    if (refuse) return false
    saved.push(json)
    return true
  }
  async function note(value = stored("Old"), locked = false) {
    const trip = { page: { trip: { id: "trip", days: 1, startDate: null }, activities: [], notes: [], repeats: [], types: [] }, typesById: new Map(), readOnly: false, weather: { forecast: [], typical: [], holidays: [] } } as unknown as TripContextValue
    act(() =>
      root.render(
        <TooltipProvider>
          <TripProvider value={trip}>
            <SavingDocument name="trip note" value={value} onSave={save} locked={locked} />
          </TripProvider>
        </TooltipProvider>
      )
    )
    await settle()
  }
  const close = () => act(async () => root.render(null))

  it("go by themselves when the signal returns, with the note open", async () => {
    await note()
    refuse = true
    await type(" and new")
    await leave()
    // Once for the words, and once more as the note is left.
    expect(host.textContent).toContain("Old and new")
    expect(saved).toEqual([])
    refuse = false
    await online()
    expect(saved).toHaveLength(1)
    expect(saved[0]).toContain("and new")
    await online()
    await leave()
    await close()
    expect(saved).toHaveLength(1)
  })

  it("go with the note closed, and show when it is opened again before that", async () => {
    await note()
    refuse = true
    await type(" and new")
    await close()
    expect(saved).toEqual([])
    await note()
    expect(host.textContent).toContain("Old and new")
    await close()
    refuse = false
    await online()
    expect(saved).toHaveLength(1)
    expect(saved[0]).toContain("and new")
  })

  it("go when the note is left, and not on a timer", async () => {
    await note()
    refuse = true
    await type(" one")
    await settle(750)
    const before = asked
    expect(before).toBe(1)
    await settle(750)
    expect(asked).toBe(before)
    refuse = false
    await leave()
    expect(saved).toHaveLength(1)
  })

  it("send nothing extra from a note that saved, or that is locked", async () => {
    await note()
    await type(" one")
    await leave()
    await leave()
    await online()
    await close()
    expect(asked).toBe(1)
    await note(stored("Old"), true)
    await leave()
    await close()
    expect(asked).toBe(1)
  })

  it("are drawn over by words changed elsewhere, but only when none here are waiting", async () => {
    await note()
    const first = editor()
    // The same words, stored another way, move nothing.
    const drawn = first.state.doc
    await note(JSON.stringify({ type: "doc", content: [{ content: [{ text: "Old", type: "text" }], type: "paragraph" }] }))
    expect(first.state.doc).toBe(drawn)
    await note(stored("From the phone"))
    expect(host.textContent).toContain("From the phone")
    expect(editor()).toBe(first)
    await settle(750)
    expect(asked).toBe(0)
    // Typed and not saved yet.
    await type(" here")
    await note(stored("Phone again"))
    expect(host.textContent).toContain("From the phone here")
    // Refused and held.
    refuse = true
    await settle(750)
    await note(stored("Phone a third time"))
    expect(host.textContent).toContain("From the phone here")
  })
})

it("the Trips page holds its words too, and a refusal is said once (part 14)", async () => {
  vi.mocked(saveTripsPage).mockRejectedValue(new Error("down"))
  const onPageChange = vi.fn()
  const page = { body: stored("Old"), locked: false } as never
  const api = { save: saveTripsPage, lock: vi.fn(), setCover: vi.fn(), message: String }
  function Panel({ userId, onHeldSaved }: { userId: string; onHeldSaved: () => void }) {
    return (
      <DashboardPagePanel
        title="Trips"
        page={page}
        error={null}
        onRetry={() => {}}
        api={api}
        onPageChange={() => {}}
        dashboards={{ current: "trips", rows: [], hidden: [], onPick: () => {} }}
        appBlocks={[]}
        held={useHeldPage(userId, onHeldSaved)}
      />
    )
  }
  const draw = async (userId = "anna", onPageChange = vi.fn()) => {
    act(() =>
      root.render(
        <TooltipProvider>
          <Panel userId={userId} onHeldSaved={onPageChange} />
        </TooltipProvider>
      )
    )
    await settle()
  }
  await draw("anna", onPageChange)
  await type(" and new")
  await act(async () => root.render(null))
  expect(heldNote("anna trips-page")).toContain("and new")
  expect(onPageChange).not.toHaveBeenCalled()
  // Everybody has their own page.
  await draw("ben")
  expect(host.textContent).not.toContain("and new")
  await act(async () => root.render(null))
  const reopened = vi.fn()
  await draw("anna", reopened)
  expect(host.textContent).toContain("Old and new")
  vi.mocked(saveTripsPage).mockResolvedValue(undefined as never)
  await online()
  expect(heldNote("anna trips-page")).toBeUndefined()
  expect(vi.mocked(saveTripsPage).mock.calls.at(-1)?.[0]).toContain("and new")
  // The page that is open now knows, so locking it or moving a block starts from these words.
  expect(onPageChange).not.toHaveBeenCalled()
  expect(JSON.stringify(reopened.mock.calls)).toContain("and new")
})

describe("a trip left open catches up (part 17)", () => {
  const NOON = new Date(2026, 11, 27, 12)
  const trip = (name: string) => ({ trip: { id: "trip", name, timeZone: null }, activities: [] }) as unknown as TripPage
  const opened = trip("As it was opened")
  let act_: (work: () => Promise<unknown>) => Promise<unknown>
  let draws = 0
  // The same object while the page is, as a loader's answer is.
  const loadedOf = new WeakMap<TripPage, OpenTrip>()
  function Open({ page }: { page: TripPage }) {
    if (!loadedOf.has(page)) loadedOf.set(page, { page, yours: null })
    const { page: now } = useCaughtUp(loadedOf.get(page)!)
    const [run] = useTripAction(() => "no")
    act_ = run
    draws += 1
    return (
      <>
        <p>{now.trip.name}</p>
        <b>{todayIn(now.trip.timeZone)}</b>
        <input />
        <input type="checkbox" />
        <div contentEditable suppressContentEditableWarning className="note" />
      </>
    )
  }
  const shown = () => host.querySelector("p")!.textContent
  const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)))
  /** Back on the page after this long away. */
  async function back(after = 61_000, event = "focus") {
    await wait(after)
    await act(async () => void window.dispatchEvent(new Event(event)))
    await wait(0)
  }
  const send = (type: string, target: EventTarget = window) => act(async () => void target.dispatchEvent(new Event(type, { bubbles: true })))
  const field = (selector: string) => host.querySelector<HTMLElement>(selector)!

  beforeEach(() => {
    vi.useFakeTimers({ now: NOON })
    vi.mocked(loadTrip).mockResolvedValue(trip("As it is now") as never)
    act(() => root.render(<Open page={opened} />))
  })

  it("on coming back, and once for a quick look at another tab and back", async () => {
    await back()
    expect(shown()).toBe("As it is now")
    expect(loadTrip).toHaveBeenCalledExactlyOnceWith("trip")
    await back(20_000)
    await back(20_000)
    expect(loadTrip).toHaveBeenCalledTimes(1)
    // Twice at once, as a browser says it: shown again and focused.
    await wait(61_000)
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"))
      window.dispatchEvent(new Event("focus"))
    })
    await wait(5_000)
    expect(loadTrip).toHaveBeenCalledTimes(2)
  })

  it("as soon as the signal is back, however lately it was read", async () => {
    await back(1_000, "online")
    expect(shown()).toBe("As it is now")
  })

  it("not on the way out", async () => {
    vi.spyOn(document, "hidden", "get").mockReturnValue(true)
    await wait(61_000)
    await send("visibilitychange", document)
    await wait(5_000)
    expect(loadTrip).not.toHaveBeenCalled()
  })

  /** Comes back while something is going on, then ends it. */
  async function waitsFor(end: () => void | Promise<void>) {
    await back()
    await wait(5_000)
    expect(loadTrip).not.toHaveBeenCalled()
    await act(async () => void (await end()))
    await wait(3_000)
    expect(loadTrip).toHaveBeenCalledTimes(1)
    expect(shown()).toBe("As it is now")
  }

  it("waits for a drag to end", async () => {
    await wait(61_000)
    await send("pointerdown")
    await waitsFor(() => void window.dispatchEvent(new Event("pointerup")))
  })

  it("waits for a field that was typed in to be left, and not for one only clicked into or a tick", async () => {
    field("input").focus()
    await send("input", field("input"))
    await waitsFor(() => field("input").blur())
    vi.mocked(loadTrip).mockClear()
    field("input").focus()
    field('input[type="checkbox"]').focus()
    await send("input", field('input[type="checkbox"]'))
    await back()
    expect(loadTrip).toHaveBeenCalledTimes(1)
  })

  it("waits for a pause in a note", async () => {
    await wait(61_000)
    await send("input", field(".note"))
    await send("focus")
    await wait(1_000)
    expect(loadTrip).not.toHaveBeenCalled()
    await wait(2_000)
    expect(loadTrip).toHaveBeenCalledTimes(1)
  })

  it("waits for a change that is being saved", async () => {
    let done: () => void = () => {}
    await act(async () => void act_(() => new Promise<void>((resolve) => void (done = resolve))))
    await waitsFor(() => done())
  })

  it.each(["dialog", "menu", "listbox"])("waits for an open %s to close", async (role) => {
    const window_ = document.createElement("div")
    window_.setAttribute("role", role)
    document.body.append(window_)
    await waitsFor(() => window_.remove())
  })

  it("says nothing when it can't be read, and tries again on the next return", async () => {
    vi.mocked(loadTrip).mockRejectedValueOnce(new Error("no signal"))
    await back()
    expect(shown()).toBe("As it was opened")
    await wait(120_000)
    expect(loadTrip).toHaveBeenCalledTimes(1)
    await back()
    expect(shown()).toBe("As it is now")
  })

  it("drops what it read when the trip changed here meanwhile", async () => {
    let answer: (page: TripPage) => void = () => {}
    vi.mocked(loadTrip).mockImplementationOnce((() => new Promise((resolve) => void (answer = resolve))) as never)
    await back()
    await wait(200)
    const changed = trip("Changed here")
    act(() => root.render(<Open page={changed} />))
    await act(async () => answer(trip("From before the change")))
    await wait(3_000)
    expect(shown()).toBe("Changed here")
    expect(loadTrip).toHaveBeenCalledTimes(1)
  })

  it("shows the router's own trip once that is read again", async () => {
    await back()
    act(() => root.render(<Open page={trip("Read by the router")} />))
    expect(shown()).toBe("Read by the router")
  })

  it("moves Today on the next morning, read or not", async () => {
    vi.mocked(loadTrip).mockRejectedValue(new Error("no signal"))
    const before = draws
    await back(20 * 3_600_000)
    expect(draws).toBeGreaterThan(before)
    expect(field("b").textContent).toBe("2026-12-28")
    expect(shown()).toBe("As it was opened")
  })
})
