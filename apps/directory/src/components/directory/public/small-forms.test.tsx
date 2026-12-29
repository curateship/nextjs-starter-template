// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const doors = vi.hoisted(() => ({
  sendBallot: vi.fn(),
  signUp: vi.fn(),
  claimTheDeal: vi.fn(),
  messageOwner: vi.fn(),
  reportListingProblem: vi.fn(),
  loadEventSubmissionForm: vi.fn(),
  submitEvent: vi.fn(),
  submitListing: vi.fn(),
  showDealCode: vi.fn(),
}))
const said = vi.hoisted(() => ({ error: vi.fn() }))
const went = vi.hoisted(() => ({ to: vi.fn() }))
const words = vi.hoisted(() => () => "It did not go.")
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: said.error, dismissErrorToast: vi.fn() }))
vi.mock("@/lib/api/directory/awards", () => ({ ...doors, findOnBallot: vi.fn(), getBallotErrorMessage: words }))
vi.mock("@/lib/api/events/sign-ups", () => ({ ...doors, getSignUpErrorMessage: words }))
vi.mock("@/lib/api/promotions/claims", () => ({ ...doors, getClaimErrorMessage: words }))
vi.mock("@/lib/api/promotions/public", () => doors)
vi.mock("@/lib/api/directory/owner-messages", () => doors)
vi.mock("@/lib/api/directory/reports", () => ({ ...doors, getListingReportErrorMessage: words }))
vi.mock("@/lib/api/events/reports", () => ({}))
vi.mock("@/lib/api/jobs/reports", () => ({}))
vi.mock("@/lib/api/promotions/reports", () => ({}))
vi.mock("@/lib/api/real-estate/reports", () => ({}))
vi.mock("@/lib/api/events/submissions", () => ({ ...doors, getEventSubmissionErrorMessage: words, EVENT_SUBMISSION_TRAP: "website" }))
vi.mock("@/lib/api/directory/submissions", () => ({ ...doors, getSubmissionErrorMessage: words }))
vi.mock("@/components/directory/public/directory-suggestions", () => ({
  DirectorySuggestionList: () => null,
  useDirectorySuggestions: () => ({ inputProps: { onBlur: () => undefined } }),
}))
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <a href="/directory">{children}</a>,
  useNavigate: () => went.to,
  useRouter: () => ({ invalidate: vi.fn() }),
}))

import type * as React from "react"

import { AwardBallot } from "@/components/directory/public/award-ballot"
import { MessageOwnerButton } from "@/components/directory/public/message-owner-button"
import { ReportProblemButton } from "@/components/directory/public/report-problem-button"
import { ListingSubmissionForm } from "@/components/directory/public/submission-form"
import { EventSubmissionForm } from "@/components/events/public/event-submission-form"
import { SignUpBox } from "@/components/events/public/sign-up-box"
import { SuggestEventButton } from "@/components/events/public/suggest-event-button"
import { ClaimBox } from "@/components/promotions/public/claim-box"
import { TooltipProvider } from "@/components/ui/tooltip"

/** The small public forms, clicked through as they are drawn (task polish/21, Parts 5, 7, 8, 9, 15 and 19). */

let root: Root
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  Element.prototype.scrollIntoView = () => {}
  Element.prototype.hasPointerCapture = () => false
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  URL.createObjectURL = () => "blob:photo"
  URL.revokeObjectURL = () => {}
  for (const each of [said.error, went.to, ...Object.values(doors)]) each.mockReset()
  const host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.innerHTML = ""
})

const draw = (node: React.ReactNode) => act(async () => root.render(<TooltipProvider>{node}</TooltipProvider>))
const text = () => document.body.textContent ?? ""
const box = (id: string) => document.getElementById(id) as HTMLInputElement
const type = (id: string, value: string) =>
  act(async () => {
    const kind = box(id).tagName === "TEXTAREA" ? HTMLTextAreaElement : HTMLInputElement
    Object.getOwnPropertyDescriptor(kind.prototype, "value")!.set!.call(box(id), value)
    box(id).dispatchEvent(new Event("input", { bubbles: true }))
  })
