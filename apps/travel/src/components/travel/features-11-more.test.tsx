// @vitest-environment jsdom
import * as React from "react"
import { act } from "react"
import type { Editor } from "@tiptap/core"
import { Trash2Icon } from "lucide-react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { DraftPlan } from "@/components/travel/draft-plan"
import { button, card, click, openList, openPanel, panel, press, repeat, screenIs, settle, startPanel, stopPanel, type, types } from "@/components/travel/panel-test-support"
import { PasteLinks } from "@/components/travel/paste-links"
import { PlaceRecord } from "@/components/travel/place-record"
import { RateTrip } from "@/components/travel/rate-trip"
import { SavingDocument } from "@/components/travel/saving-document"
import type { TripList } from "@/components/travel/trip-context"
import { addActivityFromLink } from "@/lib/api/travel/maps-link"
import { addSavedTips } from "@/lib/api/travel/place-tips"
import { editSavedPlace, saveAsPlace, unsaveAsPlace } from "@/lib/api/travel/saved-places"
import { createPlan, draftPlan, saveSuggested, suggestInCity } from "@/lib/api/travel/trip-draft"
import { cityFields } from "@/lib/travel/city"
import { TRAVEL_ERRORS } from "@/lib/travel/errors"
import type { YourPlaces } from "@/lib/travel/trip-places"
import { showErrorToast } from "@/lib/toast/error-toast"

/** Travel features 11, stages 6 and 7: rating, pasted links, notes and AI, with his Places. */

vi.mock("@/lib/api/travel/days", () => ({}))
vi.mock("@/lib/api/travel/trips", () => ({ saveTrip: vi.fn(async () => undefined), saveActivity: vi.fn(async () => undefined) }))
vi.mock("@/lib/api/travel/repeats", () => ({ saveRepeat: vi.fn(async () => undefined) }))
vi.mock("@/lib/api/travel/trip-notes", () => ({}))
vi.mock("@/lib/api/travel/trip-admin", () => ({}))
vi.mock("@/lib/api/travel/trip-draft", () => ({ createPlan: vi.fn(async () => ({ created: ["made"] })), draftPlan: vi.fn(), suggestInCity: vi.fn(), saveSuggested: vi.fn(async () => ({ ids: ["a"] })) }))
vi.mock("@/lib/api/travel/maps-link", () => ({ addActivityFromLink: vi.fn() }))
vi.mock("@/lib/api/travel/booking-email", () => ({}))
vi.mock("@/lib/api/travel/calendar", () => ({}))
vi.mock("@/lib/api/travel/place-tips", () => ({ addSavedTips: vi.fn() }))
vi.mock("@/lib/api/travel/saved-places", () => ({
  loadSavedPlace: vi.fn(async () => null), loadSavedPlaces: vi.fn(async () => []), editSavedPlace: vi.fn(async () => undefined),
  saveAsPlace: vi.fn(async () => undefined), unsaveAsPlace: vi.fn(async () => undefined),
}))
vi.mock("@/lib/api/travel/services", () => ({ searchPlaces: vi.fn(async () => []) }))
vi.mock("@/lib/api/travel/types", () => ({ getActivityTypes: vi.fn(async () => types) }))
vi.mock("@/components/travel/use-travel-services", () => ({ useTravelServices: () => ({ google: false, unsplash: false, mapsKey: null, ready: true }) }))
const signal = vi.hoisted(() => ({ off: false }))
vi.mock("@/components/travel/use-travel-offline", () => ({ useTravelOffline: () => signal.off }))
vi.mock("@/lib/travel/use-phone", () => ({ usePhone: () => screenIs.phone }))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: vi.fn(), dismissErrorToast: vi.fn() }))
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<object>()),
  Link: ({ children }: { children?: React.ReactNode }) => <a>{children}</a>,
  useNavigate: () => vi.fn(),
  useRouter: () => ({ invalidate: async () => {} }),
}))
vi.setConfig({ testTimeout: 30_000 })
// The editor measures its words, which jsdom can't.
const noRects = () => [] as unknown as DOMRectList
Range.prototype.getClientRects = noRects
Range.prototype.getBoundingClientRect = () => new DOMRect()
Object.assign(Text.prototype, { getClientRects: noRects, getBoundingClientRect: () => new DOMRect() })

