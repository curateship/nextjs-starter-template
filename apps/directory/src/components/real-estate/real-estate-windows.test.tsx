// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const said = vi.hoisted(() => ({ error: vi.fn(), warning: vi.fn() }))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: said.error, dismissErrorToast: vi.fn() }))
vi.mock("sonner", () => ({ toast: { warning: said.warning } }))

import { RealEstateTimesDialog } from "@/components/real-estate/real-estate-times-dialog"
import { RealEstateUnitsDialog } from "@/components/real-estate/real-estate-units-dialog"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { RealEstateTimes } from "@/lib/real-estate/real-estate-times"

/**
 * The two forms an agent and an admin share, in the agent's windows (task polish/18, Parts 1, 8, 32
 * and 33): a refused Save marks the box and takes the cursor there, and one
 * that emails somebody asks first.
 */

const times: RealEstateTimes = {
  today: "2099-01-05",
  openHouses: [],
  viewingTimes: [
    { id: "booked", day: "2099-01-10", starts: "18:00", minutes: 30, places: 2, booked: 2 },
    { id: "free", day: "2099-01-10", starts: "19:00", minutes: 30, places: 1, booked: 0 },
  ],
}

let root: Root
beforeEach(() => {
  ;(globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  said.error.mockReset()
  said.warning.mockReset()
  const host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.innerHTML = ""
})

const draw = (window: React.ReactNode) => act(async () => root.render(<TooltipProvider>{window}</TooltipProvider>))
const box = (id: string) => document.getElementById(id) as HTMLInputElement
const buttons = (label: string) =>
  [...document.querySelectorAll("button")].filter((each) => each.textContent?.trim() === label)
const click = (label: string, index = 0) =>
  act(async () => {
    const found = buttons(label)[index]
    if (!found) throw new Error(`No "${label}" button`)
    found.click()
  })
const type = (id: string, value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(box(id), value)
    box(id).dispatchEvent(new Event("input", { bubbles: true }))
  })

describe("the open houses and viewing times window", () => {
  const open = async (save = vi.fn().mockResolvedValue({ ...times, notEmailed: [] })) => {
    const onClose = vi.fn()
    await draw(
      <RealEstateTimesDialog
        propertyId="p1"
        title="Brick house"
        load={async () => times}
        save={save}
        message={(error) => (error as Error).message}
        onClose={onClose}
        onSaved={vi.fn()}
      />
    )
    return { save, onClose }
  }

  it("marks the box, puts the cursor there and names the time", async () => {
    const { save } = await open()
    await type("viewing-time-free-places", "0")
    await click("Save changes")
    expect(save).not.toHaveBeenCalled()
    expect(said.error).toHaveBeenCalledWith("Viewing time 2: It takes from 1 to 20 bookings.")
    expect(document.activeElement?.id).toBe("viewing-time-free-places")
    expect(box("viewing-time-free-places").getAttribute("aria-invalid")).toBe("true")
    expect(document.getElementById("viewing-time-free-problem")?.textContent).toBe("It takes from 1 to 20 bookings.")

    // A row added after the refusal starts clean, and putting the box right clears it.
    await click("Add an open house")
    expect(box("open-house-new-0-day").getAttribute("aria-invalid")).toBeNull()
    await type("viewing-time-free-places", "3")
    expect(document.getElementById("viewing-time-free-problem")).toBeNull()
  })

  it("asks before emailing the people who booked, and saves only on a yes", async () => {
    const { save, onClose } = await open()
    await type("viewing-time-booked-starts", "12:00")
    await click("Save changes")
    expect(save).not.toHaveBeenCalled()
    expect(document.body.textContent).toContain("Sat, Jan 10, 6 PM moves to Sat, Jan 10, 12 PM.")
    expect(document.body.textContent).toContain("2 people have booked it.")
    await click("Save and email them")
    expect(save).toHaveBeenCalledTimes(1)
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(said.warning).not.toHaveBeenCalled()
  })

  it("asks nothing when no booked time moved, and says whose email did not go", async () => {
    const save = vi.fn().mockResolvedValue({ ...times, notEmailed: ["a@x.test"] })
    await open(save)
    await type("viewing-time-free-starts", "12:00")
    await click("Save changes")
    expect(save).toHaveBeenCalledTimes(1)
    expect(buttons("Save and email them")).toHaveLength(0)
    expect(said.warning).toHaveBeenCalledWith(
      "The times are saved, but the email did not go to a@x.test. Tell them yourself."
    )
  })

  it("shows the rows again when the server refuses", async () => {
    const save = vi.fn().mockRejectedValue(new Error("One of those viewing times has already started."))
    const { onClose } = await open(save)
    await click("Remove")
    await click("Save changes")
    expect(document.body.textContent).toContain("Sat, Jan 10, 6 PM is removed.")
    await click("Save and email them")
    expect(said.error).toHaveBeenCalledWith("One of those viewing times has already started.")
    expect(onClose).not.toHaveBeenCalled()
    expect(buttons("Save and email them")).toHaveLength(0)
    expect(buttons("Save changes")).toHaveLength(1)
  })

  it("adds a viewing time that follows the last one", async () => {
    await open()
    await click("Add a viewing time")
    expect(box("viewing-time-new-0-day").textContent).toContain("January 10")
    expect(box("viewing-time-new-0-starts").value).toBe("19:30")
  })
})

describe("the Units window", () => {
  const unit = { id: "u1", name: "204", rentCents: 210_000, beds: 1, baths: 1, sizeSqft: 500, freeFrom: null, rented: true }
  const open = async () => {
    const onSave = vi.fn().mockResolvedValue(undefined)
    await draw(
      <RealEstateUnitsDialog
        open
        title="Quay Lofts"
        units={[unit]}
        message={(error) => (error as Error).message}
        onClose={vi.fn()}
        onSave={onSave}
      />
    )
    return onSave
  }

  it("names the unit and marks its box", async () => {
    const onSave = await open()
    await type("property-unit-u1-baths", "1.3")
    await click("Save changes")
    expect(onSave).not.toHaveBeenCalled()
    expect(said.error).toHaveBeenCalledWith("Unit 204: Bathrooms count in halves, like 2 or 2.5.")
    expect(document.activeElement?.id).toBe("property-unit-u1-baths")
    expect(box("property-unit-u1-baths").getAttribute("aria-invalid")).toBe("true")
    expect(box("property-unit-u1-beds").getAttribute("aria-invalid")).toBe("false")
  })

  it("starts a new unit with the last one's rooms and size, and the cursor in its name", async () => {
    const onSave = await open()
    await click("Add a unit")
    const typed = ["name", "rent", "beds", "baths", "size"].map((name) => box(`property-unit-new-0-${name}`).value)
    expect(typed).toEqual(["", "", "1", "1", "500"])
    expect(document.activeElement?.id).toBe("property-unit-new-0-name")
    await click("Save changes")
    expect(said.error).toHaveBeenCalledWith("Unit 2: Give it a name or a number.")

    await type("property-unit-new-0-name", "205")
    await type("property-unit-new-0-rent", "2,200")
    await click("Save changes")
    expect(onSave.mock.calls[0]![0][1]).toEqual({
      id: undefined,
      name: "205",
      rentCents: 220_000,
      beds: 1,
      baths: 1,
      sizeSqft: 500,
      freeFrom: null,
      rented: false,
    })
  })
})