const leave = (id: string) =>
  act(async () => {
    box(id).focus()
    box(id).blur()
  })
const button = (name: string) => [...document.querySelectorAll("button")].filter((each) => each.textContent?.trim() === name).at(-1)
const click = (name: string) =>
  act(async () => {
    const found = button(name)
    if (!found) throw new Error(`No "${name}" button in: ${[...document.querySelectorAll("button")].map((each) => each.textContent).join(" | ")}`)
    found.click()
  })
/** What the box says about itself, read the way a screen reader reaches it. */
const problem = (id: string) => {
  const described = box(id).getAttribute("aria-describedby")
  return box(id).getAttribute("aria-invalid") === "true" && described ? document.getElementById(described)?.textContent : null
}

const cafe = { id: "cafe", title: "Cafe Uno", image: "", area: "Annex" }
const ballot = (
  <AwardBallot
    awardId="a1"
    siteName="Alpha"
    picked={{}}
    questions={[{ id: "q1", title: "Best patio", ballot: 1, first: [cafe] }]}
  />
)

describe("the ballot", () => {
  const vote = async (email: string) => {
    await draw(ballot)
    await click("Cafe UnoAnnex")
    await act(async () => box("ballot-newsletter").click())
    await type("ballot-email", email)
    doors.sendBallot.mockResolvedValue({ sent: true, email })
    await click("Send my vote")
  }

  it("sends the same picks again to the same email", async () => {
    await vote("ada@example.com")
    expect(text()).not.toContain("Sent again")
    await click("Send it again")
    expect(doors.sendBallot).toHaveBeenCalledTimes(2)
    expect(doors.sendBallot.mock.calls[1]).toEqual(doors.sendBallot.mock.calls[0])
    expect(text()).toContain("Sent again to ada@example.com.")
    // The hourly limit still holds, and says so.
    doors.sendBallot.mockResolvedValue({ sent: false, problem: "You have sent 8 ballots in the last hour." })
    await click("Send it again")
    expect(said.error).toHaveBeenCalledWith("You have sent 8 ballots in the last hour.")
    expect(text()).not.toContain("Sent again")
  })

  it("goes back with every pick kept to use another email", async () => {
    await vote("ada@exmaple.com")
    await click("Use another email")
    expect(document.activeElement).toBe(box("ballot-email"))
    expect(box("ballot-email").value).toBe("ada@exmaple.com")
    expect(box("ballot-newsletter").getAttribute("aria-checked")).toBe("true")
    expect(text()).toContain("Your pick: Cafe Uno.")
    await type("ballot-email", "ada@example.com")
    doors.sendBallot.mockResolvedValue({ sent: true, email: "ada@example.com" })
    await click("Send my vote")
    expect(doors.sendBallot).toHaveBeenLastCalledWith(
      expect.objectContaining({ email: "ada@example.com", newsletter: true, picks: [{ questionId: "q1", listingId: "cafe" }] })
    )
    expect(text()).toContain("We sent a link to ada@example.com.")
    expect(text()).not.toContain("Sent again")
  })

  it("says what is wrong under the email box, and goes there on Send", async () => {
    await draw(ballot)
    await click("Cafe UnoAnnex")
    await type("ballot-email", "ada@")
    expect(problem("ballot-email")).toBeNull()
    await leave("ballot-email")
    expect(problem("ballot-email")).toBe("Enter a valid email address.")
    await click("Send my vote")
    expect(document.activeElement).toBe(box("ballot-email"))
    expect(said.error).not.toHaveBeenCalled()
    expect(doors.sendBallot).not.toHaveBeenCalled()
  })
})

const seats = {
  seats: null,
  left: null,
  full: false,
  closed: false,
  waitingList: false,
  closesAt: null,
  question: "Any allergies?",
  questionRequired: true,
  hostSees: false,
}