const at = (name: string, city: string) => ({ name, address: `1 Street, ${city} 605-0862, Japan`, lat: null, lng: null, placeId: null })
const own = (title: string, city: string, typeId = "type-food") => ({
  id: title, title, typeId, place: at(title, city), ...cityFields(at(title, city)), line: null, been: false, deletedAt: null,
  photoUrl: null, photoCredit: null, website: null, menuUrl: null, phone: null, createdAt: "2099-01-01T00:00:00.000Z",
})
const yours = (...saved: ReturnType<typeof own>[]) => ({ saved, past: [] }) as unknown as YourPlaces
const JAPAN = { destination: "Kyoto, Japan", destinationCountry: "JP" } as never
const words = () => document.body.querySelector('[role="dialog"]')?.textContent ?? ""
const box = (id: string) => document.getElementById(id) as HTMLElement
const tick = async (id: string) => {
  await act(async () => box(id).click())
  await settle()
}
const doc = (...content: object[]) => JSON.stringify({ type: "doc", content })
const paragraph = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] })
async function editor() {
  await settle(30)
  return document.body.querySelector<HTMLElement & { editor: Editor }>(".tiptap")!.editor
}

beforeEach(() => {
  startPanel()
  signal.off = false
})
afterEach(stopPanel)

describe("Rate the trip's Save to Places (part 34)", () => {
  it("is ticked for a place that is there, saves and takes out, and isn't on a repeat", async () => {
    openPanel([card("Tea", 1, { done: true }), card("Omen", 1, { done: true })], { page: { savedIds: ["Omen"], repeats: [repeat("Gym", {}, { days: [{ day: 1, slot: 0, done: true }] } as never)] } }, <RateTrip back={false} onLeave={() => {}} onClose={() => {}} />)
    expect(box("rate-trip-save-Tea").getAttribute("aria-checked")).toBe("false")
    await tick("rate-trip-save-Tea")
    expect(saveAsPlace).toHaveBeenCalledWith("Tea")
    await click("Skip")
    expect(box("rate-trip-save-Omen").getAttribute("aria-checked")).toBe("true")
    await tick("rate-trip-save-Omen")
    expect(unsaveAsPlace).toHaveBeenCalledWith("Omen")
    await click("Back")
    expect(box("rate-trip-save-Tea")).toBeTruthy()
    await click("Skip")
    await click("Skip")
    expect(document.body.textContent).toContain("Gym")
    expect(document.body.querySelector('[id^="rate-trip-save-"]')).toBeNull()
  })
})

