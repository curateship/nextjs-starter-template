// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const said = vi.hoisted(() => ({ error: vi.fn() }))
const doors = vi.hoisted(() => ({
  withdrawMyProperty: vi.fn(),
  postMyPropertyAgain: vi.fn(),
  manageMyProperty: vi.fn(),
}))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: said.error, dismissErrorToast: vi.fn(), useErrorToast: vi.fn() }))
vi.mock("@/lib/api/real-estate/owner", () => ({
  withdrawMyProperty: doors.withdrawMyProperty,
  postMyPropertyAgain: doors.postMyPropertyAgain,
  loadMyPropertyTimes: vi.fn(),
  saveMyPropertyTimes: vi.fn(),
  getOwnerRealEstateErrorMessage: (error: Error) => error.message,
}))
vi.mock("@/lib/api/real-estate/posting", () => ({ manageMyProperty: doors.manageMyProperty, loadManagedProperty: vi.fn() }))
vi.mock("@/lib/api/directory/featured", () => ({}))
vi.mock("@/components/directory/featured-plans-popover", () => ({ FeaturedPlansPopover: () => null }))
vi.mock("@/components/real-estate/owner-real-estate-dialog", () => ({ OwnerRealEstateDialog: () => null }))
vi.mock("@/components/real-estate/real-estate-times-dialog", () => ({ RealEstateTimesDialog: () => null }))
vi.mock("@/components/directory/public/directory-error", () => ({ DirectoryRouteError: () => null }))
vi.mock("@/components/directory/public/directory-frame", () => ({
  DirectoryFrame: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
}))
vi.mock("@/lib/branding", () => ({ usePublicHeader: () => ({ sticky: true }) }))
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<typeof import("@tanstack/react-router")>()),
  Link: ({ to, children }: { to: string; children: React.ReactNode }) => <a href={to}>{children}</a>,
  useRouter: () => ({ invalidate: vi.fn() }),
}))
// Drawn whether it is open or not, as the real one is while it fades out.
vi.mock("@/components/ui/confirm-dialog", () => ({
  ConfirmDialog: ({ open, title, description, confirmLabel, onConfirm, onOpenChange }: ConfirmProps) => (
    <section data-open={open}>
      <h2>{title}</h2>
      <p>{description}</p>
      <button type="button" onClick={onConfirm}>{`Yes: ${String(confirmLabel)}`}</button>
      <button type="button" onClick={() => onOpenChange(false)}>{`No: ${String(confirmLabel)}`}</button>
    </section>
  ),
}))

import type * as React from "react"

