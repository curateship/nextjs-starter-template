// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const said = vi.hoisted(() => ({ error: vi.fn() }))
const doors = vi.hoisted(() => ({
  sendEnquiry: vi.fn(),
  bookViewingTime: vi.fn(),
  sendRentalApplication: vi.fn(),
  postProperty: vi.fn(),
  resendPropertyConfirm: vi.fn(),
}))
const went = vi.hoisted(() => ({ to: vi.fn(), invalidate: vi.fn() }))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: said.error, dismissErrorToast: vi.fn() }))
vi.mock("@/lib/api/real-estate/visitor-forms", () => doors)
vi.mock("@/lib/api/real-estate/posting", () => ({ ...doors, getPostPropertyErrorMessage: () => "It did not go." }))
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <a href="/real-estate">{children}</a>,
  useNavigate: () => went.to,
  useRouter: () => ({ invalidate: went.invalidate }),
}))

import type * as React from "react"

import { ApplyToRent } from "@/components/real-estate/public/apply-to-rent"
import { AskAboutProperty } from "@/components/real-estate/public/ask-about-property"
import { BookViewing } from "@/components/real-estate/public/book-viewing"
import { PostPropertyForm } from "@/components/real-estate/public/post-property-form"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { PostPropertyForm as FormInfo } from "@/lib/api/real-estate/posting"
import type { PublicRealEstate } from "@/lib/api/real-estate/public"

/**
 * The forms a visitor or an owner with no account fills in (task polish/18,
 * Parts 4, 11, 13, 14, 22, 27 and 31), clicked through as they are drawn.
 */