it("an event's Sign up box marks each wrong box and goes to the first", async () => {
  await draw(<SignUpBox eventId="e1" box={seats} />)
  await leave("sign-up-email")
  expect([problem("sign-up-name"), problem("sign-up-email")]).toEqual([null, "Enter a valid email address."])
  await click("Sign up")
  expect(problem("sign-up-name")).toBe("Enter your name.")
  expect(problem("sign-up-answer")).toBe("Answer this to sign up.")
  expect(document.activeElement).toBe(box("sign-up-name"))
  expect(said.error).not.toHaveBeenCalled()
  await type("sign-up-answer", "Nuts")
  expect(problem("sign-up-answer")).toBeNull()
  expect(text()).toContain("4/")
})

it("Claim this deal marks its boxes, and a claimed code has Copy", async () => {
  const write = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText: write } })
  await draw(<ClaimBox promotionId="p1" member={false} box={{ left: null, closed: false, full: false, membersOnly: false } as unknown as React.ComponentProps<typeof ClaimBox>["box"]} />)
  await click("Claim it")
  expect([problem("deal-claim-name"), problem("deal-claim-email")]).toEqual(["Enter your name.", "Enter a valid email address."])
  expect(document.activeElement).toBe(box("deal-claim-name"))
  expect(said.error).not.toHaveBeenCalled()

  await type("deal-claim-name", "Ada")
  await type("deal-claim-email", "ada@example.com")
  doors.claimTheDeal.mockResolvedValue({ done: true, code: "SAVE-10", emailed: true })
  await click("Claim it")
  await click("Copy")
  expect(write).toHaveBeenCalledWith("SAVE-10")
  expect(button("Copied")).toBeTruthy()
  write.mockRejectedValue(new Error("no"))
  await click("Copied")
  expect(said.error).toHaveBeenCalledWith("The code could not be copied. Select it and copy it by hand.")
  vi.unstubAllGlobals()
})

it("Message the owner marks each box, and opens clean", async () => {
  await draw(<MessageOwnerButton listingId="l1" title="Cafe Uno" humanCheckSiteKey={null} />)
  await click("Message the owner")
  await click("Send message")
  expect(["name", "email", "message"].map((each) => problem(`owner-message-${each}`))).toEqual([
    "Enter your name.",
    "Enter a valid email address.",
    "Write your message.",
  ])
  expect(document.activeElement).toBe(box("owner-message-name"))
  expect(doors.messageOwner).not.toHaveBeenCalled()
  expect(said.error).not.toHaveBeenCalled()
  await click("Cancel")
  await click("Message the owner")
  expect(problem("owner-message-name")).toBeNull()
})

it("Report a problem needs a note only for Something else, and an email only when it is filled in", async () => {
  await draw(<ReportProblemButton kind="listing" subjectId="l1" title="Cafe Uno" />)
  await click("Report a problem")
  const pick = async (label: string) => {
    await act(async () => {
      box("report-reason").focus()
      box("report-reason").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }))
    })
    await act(async () => {
      const option = [...document.querySelectorAll<HTMLElement>("[role=option]")].find((each) => each.textContent === label)!
      option.focus()
      option.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }))
    })
  }
  await pick("Something else")
  await click("Send the report")
  expect(problem("report-note")).toBe("Tell us in a line or two what is wrong.")
  expect(document.activeElement).toBe(box("report-note"))
  expect(problem("report-email")).toBeNull()
  // Another reason needs no note, so the red goes.
  await pick("Wrong opening hours")
  expect(problem("report-note")).toBeNull()
  await type("report-email", "ada@")
  await click("Send the report")
  expect(problem("report-email")).toBe("That does not look like an email address.")
  expect(doors.reportListingProblem).not.toHaveBeenCalled()
  await type("report-email", "")
  await click("Send the report")
  expect(doors.reportListingProblem).toHaveBeenCalledTimes(1)
})

const eventForm = { siteName: "Alpha", zone: "Eastern Time", today: "2026-12-25", photosAllowed: true, listingsOpen: false }

it("Suggest an event opens empty after a discard and after a send", async () => {
  doors.loadEventSubmissionForm.mockResolvedValue(eventForm)
  await draw(<SuggestEventButton />)
  await click("Suggest an event")
  await type("suggest-title", "Old event")
  await leave("suggest-submitterEmail")
  expect(problem("suggest-submitterEmail")).toBeTruthy()
  await click("Cancel")
  await click("Discard changes")
  await click("Suggest an event")
  expect(box("suggest-title").value).toBe("")
  expect(problem("suggest-submitterEmail")).toBeNull()
})