describe("Pasted links go in Places too (part 35)", () => {
  const typeLinks = () =>
    act(() => {
      const area = box("paste-links-text") as HTMLTextAreaElement
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(area, "https://maps.app.goo.gl/a https://maps.app.goo.gl/b")
      area.dispatchEvent(new Event("input", { bubbles: true }))
    })
  const paste = async (save: boolean) => {
    openPanel([], {}, <PasteLinks open tripId="trip-1" onClose={() => {}} onLanded={async () => {}} onOpenActivity={() => {}} />)
    expect(box("paste-links-save").getAttribute("aria-checked")).toBe("false")
    if (save) await tick("paste-links-save")
    typeLinks()
    await click("Add to Ideas")
    await settle(20)
  }

  it("is off at first, and says how many Places had no room for", async () => {
    vi.mocked(addActivityFromLink).mockResolvedValue({ id: "a", title: "Tea", photo: true } as never)
    await paste(false)
    expect(vi.mocked(addActivityFromLink).mock.calls.map((call) => call[2])).toEqual([false, false])
    expect(words()).not.toContain("saved to Places")
    stopPanel()
    startPanel()
    vi.mocked(addActivityFromLink)
      .mockResolvedValueOnce({ id: "a", title: "Tea", photo: true } as never)
      .mockResolvedValueOnce({ id: "b", title: "Omen", photo: true, notSaved: TRAVEL_ERRORS.tooManySavedPlaces } as never)
    await paste(true)
    expect(vi.mocked(addActivityFromLink).mock.calls.at(-1)![2]).toBe(true)
    expect(words()).toContain("Added 2 of 2")
    expect(words()).toContain(`1 place wasn't saved to Places. ${TRAVEL_ERRORS.tooManySavedPlaces}`)
  })

  it("goes on while it is shut, shows what landed when it opens again, and starts afresh after Done", async () => {
    let land!: (value: unknown) => void
    vi.mocked(addActivityFromLink)
      .mockReturnValueOnce(new Promise((resolve) => (land = resolve)) as never)
      .mockResolvedValueOnce({ id: "b", title: "Omen", photo: true } as never)
    function Shown() {
      const [open, setOpen] = React.useState(true)
      return (
        <>
          <button type="button" onClick={() => setOpen((was) => !was)}>
            Open or shut
          </button>
          <PasteLinks open={open} tripId="trip-1" onClose={() => setOpen(false)} onLanded={async () => {}} onOpenActivity={() => {}} />
        </>
      )
    }
    openPanel([], {}, <Shown />)
    typeLinks()
    await click("Add to Ideas")
    await click("Open or shut")
    expect(box("paste-links-text")).toBeNull()
    await act(async () => land({ id: "a", title: "Tea", photo: true }))
    await settle(20)
    await click("Open or shut")
    await settle()
    expect(words()).toContain("Added 2 of 2")
    await click("Done")
    await click("Open or shut")
    await settle()
    expect((box("paste-links-text") as HTMLTextAreaElement).value).toBe("")
  })
})

describe("Saved places in a trip's notes (part 36)", () => {
  const show = vi.fn()
  const list = { key: null, q: "", city: undefined, open: undefined, show, change: vi.fn() } as TripList
  const saved: string[] = []
  const draw = (value: string, held: YourPlaces | null, cards = [card("Tea", 1)]) =>
    openPanel(cards, { trip: JAPAN, value: { yours: held, list } }, <SavingDocument name="note" value={value} onSave={async (json) => saved.push(json)} />)
  const block = (savedPlaceId: string) => doc({ type: "notePlace", attrs: { savedPlaceId } })

  it("lists the trip's cards, then his places with the trip's cities first, and puts the one picked in the note", async () => {
    draw("", yours(own("Fuunji", "Tokyo"), own("Hoshi", "Kyoto")))
    const now = await editor()
    act(() => void now.chain().focus().insertContent("/pl").run())
    await settle()
    await act(async () => void now.view.dom.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })))
    await settle()
    const rows = () => [...document.body.querySelectorAll('[role="dialog"] section button')].map((each) => each.textContent)
    expect(words()).toContain("Your Places")
    expect(rows()).toEqual(["Tea", "HoshiKyoto", "FuunjiTokyo"])
    await type(box("note-card-search") as HTMLInputElement, "tokyo")
    expect(rows()).toEqual(["FuunjiTokyo"])
    await click("FuunjiTokyo")
    expect(now.getJSON().content![0]).toMatchObject({ type: "notePlace", attrs: { savedPlaceId: "Fuunji" } })
    expect(panel().textContent).toContain("Restaurant · Tokyo")
  })

  it("shows the name it has now, and opens All places on it, or on its card once it is on the trip", async () => {
    draw(block("Hoshi"), yours({ ...own("Hoshi", "Kyoto"), title: "Hoshi Ramen" }))
    await editor()
    await act(async () => [...panel().querySelectorAll("button")].find((each) => each.textContent?.includes("Hoshi Ramen"))!.click())
    expect(show).toHaveBeenLastCalledWith("all", undefined, "Hoshi")
    stopPanel()
    startPanel()
    draw(block("Hoshi"), yours(own("Hoshi", "Kyoto")), [card("On it", 1, { title: "Hoshi" })])
    await editor()
    await act(async () => [...panel().querySelectorAll("button")].find((each) => each.textContent?.includes("Hoshi"))!.click())
    expect(show).toHaveBeenLastCalledWith("all", undefined, "On it")
  })

  it("says when it is no longer in Places, and when they could not be read", async () => {
    draw(block("Gone"), yours())
    await editor()
    expect(panel().textContent).toContain("This place is no longer in Places.")
    stopPanel()
    startPanel()
    draw(block("Gone"), null)
    await editor()
    expect(panel().textContent).toContain("Your saved places could not be read.")
  })
})