import { MyEnquiries } from "@/components/real-estate/my-enquiries"
import { OwnerRealEstateCard } from "@/components/real-estate/owner-real-estate"
import { FormSpot, JumpToForms } from "@/components/real-estate/public/jump-to-forms"
import type { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { OwnedListing } from "@/lib/api/directory/claims"
import type { OwnerProperty } from "@/lib/api/real-estate/owner"
import type { ManagedProperty } from "@/lib/api/real-estate/posting"
import { emptyRealEstateDetails } from "@/lib/real-estate/real-estate-fields"
import { Route as ManageRoute } from "@/routes/real-estate_.manage"

type ConfirmProps = React.ComponentProps<typeof ConfirmDialog>

/** What a poster can take back, and the ways to a property's forms (task polish/18, Parts 7, 16, 23, 27, 29 and 30). */

let root: Root
beforeEach(() => {
  ;(globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  const host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.innerHTML = ""
  vi.restoreAllMocks()
  vi.resetAllMocks()
})

const draw = (node: React.ReactNode) => act(async () => root.render(<TooltipProvider>{node}</TooltipProvider>))
const text = () => document.body.textContent ?? ""
const nameOf = (button: Element) => button.getAttribute("aria-label") ?? button.textContent?.trim() ?? ""
const names = () => [...document.querySelectorAll("button")].map(nameOf)
const button = (name: string) => {
  const found = [...document.querySelectorAll("button")].find((each) => nameOf(each) === name)
  if (!found) throw new Error(`No "${name}" button among ${names().join(" / ")}`)
  return found
}
const click = (name: string) => act(async () => button(name).click())
/** The heading of the confirm window whose button says this. */
const windowOf = (confirmLabel: string) => button(`Yes: ${confirmLabel}`).closest("section")!

describe("the Properties card in the business dashboard", () => {
  const property = (title: string, over: Partial<OwnerProperty> = {}): OwnerProperty => ({
    id: title,
    slug: "a-home",
    status: "active",
    endReason: null,
    showAsEnded: false,
    listedAt: null,
    endsAt: null,
    endedAt: null,
    reviewNote: "",
    refusedAt: null,
    feeCents: null,
    feeCurrency: null,
    change: null,
    details: { ...emptyRealEstateDetails(), title },
    units: [],
    counts: null,
    featured: false,
    ...over,
  })
  const card = (...properties: OwnerProperty[]) =>
    draw(
      <OwnerRealEstateCard
        listing={{ listingId: "l1", siteId: "s1", title: "Harbour Realty", siteName: "Eat Drink Toronto", siteUrl: "" } as OwnedListing}
        owner={{ properties: { l1: properties }, mayPost: [], sites: { s1: { on: true } } }}
        featuredOnSale={[]}
        onPeople={vi.fn()}
      />
    )

  it("takes back a property that waits, and keeps its name while the window closes", async () => {
    doors.withdrawMyProperty.mockResolvedValue({ withdrawn: true })
    await card(property("Loft on King West", { status: "waiting" }))
    expect(names()).not.toContain("Change, Loft on King West")
    await click("Withdraw, Loft on King West")
    expect(windowOf("Withdraw").dataset.open).toBe("true")
    expect(windowOf("Withdraw").textContent).toContain("Withdraw Loft on King West?")
    await click("Yes: Withdraw")
    expect(doors.withdrawMyProperty).toHaveBeenCalledWith("Loft on King West")
    expect(windowOf("Withdraw").dataset.open).toBe("false")
    expect(windowOf("Withdraw").textContent).toContain("Withdraw Loft on King West?")
    expect(said.error).not.toHaveBeenCalled()
  })

  it("takes back only the change of a property that is up, and says why when it is too late", async () => {
    doors.withdrawMyProperty.mockResolvedValue({ withdrawn: false, problem: "Somebody has already dealt with this one." })
    await card(property("Semi on Jones", { change: { status: "waiting", note: "" } }))
    expect(names()).not.toContain("Change, Semi on Jones")
    await click("Withdraw change, Semi on Jones")
    expect(windowOf("Withdraw").textContent).toContain("Withdraw your change to Semi on Jones?")
    expect(windowOf("Withdraw").textContent).toContain("the property on the site stays exactly as it is")
    await click("Yes: Withdraw")
    expect(said.error).toHaveBeenCalledWith("Somebody has already dealt with this one.")
  })

  it("says Fix on one that was not approved, and Change on one that is up", async () => {
    await card(property("Duplex", { status: "refused" }), property("Semi on Jones"))
    expect(names()).toContain("Fix, Duplex")
    expect(names()).toContain("Change, Semi on Jones")
    expect(names().filter((name) => name.startsWith("Withdraw"))).toEqual([])
  })

  it("spins the clicked button and no other", async () => {
    let answer = (_: { sent: true }) => {}
    doors.postMyPropertyAgain.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    const ended = { status: "ended", endReason: "poster" } as const
    await card(property("Bachelor on Bloor", ended), property("Studio on Bloor", ended))
    const again = [...document.querySelectorAll("button")].filter((each) => nameOf(each).startsWith("Post again"))
    expect(again.map(nameOf)).toEqual(["Post again, Bachelor on Bloor", "Post again, Studio on Bloor"])
    await act(async () => again[0]!.click())
    expect(again.map((each) => each.querySelector(".animate-spin") !== null)).toEqual([true, false])
    await act(async () => answer({ sent: true }))
    expect(document.querySelector(".animate-spin")).toBeNull()
  })
})

describe("a poster's private page", () => {
  const waiting: ManagedProperty = {
    title: "Garden suite on Shaw",
    deal: "rent",
    status: "waiting",
    price: "$1,900 a month",
    pageUrl: "",
    words: ["You will get an email with the answer."],
    toPay: "",
    shownAsEnded: false,
  }
  const page = async () => {
    vi.spyOn(ManageRoute, "useLoaderData").mockReturnValue(waiting as never)
    vi.spyOn(ManageRoute, "useLoaderDeps").mockReturnValue({ p: "p1", t: "t1" } as never)
    const Manage = ManageRoute.options.component as React.ComponentType
    await draw(<Manage />)
  }

  it("withdraws a property that waits, and says it is gone", async () => {
    doors.manageMyProperty.mockResolvedValue({ property: null, withdrawn: true })
    await page()
    await click("Withdraw")
    expect(windowOf("Withdraw").textContent).toContain("Withdraw Garden suite on Shaw?")
    expect(doors.manageMyProperty).not.toHaveBeenCalled()
    await click("Yes: Withdraw")
    expect(doors.manageMyProperty.mock.calls[0]![0]).toMatchObject({ p: "p1", t: "t1", action: "withdraw" })
    expect(text()).toContain("Garden suite on Shaw is withdrawn")
    expect(text()).not.toContain("This link no longer works")
  })

  it("shows where it stands when the admin answered first", async () => {
    doors.manageMyProperty.mockResolvedValue({
      property: { ...waiting, status: "active", words: ["It is up."] },
      problem: "Somebody has already dealt with this one.",
    })
    await page()
    await click("Withdraw")
    await click("Yes: Withdraw")
    expect(said.error).toHaveBeenCalledWith("Somebody has already dealt with this one.")
    expect(text()).toContain("It is up.")
    expect(names()).not.toContain("Withdraw")
  })
})

describe("the ways to a property's forms", () => {
  it("jump to the form and put the cursor there", async () => {
    const scrolled = vi.fn()
    Element.prototype.scrollIntoView = scrolled
    await draw(
      <>
        <JumpToForms forms={[{ id: "ask", label: "Ask about this property" }]} />
        <FormSpot id="ask">The form</FormSpot>
      </>
    )
    await click("Ask about this property")
    expect(scrolled.mock.contexts[0]).toBe(document.getElementById("ask"))
    expect(document.activeElement?.id).toBe("ask")
    // Clear of a header that stays on screen.
    expect(document.getElementById("ask")!.className).toContain("scroll-mt-24")
  })

  it("are not there when the page has no form", async () => {
    await draw(<JumpToForms forms={[]} />)
    expect(document.querySelector("nav")).toBeNull()
  })
})

describe("My enquiries with nothing in it", () => {
  const links = () => [...document.querySelectorAll("a")].map((each) => each.getAttribute("href"))

  it("links to the properties only while their page is there", async () => {
    await draw(<MyEnquiries enquiries={[]} viewings={[]} messages={[]} propertiesOn />)
    expect(links()).toEqual(["/real-estate"])
    await draw(<MyEnquiries enquiries={[]} viewings={[]} messages={[]} propertiesOn={false} />)
    expect(links()).toEqual([])
  })
})
