// @vitest-environment jsdom
import * as React from "react"
import { act } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  button, card, click, column, formField, openPanel, screenIs, settle, startPanel, stopPanel, type,
} from "@/components/travel/panel-test-support"
import { GapLine } from "@/components/travel/day-board-parts"
import { makeActivityFromLink } from "@/lib/api/travel/maps-link"
import { makeActivity, saveDayInfo } from "@/lib/api/travel/trips"
import { showErrorToast } from "@/lib/toast/error-toast"

/** A day's heading and its "+", as Tyler asked for them on 27 Dec 2026 after Travel features 9. */

vi.mock("@/lib/api/travel/days", () => ({}))
vi.mock("@/lib/api/travel/trips", () => ({ makeActivity: vi.fn(async () => ({ id: "new" })), saveDayInfo: vi.fn(async () => undefined) }))
vi.mock("@/lib/api/travel/repeats", () => ({}))
vi.mock("@/lib/api/travel/trip-notes", () => ({}))
vi.mock("@/lib/api/travel/trip-admin", () => ({}))
vi.mock("@/lib/api/travel/trip-draft", () => ({}))
vi.mock("@/lib/api/travel/maps-link", () => ({ makeActivityFromLink: vi.fn(async () => ({ id: "new", missing: [] })) }))
vi.mock("@/lib/api/travel/booking-email", () => ({}))
vi.mock("@/lib/api/travel/calendar", () => ({}))
vi.mock("@/lib/api/travel/saved-places", () => ({}))
vi.mock("@/lib/api/travel/services", () => ({ searchPlaces: vi.fn(async () => []) }))
vi.mock("@/lib/api/travel/types", () => ({}))
vi.mock("@/components/travel/use-travel-services", () => ({ useTravelServices: () => ({ google: false, unsplash: false, mapsKey: null, ready: true }) }))
vi.mock("@/components/travel/use-travel-offline", () => ({ useTravelOffline: () => false }))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: vi.fn(), dismissErrorToast: vi.fn() }))
vi.mock("@/lib/travel/use-phone", () => ({ usePhone: () => screenIs.phone }))
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<object>()),
  Link: ({ children }: { children?: React.ReactNode }) => <a>{children}</a>,
  useNavigate: () => vi.fn(),
  useRouter: () => ({ invalidate: async () => {} }),
}))
vi.setConfig({ testTimeout: 30_000 })

beforeEach(startPanel)
afterEach(stopPanel)

const LINK = "https://maps.app.goo.gl/AbC123"
const LUNCH = card("Lunch", 1, { startTime: "13:00", durationMinutes: 60 })
const menu = () => [...document.body.querySelectorAll('[aria-label^="Add to "][data-slot="popover-content"] button')].map((each) => each.textContent)
const linkBox = () => document.body.querySelector<HTMLInputElement>('input[id$="-link"]')
const describeBox = (day: number) => column(day).querySelector<HTMLTextAreaElement>("textarea")
const submit = async (box: HTMLInputElement) => {
  await act(async () => box.form!.requestSubmit())
  await settle()
}

