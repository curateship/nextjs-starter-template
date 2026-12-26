// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const api = vi.hoisted(() => ({ addEventSignUp: vi.fn(), removeEventSignUp: vi.fn(), said: vi.fn() }))
vi.mock("@/lib/api/events/sign-ups", () => ({ ...api, getSignUpErrorMessage: String }))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: api.said, dismissErrorToast: vi.fn() }))

import * as React from "react"

import { EventDatesList } from "@/components/events/event-repeat-cards"
import { EventSignUpsFields } from "@/components/events/event-sign-ups-card"
import { TooltipProvider } from "@/components/ui/tooltip"

/** Two lists in an event's ⋮: its later dates, and who is signed up (task polish/38, Parts 20 and 26). */

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

let root: Root
beforeEach(() => {
  for (const door of Object.values(api)) door.mockReset()
  const host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.innerHTML = ""
})
const draw = (node: React.ReactNode) => act(async () => root.render(<TooltipProvider>{node}</TooltipProvider>))
const box = (id: string) => document.getElementById(id) as HTMLInputElement
const type = (id: string, value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(box(id), value)
    box(id).dispatchEvent(new Event("input", { bubbles: true }))
  })
const click = (name: string) =>
  act(async () => [...document.querySelectorAll("button")].find((each) => each.textContent?.trim() === name)!.click())

const date = (startDate: string, over = {}) => ({ id: startDate, startDate, startTime: "19:00", status: "published" as const, editedAlone: false, ...over })
const listed = () =>
  [...document.querySelectorAll("ul")].map((list) => [...list.querySelectorAll("button")].map((each) => each.textContent?.replace(/,.*/, "").trim()))

it("lists the dates still to come first, then the past ones, newest first", async () => {
  const opened = vi.fn()
  const dates = [date("2026-12-04"), date("2026-12-11"), date("2026-12-26"), date("2027-01-02", { status: "draft" })]
  await draw(<EventDatesList series={{ main: null, today: "2026-12-26", dates }} disabled={false} onOpenDate={opened} />)
  const [coming, past] = listed()
  expect(coming).toHaveLength(2)
  expect(past).toHaveLength(2)
  await act(async () => document.querySelectorAll<HTMLButtonElement>("ul button").forEach((each) => each.click()))
  // Today's own date is still to come, by the site's calendar.
  expect(opened.mock.calls.flat()).toEqual(["2026-12-26", "2027-01-02", "2026-12-11", "2026-12-04"])
  expect(document.querySelector("h3")?.textContent).toBe("Past")
})

it("says so when every later date has been, and has no Past heading when none has", async () => {
  await draw(<EventDatesList series={{ main: null, today: "2027-02-01", dates: [date("2027-01-02")] }} disabled={false} onOpenDate={vi.fn()} />)
  expect(document.body.textContent).toContain("No later date is still to come.")
  await draw(<EventDatesList series={{ main: null, today: "2027-01-01", dates: [date("2027-01-02")] }} disabled={false} onOpenDate={vi.fn()} />)
  expect(document.querySelector("h3")).toBeNull()
})

it("marks what is wrong when a person is added, and opens again with nothing marked", async () => {
  const nothing = vi.fn()
  await draw(
    <EventSignUpsFields
      eventId="e1"
      takesSignUps
      seats=""
      savedSeats={null}
      closeHours={null}
      question=""
      questionRequired={false}
      savedQuestion=""
      signUps={[]}
      waitingList={[]}
      disabled={false}
      seatsInvalid={false}
      onTakesSignUpsChange={nothing}
      onSeatsChange={nothing}
      onCloseHoursChange={nothing}
      onQuestionChange={nothing}
      onQuestionRequiredChange={nothing}
      onListsChange={nothing}
    />
  )
  const problems = () => ["name", "email"].map((each) => document.getElementById(`event-add-person-${each}-problem`)?.textContent)
  await click("Add a person")
  await type("event-add-person-name", "Ana")
  await click("Add to the list")
  expect(problems()).toEqual([undefined, "Enter a valid email address."])
  expect(document.activeElement).toBe(box("event-add-person-email"))
  expect(api.said).not.toHaveBeenCalled()
  expect(api.addEventSignUp).not.toHaveBeenCalled()
  await click("Cancel")
  await click("Add a person")
  expect(problems()).toEqual([undefined, undefined])
  await type("event-add-person-email", "ana@x.com")
  api.addEventSignUp.mockResolvedValue({ state: "added", lists: {} })
  await click("Add to the list")
  expect(api.addEventSignUp).toHaveBeenCalledWith(expect.objectContaining({ name: "Ana", email: "ana@x.com" }))
})