describe("AI plans use his Places first (part 37)", () => {
  it("says which are from his Places, and one renamed is no longer that place", async () => {
    const item = { day: 1, typeId: null, startTime: "09:00", durationMinutes: 60 }
    vi.mocked(draftPlan).mockResolvedValue({ days: [1], items: [{ ...item, title: "Omen", savedPlaceId: "omen" }, { ...item, title: "Hoshi", savedPlaceId: "hoshi" }, { ...item, title: "Nijo", savedPlaceId: null }] })
    openPanel([], {}, <DraftPlan open tripId="trip-1" startDate={null} today={null} types={types} onClose={() => {}} onMade={async () => {}} />)
    await settle()
    await click(button("Draft 3 days") ? "Draft 3 days" : [...document.body.querySelectorAll("button")].find((each) => each.textContent?.startsWith("Draft "))!.textContent!.trim())
    expect(words().match(/From your Places/g)).toHaveLength(2)
    const hoshi = [...document.body.querySelectorAll<HTMLInputElement>('input[aria-label="Name"]')].find((each) => each.value === "Hoshi")!
    await type(hoshi, "Hoshi at night")
    expect(words().match(/From your Places/g)).toHaveLength(1)
    await click("Add 3 activities")
    expect(vi.mocked(createPlan).mock.calls[0][1].map((each) => [each.title, each.savedPlaceId])).toEqual([["Omen", "omen"], ["Hoshi at night", null], ["Nijo", null]])
  })
})

describe("Suggest more with AI (part 38)", () => {
  const cards = (...cities: string[]) => cities.map((city, index) => card(`Temple ${index}`, index + 1, { typeId: "type-sight", place: at(`Temple ${index}`, city), ...cityFields(at(`Temple ${index}`, city)) }))
  const menu = async () => {
    await click("More for cafes")
    return button("Suggest more with AI")
  }
  beforeEach(() => void vi.mocked(suggestInCity).mockResolvedValue({ items: [{ title: "Weekenders", reason: "Quiet." }, { title: "Kurasu", reason: "Good beans." }] }))

  it("asks at once with one city, and saves only the ticked ones", async () => {
    openList(cards("Kyoto"), { list: "type-cafe" }, { trip: JAPAN, value: { yours: yours() } })
    await menu()
    await click("Suggest more with AI")
    expect(suggestInCity).toHaveBeenCalledWith("trip-1", "type-cafe", { name: "Kyoto", country: "JP" })
    expect(words()).toContain("AI can name a place that has closed")
    expect(words()).toContain("Good beans.")
    await act(async () => document.body.querySelector<HTMLElement>('[aria-label="Add Kurasu"]')!.click())
    await click("Save 1 to Places")
    expect(saveSuggested).toHaveBeenCalledWith({ typeId: "type-cafe", city: { name: "Kyoto", country: "JP" }, titles: ["Weekenders"] })
    expect(document.body.querySelector('[role="dialog"]')).toBeNull()
  })

  it("asks which city first when there are several and none is picked in Filter", async () => {
    openList(cards("Tokyo", "Kyoto"), { list: "type-cafe" }, { trip: JAPAN, value: { yours: yours() } })
    await menu()
    await click("Suggest more with AI")
    expect(suggestInCity).not.toHaveBeenCalled()
    await click("Suggest")
    expect(showErrorToast).toHaveBeenCalledWith("Pick a city first.")
    await act(async () => press(box("suggest-places-city"), "Enter"))
    await settle()
    const tokyo = [...document.body.querySelectorAll<HTMLElement>('[role="option"]')].find((each) => each.textContent === "Tokyo")!
    await act(async () => press(tokyo, "Enter"))
    await settle()
    await click("Suggest")
    expect(vi.mocked(suggestInCity).mock.calls[0][2]).toMatchObject({ name: "Tokyo" })
  })

  it("isn't on All places, on flights or with no signal", async () => {
    openList(cards("Kyoto"), { list: "all" }, { trip: JAPAN, value: { yours: yours() } })
    await click("More for all places")
    expect(button("Suggest more with AI")).toBeUndefined()
    stopPanel()
    startPanel()
    openList(cards("Kyoto"), { list: "type-flight" }, { trip: JAPAN, value: { yours: yours() } })
    // Nothing to suggest and nothing to save, so it has no ⋮.
    expect(button("More for flights")).toBeUndefined()
    stopPanel()
    startPanel()
    openList(cards("Kyoto"), { list: "type-cafe" }, { trip: JAPAN, value: { yours: yours(), readOnly: true } })
    expect(button("More for cafes")).toBeUndefined()
  })
})

