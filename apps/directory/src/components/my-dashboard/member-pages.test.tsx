// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const calls = vi.hoisted(() => ({
  invalidate: vi.fn(async () => {}),
  me: vi.fn(),
  claim: vi.fn(),
  take: vi.fn(),
  error: vi.fn(),
  switchEmail: vi.fn(),
  move: vi.fn(),
}))
vi.mock("@tanstack/react-router", () => ({
  useRouter: () => ({ invalidate: calls.invalidate }),
  Link: ({ to, children, search: _search, params: _params, ...rest }: { to: string; children: React.ReactNode; search?: object; params?: object }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}))
vi.mock("@/lib/api/auth/auth", () => ({ loadCurrentUser: calls.me }))
vi.mock("@/lib/api/promotions/claims", () => ({ claimTheDeal: calls.claim, getClaimErrorMessage: () => "No." }))
vi.mock("@/lib/toast/error-toast", () => ({
  showErrorToast: calls.error,
  dismissErrorToast: vi.fn(),
  showChangeError: vi.fn(),
  dismissChangeError: vi.fn(),
}))
vi.mock("@/lib/api/my-dashboard/member", () => ({
  takeOfferedSeat: calls.take,
  switchMemberEmail: calls.switchEmail,
  showNameOnLists: vi.fn(),
  getMemberErrorMessage: () => "No.",
}))
vi.mock("@/lib/api/directory/saves", () => ({ moveSaved: calls.move, getSaveErrorMessage: () => "No." }))

import type * as React from "react"

import { MemberEmailsCard } from "@/components/my-dashboard/member-emails-card"
import { MoveSavedDialog, type MovingItem } from "@/components/my-dashboard/move-saved-dialog"
import { MemberNeedsYou } from "@/components/my-dashboard/needs-you-card"
import { ClaimBox } from "@/components/promotions/public/claim-box"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { SavedCollection } from "@/lib/api/directory/saves"

/** The member dashboard's parts that do something, and a public form that knows its member (task directory/52, Stage 3). */

Object.assign(globalThis, {
  IS_REACT_ACT_ENVIRONMENT: true,
  ResizeObserver: class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
})
Object.assign(Element.prototype, { hasPointerCapture: () => false, scrollIntoView: () => {} })

const host = document.createElement("div")
document.body.append(host)
let root = createRoot(host)
beforeEach(() => {
  root = createRoot(host)
  for (const call of Object.values(calls)) call.mockReset()
  calls.invalidate.mockResolvedValue(undefined)
})
afterEach(async () => {
  await act(async () => root.unmount())
  vi.useRealTimers()
})
const draw = (page: React.ReactNode) => act(async () => root.render(<TooltipProvider>{page}</TooltipProvider>))
const text = () => document.body.textContent ?? ""
const button = (words: string) => [...document.querySelectorAll("button")].find((each) => each.textContent?.trim() === words)!
const click = (words: string) => act(async () => button(words).click())
const box = (id: string) => document.getElementById(id) as HTMLInputElement
const type = (id: string, words: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(box(id), words)
    box(id).dispatchEvent(new Event("input", { bubbles: true }))
  })

