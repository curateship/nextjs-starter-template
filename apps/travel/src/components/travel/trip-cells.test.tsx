// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { toast } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { RenameCell } from "@/components/travel/cells"
import { CountdownCell, DatesCell, DaysCell, RatingCell, StatusCell, useTripRows } from "@/components/travel/trip-cells"
import { TooltipProvider } from "@/components/ui/tooltip"
import { addTripDays, removeTripDays } from "@/lib/api/travel/days"
import { loadTrip, saveTrip, type TripListRow } from "@/lib/api/travel/trips"

/** Travel trips 4, part 9: every column of the Trips table changes in its cell. */

vi.mock("@/lib/api/travel/days", () => ({ addTripDays: vi.fn(async () => undefined), removeTripDays: vi.fn(async () => undefined) }))
vi.mock("@/lib/api/travel/trips", () => ({ loadTrip: vi.fn(), saveTrip: vi.fn(async () => undefined) }))
const invalidate = vi.hoisted(() => vi.fn(async () => undefined))
vi.mock("@tanstack/react-router", async (original) => ({ ...(await original<object>()), useRouter: () => ({ invalidate }) }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(() => "toast-1"), dismiss: vi.fn() } }))

const TRIP = {
  id: "kyoto", name: "Kyoto", days: 5, startDate: "2099-01-19", status: "planning", rating: null,
} as unknown as TripListRow
const rate = vi.fn()

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>

function Row({ trip, readOnly }: { trip: TripListRow; readOnly: boolean }) {
  const rows = useTripRows()
  const cell = { trip, rows, readOnly }
  return (
    <TooltipProvider>
      {readOnly ? null : <RenameCell name={trip.name} maxLength={120} onSave={(name) => void rows.save(trip, { name })} />}
      <DatesCell {...cell} />
      {readOnly ? null : <CountdownCell {...cell} words="in 3 days" />}
      <DaysCell {...cell} />
      <StatusCell {...cell} />
      <RatingCell trip={trip} readOnly={readOnly} onRate={rate} />
      {rows.question}
    </TooltipProvider>
  )
}
const draw = (readOnly = false, patch: Partial<TripListRow> = {}) => act(() => root.render(<Row trip={{ ...TRIP, ...patch }} readOnly={readOnly} />))

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
  Object.assign(Element.prototype, { scrollIntoView: () => {}, hasPointerCapture: () => false, setPointerCapture: () => {}, releasePointerCapture: () => {} })
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  document.body.innerHTML = ""
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

const settle = () => act(async () => await new Promise((resolve) => setTimeout(resolve, 0)))
const button = (name: string) =>
  [...document.body.querySelectorAll<HTMLButtonElement>("button")].find((each) => (each.getAttribute("aria-label") ?? each.textContent?.trim()) === name)
const click = async (name: string) => {
  await act(async () => button(name)!.click())
  await settle()
}
/** Types in the box that is open and leaves it with Enter. */
async function enter(words: string) {
  const input = document.body.querySelector<HTMLInputElement>('[data-slot="popover-content"] input')!
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, words)
    input.dispatchEvent(new Event("input", { bubbles: true }))
  })
  await act(async () => void input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })))
  await act(async () => void input.dispatchEvent(new FocusEvent("focusout", { bubbles: true })))
  await settle()
}
/** The trip as the server has it, with so many cards on its last day. */
const serverHas = (days: number, last: number) =>
  vi.mocked(loadTrip).mockResolvedValue({ trip: { id: "kyoto", days }, activities: Array.from({ length: last }, () => ({ day: days })) } as never)

describe("the Trips table's cells", () => {
  it("saves a new name once, and never an empty one", async () => {
    draw()
    await click("Name of Kyoto")
    await enter("  Kyoto   in spring ")
    expect(vi.mocked(saveTrip).mock.calls).toEqual([[{ tripId: "kyoto", name: "Kyoto in spring" }]])
    await click("Name of Kyoto")
    await enter("  ")
    expect(saveTrip).toHaveBeenCalledTimes(1)
  })

  it("adds days at the end, and takes empty ones off without asking", async () => {
    draw()
    serverHas(5, 0)
    await click("Days of Kyoto: 5")
    await enter("7")
    expect(addTripDays).toHaveBeenCalledWith("kyoto", 5, 2)
    act(() => root.render(null))
    draw()
    await click("Days of Kyoto: 5")
    await enter("3")
    expect(removeTripDays).toHaveBeenCalledWith("kyoto", [4, 5], "ideas")
  })

  it("asks about the cards on the days that go, and Cancel takes none off", async () => {
    draw()
    serverHas(5, 2)
    await click("Days of Kyoto: 5")
    await enter("4")
    expect(document.body.textContent).toContain("Make Kyoto 4 days?")
    expect(removeTripDays).not.toHaveBeenCalled()
    await click("Cancel")
    expect(removeTripDays).not.toHaveBeenCalled()
    expect(document.body.textContent).not.toContain("Make Kyoto 4 days?")
  })

  it("refuses days that are no number or too many", async () => {
    draw()
    for (const words of ["0", "366", "ten"]) {
      await click("Days of Kyoto: 5")
      await enter(words)
      await act(async () => void document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })))
    }
    expect(loadTrip).not.toHaveBeenCalled()
    expect(toast.error).toHaveBeenCalled()
  })

  it("has the start and the end under Dates, no end before there is a start, and Rate the trip under Rating", async () => {
    draw()
    await click("Dates of Kyoto: 19 to 23 Jan 2099")
    expect([...document.body.querySelectorAll("label")].map((each) => each.textContent)).toEqual(["Start date", "End date"])
    await click("Rate Kyoto")
    expect(rate).toHaveBeenCalledTimes(1)
    act(() => root.render(null))
    draw(false, { startDate: null })
    await click("Dates of Kyoto: None")
    expect([...document.body.querySelectorAll("label")].map((each) => each.textContent)).toEqual(["Start date"])
  })

  it("only reads in the Bin and with no signal", () => {
    draw(true)
    expect(host.querySelectorAll("button")).toHaveLength(0)
    expect(host.textContent).toContain("Planning")
  })
})