describe("a day's +", () => {
  it("offers New activity, Search your Places, a Google Maps link and the description, which Ideas has not", async () => {
    openPanel([LUNCH])
    await click("Add to Day 2")
    expect(menu()).toEqual(["New activity", "Search your Places", "Google Maps link", "Add a description"])
    await click("Add to Day 2")
    await click("Add to Ideas")
    expect(menu()).toEqual(["New activity", "Search your Places", "Google Maps link"])
  })

  it("opens New activity without the link box, which + Add's own still has", async () => {
    openPanel([LUNCH])
    await click("Add to Day 1")
    await click("New activity")
    expect(formField("time").value).toBe("8:00 AM")
    expect(linkBox()).toBeNull()
    // Closed with Escape, the keyboard is back on the "+" it came from.
    await act(async () => void formField("title").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })))
    await settle(50)
    expect(document.activeElement).toBe(button("Add to Day 1"))
    await click("Add")
    await click("New activity")
    expect(linkBox()).not.toBeNull()
  })

  it("makes one from the link alone, on that day at its next free time", async () => {
    const now = openPanel([card("Breakfast", 2, { startTime: "08:00", durationMinutes: 60 })])
    await click("Add to Day 2")
    await click("Google Maps link")
    expect(document.body.querySelectorAll("form input")).toHaveLength(1)
    await submit(linkBox()!)
    expect(vi.mocked(showErrorToast).mock.calls.at(-1)![0]).toBe("Paste a Google Maps link.")
    await type(linkBox()!, LINK)
    await submit(linkBox()!)
    expect(vi.mocked(makeActivityFromLink).mock.calls).toEqual([[expect.objectContaining({ link: LINK, title: "", day: 2, startTime: "09:00" })]])
    expect(makeActivity).not.toHaveBeenCalled()
    expect(now.opened).toEqual(["new"])
  })

  it("turns into the link box when a link is pasted into Name", async () => {
    openPanel([LUNCH])
    await click("Add to Day 1")
    await click("New activity")
    const paste = Object.assign(new Event("paste", { bubbles: true, cancelable: true }), { clipboardData: { getData: () => LINK } })
    await act(async () => void formField("title").dispatchEvent(paste))
    expect(linkBox()!.value).toBe(LINK)
    await submit(linkBox()!)
    expect(vi.mocked(makeActivityFromLink).mock.calls[0][0]).toMatchObject({ link: LINK, title: "" })
  })

  it("opens the day's description to be written, with the cursor in it", async () => {
    openPanel([LUNCH], { trip: { dayInfo: [{ note: "" }, { note: "Old town" }, { note: "" }] as never } })
    await click("Add to Day 2")
    expect(menu().at(-1)).toBe("Edit description")
    await click("Edit description")
    expect(describeBox(2)!.value).toBe("Old town")
    expect(document.activeElement).toBe(describeBox(2))
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(describeBox(2), "Old town, slowly")
      describeBox(2)!.dispatchEvent(new Event("input", { bubbles: true }))
    })
    await act(async () => void describeBox(2)!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })))
    await settle()
    expect(vi.mocked(saveDayInfo).mock.calls[0][0]).toMatchObject({ day: 2, note: "Old town, slowly" })
    expect(describeBox(2)).toBeNull()
  })

  it("the day's bar and its fold arrows show no tooltip, on the keyboard either", async () => {
    openPanel([LUNCH])
    for (const name of ["Add to Day 1", "Fold Day 1", "Day 1: 1h of 12h planned"]) {
      await act(async () => button(name)!.focus())
      await settle(50)
      expect(document.body.querySelector('[role="tooltip"]')).toBeNull()
    }
  })
})

describe("folding days", () => {
  const folded = () => [1, 2, 3].filter((day) => column(day).hasAttribute("data-folded"))

  it("folds one day by its own arrows, left of its +, which show while it is pointed at, and opens it again", async () => {
    openPanel([LUNCH])
    expect(button("Fold Day 1")!.className).toContain("opacity-0 group-hover/column:opacity-100")
    const names = [...column(1).querySelectorAll("[data-day-top] button")].map((each) => each.getAttribute("aria-label"))
    expect(names.indexOf("Fold Day 1")).toBe(names.indexOf("Add to Day 1") - 1)
    await click("Fold Day 1")
    expect(folded()).toEqual([1])
    await click("Unfold Day 1")
    expect(folded()).toEqual([])
  })

  it("is for every day at once in the ⋮, and a folded one opens alone", async () => {
    openPanel([LUNCH])
    await act(async () => void column(1).querySelector("[aria-roledescription]")!.dispatchEvent(new MouseEvent("dblclick", { bubbles: true })))
    expect(folded()).toEqual([])
    await click("More for this trip")
    await click("Fold all days", document.body.querySelector('[aria-label="More for this trip"][data-slot="popover-content"]')!)
    expect(folded()).toEqual([1, 2, 3])
    await click("Unfold Day 2")
    expect(folded()).toEqual([1, 3])
    await click("More for this trip")
    expect(document.body.querySelector('[data-slot="popover-content"]')!.textContent).toContain("Fold all days")
  })

  it("isn't in the ⋮ or on the day on a phone", async () => {
    screenIs.phone = true
    openPanel([LUNCH])
    expect(button("Fold Day 1")).toBeUndefined()
    await click("More for this trip")
    expect(document.body.textContent).not.toContain("Fold all days")
    screenIs.phone = false
  })
})

describe("the line between two cards", () => {
  it("has a dot before the way there only after some free time", () => {
    const words = (free: number | null) => renderToStaticMarkup(<GapLine free={free} from={null} extra="20 min walk" />).replace(/<[^>]+>/g, "")
    expect([words(60), words(null)]).toEqual(["1h free· 20 min walk", "20 min walk"])
  })

  it("is drawn only with something to say on it", async () => {
    openPanel([LUNCH, card("Museum", 1, { startTime: "15:00", durationMinutes: 60 })])
    const between = () => [...column(1).querySelectorAll("li")].filter((each) => each.querySelector(":scope > .bg-border"))
    // The free time is on the half-hour times below, so the line has nothing left to say.
    expect(between()).toHaveLength(0)
    await click("More for this trip")
    await click("Hide times")
    expect(between().map((each) => each.textContent)).toEqual(["1h free"])
  })
})