describe("Tips on a saved place (part 39)", () => {
  const TIPS = [{ type: "heading", attrs: { level: 3 }, content: [{ type: "text", text: "Tips" }] }, paragraph("Go early.")]
  function Place({ start }: { start: string }) {
    const [place, setPlace] = React.useState({ ...own("Omen", "Kyoto"), notes: start })
    return (
      <PlaceRecord
        row={{ kind: "saved", id: place.id, saved: { ...place, deletedAt: null } } as never}
        types={types}
        actions={[{ tick: "delete", label: "Delete", icon: Trash2Icon, destructive: true, act: () => {} }]}
        onSavedChange={(_id, change) => setPlace((was) => ({ ...was, ...change }) as never)}
        onRename={async () => null}
        onCardChange={() => {}}
        onTripsChanged={() => {}}
      />
    )
  }

  it("adds them under the notes from the footer, over Delete, and says why there are none", async () => {
    openPanel([], {}, <Place start={doc(paragraph("Before"))} />)
    await editor()
    expect(button("Add tips")!.closest("[data-record-footer]")).not.toBeNull()
    await click("More for this place")
    expect([...document.querySelectorAll("[data-action]")].map((each) => each.textContent).slice(-2)).toEqual(["Add tips", "Delete"])
    await click("More for this place")
    vi.mocked(addSavedTips).mockRejectedValueOnce(new Error(TRAVEL_ERRORS.tipsFailed))
    await click("Add tips")
    expect(showErrorToast).toHaveBeenCalledWith(TRAVEL_ERRORS.tipsFailed)
    vi.mocked(addSavedTips).mockResolvedValueOnce({ notes: doc(paragraph("Before"), ...TIPS) })
    await click("Add tips")
    expect((await editor()).getText()).toMatch(/Before\s+Tips\s+Go early\./)
  })

  it("keeps the words being typed as they land, and saves both", async () => {
    openPanel([], {}, <Place start={doc(paragraph("Before"))} />)
    const now = await editor()
    let answer: (value: { notes: string }) => void = () => {}
    vi.mocked(addSavedTips).mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))
    await click("Add tips")
    act(() => void now.chain().insertContentAt(7, " and during").run())
    await act(async () => answer({ notes: doc(paragraph("Before"), ...TIPS) }))
    await settle(750)
    expect(now.getText()).toMatch(/Before and during\s+Tips\s+Go early\./)
    const sent = vi.mocked(editSavedPlace).mock.calls.at(-1)![0].notes!
    expect(sent).toContain("Before and during")
    expect(sent).toContain("Go early.")
  })
})