let root: Root
beforeEach(() => {
  ;(globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  URL.createObjectURL = () => "blob:photo"
  URL.revokeObjectURL = () => {}
  for (const each of [said.error, went.to, went.invalidate, ...Object.values(doors)]) each.mockReset()
  const host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.innerHTML = ""
})

const draw = (form: React.ReactNode) => act(async () => root.render(<TooltipProvider>{form}</TooltipProvider>))
const box = (id: string) => document.getElementById(id) as HTMLInputElement
const problem = (id: string) => document.getElementById(`${id}-problem`)?.textContent ?? null
const button = (label: string) =>
  [...document.querySelectorAll("button")].find(
    (each) => (each.getAttribute("aria-label") ?? each.textContent?.trim()) === label
  )
const click = (label: string) =>
  act(async () => {
    const found = button(label)
    if (!found) throw new Error(`No "${label}" button`)
    found.click()
  })
const type = (id: string, value: string) =>
  act(async () => {
    const kind = box(id).tagName === "TEXTAREA" ? HTMLTextAreaElement : HTMLInputElement
    Object.getOwnPropertyDescriptor(kind.prototype, "value")!.set!.call(box(id), value)
    box(id).dispatchEvent(new Event("input", { bubbles: true }))
  })
/** From one box to another, as Tab does it. */
const leave = (from: string, to: string) =>
  act(async () => {
    box(from).focus()
    box(to).focus()
  })
const pick = (files: File[]) =>
  act(async () => {
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!
    Object.defineProperty(input, "files", { value: files, configurable: true })
    Object.defineProperty(input, "value", { value: "", writable: true, configurable: true })
    input.dispatchEvent(new Event("change", { bubbles: true }))
  })
const file = (name: string, type: string, size = 10) => new File([new Uint8Array(size)], name, { type })

describe("Ask about this property", () => {
  const property = { id: "p1", units: [], listerName: "Harbour Realty" } as unknown as PublicRealEstate
  const open = () => draw(<AskAboutProperty property={property} offerViewing={false} humanCheckSiteKey={null} />)

  it("checks a box as it is left, and only that one", async () => {
    await open()
    await type("ask-email", "sam")
    expect(problem("ask-email")).toBeNull()
    await leave("ask-email", "ask-message")
    expect(problem("ask-email")).toBe("Add an email they can reply to.")
    expect(problem("ask-name")).toBeNull()
    await type("ask-email", "sam@owner.test")
    expect(problem("ask-email")).toBeNull()
  })

  it("checks them all on Send, and goes to the first", async () => {
    await open()
    await click("Send")
    expect(doors.sendEnquiry).not.toHaveBeenCalled()
    expect([problem("ask-name"), problem("ask-message")]).toEqual(["Add your name.", "Write your message."])
    expect(document.activeElement?.id).toBe("ask-name")
  })
})

describe("Book a viewing", () => {
  const time = (id: string, day: string, clock: string, taken = false) => ({ id, day, clock, text: `${day}, ${clock}`, minutes: 30, taken })
  const open = () =>
    draw(
      <BookViewing
        propertyTitle="Brick house"
        times={[
          time("a", "Sat, Jan 9", "2 PM"),
          time("b", "Sat, Jan 9", "3 PM", true),
          time("c", "Sun, Jan 10", "2 PM"),
        ]}
        humanCheckSiteKey={null}
      />
    )

  it("writes each day once, and reads the day out with each time", async () => {
    await open()
    expect([...document.querySelectorAll("p")].filter((each) => each.textContent === "Sat, Jan 9")).toHaveLength(1)
    expect(button("Sat, Jan 9, 2 PM")?.textContent).toBe("2 PM")
    expect(button("Sun, Jan 10, 2 PM")?.textContent).toBe("2 PM")
    expect(document.body.textContent).toContain("3 PM · Taken")
    expect(button("Sat, Jan 9, 3 PM")).toBeUndefined()
  })

  it("keeps the full words in its window, checks a box as it is left, and opens empty the next time", async () => {
    await open()
    await click("Sat, Jan 9, 2 PM")
    expect(document.querySelector('[role="dialog"]')!.textContent).toContain("Brick house, Sat, Jan 9, 2 PM, for 30 minutes.")
    await type("viewing-email", "sam")
    await leave("viewing-email", "viewing-name")
    expect(problem("viewing-email")).toBe("Add an email the confirmation can go to.")
    await click("Cancel")
    await click("Discard changes")
    await click("Sun, Jan 10, 2 PM")
    expect(box("viewing-email").value).toBe("")
    expect(problem("viewing-email")).toBeNull()
  })
})

describe("Apply to rent", () => {
  const open = async () => {
    await draw(<ApplyToRent propertyId="p1" propertyTitle="Brick house" takesFiles humanCheckSiteKey={null} />)
    await click("Start an application")
  }

  it("checks a box as it is left, the day it asks for too", async () => {
    await open()
    await leave("rent-phone", "rent-moveIn")
    expect(problem("rent-phone")).toBe("Add a phone number they can call.")
    expect(problem("rent-moveIn")).toBeNull()
    await leave("rent-moveIn", "rent-references")
    expect(problem("rent-moveIn")).toBe("Pick the day you want to move in.")
  })

  it("doesn't complain about the day while its calendar is open", async () => {
    await open()
    await act(async () => box("rent-moveIn").focus())
    await click("Pick a date")
    expect(document.querySelector('[data-slot="popover-content"]')).not.toBeNull()
    await act(async () => document.querySelector<HTMLElement>('[data-slot="popover-content"] button')!.focus())
    expect(problem("rent-moveIn")).toBeNull()
  })

  it("goes to the first wrong box from the top, and says how much room is left", async () => {
    await open()
    await type("rent-name", "Sam")
    await type("rent-email", "sam@owner.test")
    await type("rent-phone", "416 555 0100")
    await click("Send application")
    // How many people is above the day.
    expect(document.activeElement?.id).toBe("rent-people")
    expect(document.body.textContent).toContain("0/2000")
  })

  it("keeps every reason short enough for the one line it has on a phone", async () => {
    await open()
    await click("Send application")
    const reasons = [...document.querySelectorAll('[role="dialog"] [id$="-problem"]')].map((each) => each.textContent ?? "")
    expect(reasons).toHaveLength(7)
    expect(reasons.filter((each) => each.length > 44)).toEqual([])
  })

  it("takes several files at once, keeps the good ones and names the rest", async () => {
    await open()
    await pick([file("letter.pdf", "application/pdf"), file("notes.txt", "text/plain"), file("pay.png", "image/png")])
    expect(button("Remove letter.pdf")).toBeDefined()
    expect(button("Remove pay.png")).toBeDefined()
    expect(said.error).toHaveBeenCalledWith("notes.txt is not a PDF or a picture.")
    await pick([file("a.pdf", "application/pdf"), file("b.pdf", "application/pdf")])
    expect(said.error).toHaveBeenLastCalledWith("An application takes 3 files. b.pdf was left out.")
    expect(button("Remove a.pdf")).toBeDefined()
    // Full, so there is nothing left to choose with.
    expect(button("Choose files")).toBeUndefined()
  })
})

describe("Post a property", () => {
  const pays = { kind: "pays", nth: 1, cents: 4000, currency: "cad", days: 90 }
  const form = {
    siteName: "Alpha",
    kinds: [],
    neighbourhoods: [],
    sections: [],
    terms: { sale: pays, rent: pays },
    photosAllowed: true,
    humanCheckSiteKey: null,
  } as unknown as FormInfo
  const open = () => draw(<PostPropertyForm form={form} />)
  const fill = async () => {
    await type("post-property-title", "Brick house")
    await type("post-property-price", "899000")
    await type("post-property-address", "48 Sample Ave, Toronto")
    await type("post-property-name", "Sam Owner")
    await type("post-property-email", "sam@owner.test")
    await act(async () => box("post-property-owns").click())
  }

  it("puts the cursor on the first wrong box, with the reason under it", async () => {
    await open()
    await type("post-property-title", "Brick house")
    await type("post-property-baths", "2.3")
    await click("Send property")
    expect(document.activeElement?.id).toBe("post-property-price")
    expect(problem("post-property-price")).toContain("Add the price first.")
    await type("post-property-price", "899000")
    await click("Send property")
    expect(document.activeElement?.id).toBe("post-property-baths")
    expect(problem("post-property-owns")).toContain("Tick that you own this property")
    expect(doors.postProperty).not.toHaveBeenCalled()
  })

  it("leaves at once when nothing was typed, and asks first when something was", async () => {
    await open()
    await click("Cancel")
    expect(went.to).toHaveBeenCalledTimes(1)
    went.to.mockReset()
    await type("post-property-title", "Brick house")
    await click("Cancel")
    expect(went.to).not.toHaveBeenCalled()
    await click("Keep editing")
    expect(box("post-property-title").value).toBe("Brick house")
    await click("Cancel")
    await click("Leave")
    expect(went.to).toHaveBeenCalledWith({ to: "/real-estate", search: {} })
  })

  it("keeps the good photos of a pick and names the one left out", async () => {
    await open()
    await pick([file("front.jpg", "image/jpeg"), file("notes.txt", "text/plain")])
    expect(said.error).toHaveBeenCalledWith("notes.txt has to be a JPG, PNG or WebP picture.")
    expect(document.body.textContent).toContain("Photos, 1 of 10")
  })

  it("sends the confirming email again from the card that follows, and says so", async () => {
    doors.postProperty.mockResolvedValue({ sent: true, email: "sam@owner.test" })
    doors.resendPropertyConfirm.mockResolvedValue({ sent: true })
    await open()
    await fill()
    await click("Send property")
    expect(document.body.textContent).toContain("Check your email")
    await click("Send it again")
    expect(doors.resendPropertyConfirm).toHaveBeenCalledWith({ email: "sam@owner.test", title: "Brick house" })
    expect(document.body.textContent).toContain("Sent again to sam@owner.test.")

    doors.resendPropertyConfirm.mockResolvedValue({ sent: false, problem: "Too many." })
    await click("Send it again")
    expect(said.error).toHaveBeenCalledWith("Too many.")
    expect(document.body.textContent).not.toContain("Sent again to")
  })
})