describe("Cancel on a page of its own", () => {
  it("asks on Add your listing only once something is there to lose", async () => {
    await draw(<ListingSubmissionForm form={{ siteName: "Alpha", categories: [] } as unknown as React.ComponentProps<typeof ListingSubmissionForm>["form"]} />)
    await click("Cancel")
    expect(went.to).toHaveBeenCalledWith({ to: "/directory" })
    went.to.mockReset()
    await type("submission-businessName", "Joe's Diner")
    await click("Cancel")
    expect(text()).toContain("Leave this form?")
    expect(went.to).not.toHaveBeenCalled()
    await click("Keep editing")
    expect(box("submission-businessName").value).toBe("Joe's Diner")
    await click("Cancel")
    await click("Leave")
    expect(went.to).toHaveBeenCalledWith({ to: "/directory" })
  })

  it("asks on Suggest an event for a photo alone", async () => {
    await draw(<EventSubmissionForm form={eventForm as unknown as React.ComponentProps<typeof EventSubmissionForm>["form"]} />)
    await act(async () => {
      const input = document.querySelector<HTMLInputElement>("input[type=file]")!
      Object.defineProperty(input, "files", { value: [new File(["x"], "poster.png", { type: "image/png" })] })
      input.dispatchEvent(new Event("change", { bubbles: true }))
    })
    await click("Cancel")
    expect(text()).toContain("What you typed and the photo you picked are not kept.")
    expect(went.to).not.toHaveBeenCalled()
  })
})

it("Add your listing goes to the first wrong box, with no pop-up", async () => {
  const form = { siteName: "Alpha", categories: [] }
  await draw(<ListingSubmissionForm form={form} />)
  await click("Send it in")
  expect(document.activeElement).toBe(box("submission-businessName"))
  expect(problem("submission-businessName")).toBe("This one is needed.")
  await type("submission-businessName", "Joe's Diner")
  await type("submission-contactEmail", "joe@")
  await click("Send it in")
  expect(document.activeElement).toBe(box("submission-contactEmail"))
  expect(problem("submission-contactEmail")).toBe("That does not look like an email address.")
  expect(said.error).not.toHaveBeenCalled()
  expect(doors.submitListing).not.toHaveBeenCalled()
})

it("Add your listing draws each category under its group, and a group can still be ticked", async () => {
  const row = (id: string, parentId: string | null = null) => ({ id, name: id, parentId })
  await draw(<ListingSubmissionForm form={{ siteName: "Alpha", categories: [row("Annex", "Area"), row("Bar", "Type"), row("Area"), row("Type")] }} />)
  const rows = () => [...document.querySelectorAll("label")].filter((each) => each.querySelector("[role=checkbox]"))
  expect(rows().map((each) => [each.textContent, each.closest("li")!.style.paddingLeft])).toEqual([["Area", ""], ["Annex", "1.5rem"], ["Type", ""], ["Bar", "1.5rem"]])
  await act(async () => rows()[2]!.querySelector<HTMLElement>("[role=checkbox]")!.click())
  await type("submission-businessName", "Joe's Diner")
  await type("submission-contactEmail", "joe@example.com")
  doors.submitListing.mockResolvedValue({ sent: true })
  await click("Send it in")
  expect(doors.submitListing).toHaveBeenCalledWith(expect.objectContaining({ categoryIds: ["Type"] }))
})

it("Suggest an event goes to Day without opening its calendar", async () => {
  await draw(<EventSubmissionForm form={eventForm as unknown as React.ComponentProps<typeof EventSubmissionForm>["form"]} />)
  await type("suggest-title", "Open mic")
  await click("Send suggestion")
  expect(document.activeElement).toBe(box("suggest-startDate"))
  expect(document.getElementById("suggest-startDate-problem")?.textContent).toBe("Pick the day it is on.")
  expect(document.querySelector("[role=grid]")).toBeNull()
  expect(said.error).not.toHaveBeenCalled()
  expect(doors.submitEvent).not.toHaveBeenCalled()
})