describe("a form that knows its member", () => {
  const open = { limit: null, left: null, full: false, closed: false, membersOnly: false }
  const form = <ClaimBox promotionId="d1" box={open} member={false} />

  it("fills in the name and email, and says so when another email is typed", async () => {
    calls.me.mockResolvedValue({ name: "Maya Lee", email: "maya@example.test" })
    await draw(form)
    expect([box("deal-claim-name").value, box("deal-claim-email").value]).toEqual(["Maya Lee", "maya@example.test"])
    expect(text()).not.toContain("not your account's email")
    await type("deal-claim-email", "MAYA@example.test")
    expect(text()).not.toContain("not your account's email")
    await type("deal-claim-email", "other@example.test")
    expect(text()).toContain("This is not your account's email, so it will not show on your dashboard.")
  })

  it("never types over what somebody already wrote", async () => {
    let answer = (_user: object) => {}
    calls.me.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    await draw(form)
    await type("deal-claim-email", "typed@example.test")
    await act(async () => answer({ name: "Maya Lee", email: "maya@example.test" }))
    expect([box("deal-claim-name").value, box("deal-claim-email").value]).toEqual(["Maya Lee", "typed@example.test"])
  })

  it.each([["signed out", () => Promise.resolve(null)], ["a failed read", () => Promise.reject(new Error("down"))]])("stays empty when %s", async (_case, me) => {
    calls.me.mockImplementation(me)
    await draw(form)
    expect([box("deal-claim-name").value, box("deal-claim-email").value]).toEqual(["", ""])
  })
})

describe("Needs you", () => {
  const seat = (endsAt: Date) => [
    { id: "seat:1", title: "Cooking class", do: "take-seat" as const, signUpId: "s1", href: "/events/cooking-class", endsAt },
  ]

  it("takes a seat away the moment its time is up, and reads the page again", async () => {
    vi.useFakeTimers()
    await draw(<MemberNeedsYou email="maya@example.test" needs={seat(new Date(Date.now() + 5_000))} />)
    expect(text()).toContain("A seat came free")
    await act(async () => vi.advanceTimersByTime(4_000))
    expect(text()).toContain("A seat came free")
    await act(async () => vi.advanceTimersByTime(1_500))
    expect(text()).not.toContain("A seat came free")
    expect(calls.invalidate).toHaveBeenCalledOnce()
  })

  it("says why a seat could not be taken", async () => {
    calls.take.mockResolvedValue({ outcome: "ran-out" })
    await draw(<MemberNeedsYou email="maya@example.test" needs={seat(new Date(Date.now() + 60_000))} />)
    await click("Take the seat")
    expect(calls.take).toHaveBeenCalledWith("s1")
    expect(calls.error).toHaveBeenCalledWith("That seat went to the next person in line.")
  })
})

it("leaves the newsletter off until the emailed link is clicked", async () => {
  calls.switchEmail.mockResolvedValue({ confirmSent: true })
  await draw(
    <MemberEmailsCard choices={{ siteName: "Alpha", nameOnLists: false, alerts: 0, switches: [{ email: "newsletter", on: false }, { email: "automated", on: true }] }} />
  )
  await act(async () => box("email-newsletter").click())
  expect(calls.switchEmail).toHaveBeenCalledWith("newsletter", true)
  expect(box("email-newsletter").getAttribute("aria-checked")).toBe("false")
  expect(text()).toContain("Click the link in it, and the newsletter starts.")

  calls.switchEmail.mockResolvedValue({ confirmSent: false })
  await act(async () => box("email-automated").click())
  expect(box("email-automated").getAttribute("aria-checked")).toBe("false")
})

it("asks for a name before it starts a new list, then moves the place there", async () => {
  const from = { id: "l1", siteId: "alpha", name: "Saved" } as SavedCollection
  const item: MovingItem = { from, name: "Joe's Diner", subject: { listingId: "j1" } }
  calls.move.mockResolvedValue([])
  const [onClose, onMoved] = [vi.fn(), vi.fn()]
  await draw(<MoveSavedDialog item={item} lists={[from]} onClose={onClose} onMoved={onMoved} />)
  await click("Move")
  expect(text()).toContain("Give the new list a name.")
  expect(calls.move).not.toHaveBeenCalled()
  await type("move-saved-name", " Date night ")
  await click("Keep in both")
  expect(calls.move).toHaveBeenCalledWith({
    workspaceId: "alpha",
    fromId: "l1",
    to: { newName: "Date night" },
    keep: true,
    subject: { listingId: "j1" },
  })
  expect(onMoved).toHaveBeenCalledWith([])
  expect(onClose).toHaveBeenCalledOnce()
})
