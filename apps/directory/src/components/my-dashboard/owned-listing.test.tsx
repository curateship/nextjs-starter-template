// @vitest-environment jsdom
import { act } from "react"
import type * as React from "react"
import { createRoot } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"

vi.mock("@/lib/api/directory/featured", () => ({
  getFeaturedErrorMessage: String,
  confirmFeatured: vi.fn(),
  startFeaturedCheckout: vi.fn(),
  startEventFeaturedCheckout: vi.fn(),
  startDealFeaturedCheckout: vi.fn(),
  startPropertyFeaturedCheckout: vi.fn(),
  cancelFeaturedMonthly: vi.fn(),
}))
vi.mock("@/components/directory/listing-views-panel", () => ({ ListingViewsPanel: () => null }))
const invalidate = vi.fn(async () => undefined)
vi.mock("@tanstack/react-router", async (actual) => ({
  ...(await actual<typeof import("@tanstack/react-router")>()),
  useRouter: () => ({ invalidate }),
  useNavigate: () => vi.fn(),
  Link: ({ to, children }: { to: string; children: React.ReactNode }) => <a href={to}>{children}</a>,
}))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: vi.fn(), dismissErrorToast: vi.fn() }))
vi.mock("@/lib/api/directory/claims", async (actual) => ({
  ...(await actual<typeof import("@/lib/api/directory/claims")>()),
  proposeListingChange: vi.fn(),
  withdrawMyListingChange: vi.fn(),
}))
import { proposeListingChange, withdrawMyListingChange, type OwnedListing } from "@/lib/api/directory/claims"
import { cancelFeaturedMonthly } from "@/lib/api/directory/featured"
import type { OwnerDesk } from "@/lib/api/my-dashboard/owner"
import { SavedListings } from "@/components/directory/saved-listings"
import { BusinessContext, BusinessLayout } from "@/components/my-dashboard/business-layout"
import { BusinessOverview } from "@/components/my-dashboard/business-pages"
import { ListingPromote } from "@/components/my-dashboard/listing-promote"
import { OwnedListingCard } from "@/components/my-dashboard/owned-listing"
import { TooltipProvider } from "@/components/ui/tooltip"
import { blankListingHours, type ListingHours } from "@/lib/directory/listing-details"
import type { BusinessData } from "@/lib/my-dashboard/business"
import { showErrorToast } from "@/lib/toast/error-toast"

const host = document.createElement("div")
document.body.append(host)
let root = createRoot(host)
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
afterEach(async () => {
  await act(async () => root.unmount())
  root = createRoot(host)
  vi.resetAllMocks()
})

function owned(hours: Partial<ListingHours> = {}): OwnedListing {
  return {
    claimId: "claim",
    listingId: "listing",
    title: "Joe's Diner",
    slug: "joes-diner",
    metaDescription: "",
    featuredImage: "/media/joes.jpg",
    status: "published",
    featured: { active: false, endsAt: null, monthly: null },
    contactLinks: { address: "1 High Street", menuLinks: [], socialLinks: [] },
    gallery: [],
    customValues: {},
    category: null,
    body: { type: "doc", content: [] },
    hours: { ...blankListingHours(), ...hours },
    siteName: "Alpha",
    siteId: "alpha",
    siteUrl: "http://alpha.test",
    badgesEnabled: false,
    pendingRequestId: null,
    pendingChanges: null,
    changeRefused: null,
    rank: null,
    awards: { open: [], badges: [] },
  }
}

/** An owner with no deal, event, job or property, so a page shows only what is about the listing. */
const noRecords = {
  listings: [],
  deals: { deals: {}, sites: {} },
  events: { events: {}, sites: {} },
  jobs: { jobs: {}, sites: {} },
  properties: { properties: {}, sites: {} },
  people: { pages: [], claimable: [] },
  desk: { inbox: [], reports: [], saidClosed: [], changes: [], questions: [], endingSpots: [], numbers: {}, timeZone: "America/Toronto", help: false, words: { title: "", intro: "" }, form: { sections: [], categories: [] } },
} as unknown as BusinessData

describe("an empty page of somebody's own", () => {
  const link = () => host.querySelector('a[href="/directory"]')?.textContent
  const nothing = { listings: [], people: { pages: [], claimable: [] } } as unknown as BusinessData

  it.each([
    ["Saved listings", (on: boolean) => <SavedListings initial={[]} mail={[]} follows={[]} mapKey={null} directoryOn={on} />, "click its bookmark"],
    ["the business dashboard", (on: boolean) => <BusinessLayout data={{ ...nothing, directoryOn: on }} search={{}} siteName="Alpha" />, 'click "Is this your business?" on its page'],
  ] as const)("leads from %s to the directory, only where there is one", async (_name, page, words) => {
    await act(async () => root.render(page(true)))
    expect(link()).toBe("Browse the directory")
    expect(host.textContent).toContain(words)
    await act(async () => root.render(page(false)))
    expect(link()).toBeUndefined()
  })
})

describe("the business Overview and the monthly spot", () => {
  const promote = (monthly: NonNullable<OwnedListing["featured"]["monthly"]>) => (
    <TooltipProvider>
      <ListingPromote
        listing={{ ...owned(), featured: { active: true, endsAt: monthly.endsAt, monthly } }}
        data={noRecords}
        promote={{ offers: { plans: [], forListing: {}, forProperty: {} }, waiting: [], purchases: [] }}
      />
    </TooltipProvider>
  )

  it("says where the listing ranks on Overview, and nothing when there is no rank", async () => {
    const draw = (rank: OwnedListing["rank"]) =>
      act(async () =>
        root.render(
          <BusinessContext.Provider value={{ data: noRecords, listing: { ...owned(), rank }, search: {} }}>
            <BusinessOverview />
          </BusinessContext.Provider>
        )
      )
    await draw({ position: 2, category: "Soup" })
    expect(host.textContent).toContain("2nd most viewed in Soup over the last 30 days.")
    await draw(null)
    expect(host.textContent).not.toContain("most viewed")
  })

  it("says when a monthly spot renews and cancels it only after asking", async () => {
    const paidThrough = new Date(Date.now() + 10 * 86_400_000).toISOString()
    const monthly = { id: "spot", renewal: "on" as const, paidThrough, endsAt: paidThrough }
    vi.mocked(cancelFeaturedMonthly).mockResolvedValue(undefined)
    await act(async () => root.render(promote(monthly)))
    expect(host.textContent).toContain("Renews every month. Next payment")
    const cancel = Array.from(host.querySelectorAll("button")).find((button) => button.textContent === "Cancel renewal")!
    await act(async () => cancel.click())
    expect(cancelFeaturedMonthly).not.toHaveBeenCalled()
    expect(document.body.textContent).toContain("you won't be charged again")
    const confirm = Array.from(document.querySelectorAll<HTMLButtonElement>("[role=alertdialog] button, [role=dialog] button")).find((button) => button.textContent === "Cancel renewal")!
    await act(async () => confirm.click())
    expect(cancelFeaturedMonthly).toHaveBeenCalledWith("spot")
    expect(invalidate).toHaveBeenCalled()
  })

  it("says a cancelled monthly spot won't renew and offers no button", async () => {
    const paidThrough = new Date(Date.now() + 10 * 86_400_000).toISOString()
    const monthly = { id: "spot", renewal: "cancelled" as const, paidThrough, endsAt: paidThrough }
    await act(async () => root.render(promote(monthly)))
    expect(host.textContent).toContain("It won't renew.")
    expect(Array.from(host.querySelectorAll("button")).some((button) => button.textContent === "Cancel renewal")).toBe(false)
  })
})

/**
 * The Opening hours box on an owner's card (task directory/51). The week goes
 * to the admin with the form's one button, and only when the owner changed it.
 */
describe("an owner's opening hours", () => {
  const nineToFive = { open: "09:00", close: "17:00" }
  const draw = (listing: OwnedListing, form: OwnerDesk["form"] = { sections: [], categories: [] }) =>
    act(async () =>
      root.render(
        <TooltipProvider>
          <OwnedListingCard listing={listing} form={form} />
        </TooltipProvider>
      )
    )
  const box = (id: string) => host.querySelector<HTMLInputElement>(`#owner-hours-claim-${id}`)!
  const missingLine = "Your listing has no opening hours yet."
  async function typeInto(input: HTMLInputElement, value: string) {
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value)
      input.dispatchEvent(new Event("input", { bubbles: true }))
    })
  }
  async function send() {
    const button = Array.from(host.querySelectorAll("button")).find((each) => each.textContent === "Send these changes for approval")!
    await act(async () => button.click())
  }

  it("draws the listing's week, with a closed day's times switched off", async () => {
    await draw(owned({ tuesday: nineToFive }))
    expect(box("tuesday").closest("[role=group]")?.getAttribute("aria-labelledby")).toBe("owner-hours-claim-label")
    expect(host.querySelector("#owner-hours-claim-label")?.textContent).toBe("Opening hours")
    expect(box("tuesday").getAttribute("aria-checked")).toBe("true")
    expect(box("tuesday-open").value).toBe("09:00")
    expect(box("tuesday-close").value).toBe("17:00")
    expect(box("monday").getAttribute("aria-checked")).toBe("false")
    expect(box("monday-open").disabled).toBe(true)
  })

  it("says so above the box only while the listing has no hours", async () => {
    await draw(owned())
    expect(host.textContent).toContain(`${missingLine} Add them here, then send the change for approval.`)
    await draw(owned({ sunday: nineToFive }))
    expect(host.textContent).not.toContain(missingLine)
  })

  it("sends the week alone when one closing time is all that changed", async () => {
    vi.mocked(proposeListingChange).mockResolvedValue({ id: "request" })
    await draw(owned({ tuesday: nineToFive }))
    await typeInto(box("tuesday-close"), "21:00")
    await send()
    expect(proposeListingChange).toHaveBeenCalledWith({
      claimId: "claim",
      hours: { ...blankListingHours(), tuesday: { open: "09:00", close: "21:00" } },
    })
    expect(invalidate).toHaveBeenCalled()
  })

  it("gives a newly switched-on day nine to five", async () => {
    vi.mocked(proposeListingChange).mockResolvedValue({ id: "request" })
    await draw(owned())
    await act(async () => box("monday").click())
    await send()
    expect(proposeListingChange).toHaveBeenCalledWith({ claimId: "claim", hours: { ...blankListingHours(), monday: nineToFive } })
  })

  it("leaves an untouched week out, so the server can say nothing changed", async () => {
    vi.mocked(proposeListingChange).mockRejectedValue(new Error("Nothing has been changed yet."))
    await draw(owned({ tuesday: nineToFive }))
    await send()
    expect(proposeListingChange).toHaveBeenCalledWith({ claimId: "claim" })
    expect(showErrorToast).toHaveBeenCalledWith("Nothing has been changed yet.")
  })

  it("names a day with one time rubbed out, sends nothing and keeps what was typed", async () => {
    await draw(owned({ tuesday: nineToFive }))
    await typeInto(box("tuesday-open"), "08:00")
    await typeInto(box("tuesday-close"), "")
    // Not marked while the owner is still typing, only once a send is refused.
    expect(box("tuesday-close").getAttribute("aria-invalid")).toBeNull()
    await send()
    expect(proposeListingChange).not.toHaveBeenCalled()
    expect(host.querySelector("#owner-hours-claim-tuesday-problem")!.textContent).toBe("Tuesday needs both an opening and a closing time.")
    expect(document.activeElement).toBe(box("tuesday-close"))
    expect(showErrorToast).not.toHaveBeenCalled()
    expect(box("tuesday-open").value).toBe("08:00")
    expect(box("tuesday-close").getAttribute("aria-invalid")).toBe("true")
    expect(box("tuesday-open").getAttribute("aria-invalid")).toBeNull()
    await typeInto(box("tuesday-close"), "20:00")
    expect(box("tuesday-close").getAttribute("aria-invalid")).toBeNull()
  })

  it("goes back to the listing's hours when an admin changes them underneath", async () => {
    await draw(owned({ tuesday: nineToFive }))
    await typeInto(box("tuesday-close"), "21:00")
    await draw(owned({ tuesday: { open: "10:00", close: "18:00" } }))
    expect(box("tuesday-open").value).toBe("10:00")
    expect(box("tuesday-close").value).toBe("18:00")
  })

  /** The change already waiting (polish/21, Part 2). */
  const waiting = (over: Partial<OwnedListing> = {}): OwnedListing => ({
    ...owned({ tuesday: nineToFive }),
    pendingRequestId: "request-1",
    pendingChanges: { hours: { ...blankListingHours(), tuesday: { open: "09:00", close: "21:00" } } },
    ...over,
  })
  const field = (id: string) => host.querySelector<HTMLInputElement>(`#owner-${id}-claim`)!

  it("opens with the change that waits, and sending again carries both", async () => {
    vi.mocked(proposeListingChange).mockResolvedValue({ id: "request-2" })
    await draw(waiting())
    expect(host.textContent).toContain("A change is waiting to be read")
    expect(box("tuesday-close").value).toBe("21:00")
    await send()
    expect(showErrorToast).toHaveBeenCalledWith("Nothing has changed since you sent it.")
    expect(proposeListingChange).not.toHaveBeenCalled()

    // The change that waits was sent, so opening the page never says otherwise.
    expect(host.textContent).not.toContain("Not sent yet")
    await typeInto(field("title"), "Joe's Cafe")
    expect(host.textContent).toContain("Not sent yet")
    await send()
    expect(proposeListingChange).toHaveBeenCalledWith({
      claimId: "claim",
      title: "Joe's Cafe",
      hours: { ...blankListingHours(), tuesday: { open: "09:00", close: "21:00" } },
    })
  })

  it("points to Withdraw change once every box is back to what is on the page", async () => {
    await draw(waiting())
    await typeInto(box("tuesday-close"), "17:00")
    await send()
    expect(proposeListingChange).not.toHaveBeenCalled()
    expect(showErrorToast).toHaveBeenCalledWith("Everything is back to what is on your page. To take your change back, click Withdraw change.")
  })

  it("withdraws the change only after asking, and the boxes go back", async () => {
    const button = (within: ParentNode, name: string) => Array.from(within.querySelectorAll("button")).find((each) => each.textContent === name)!
    vi.mocked(withdrawMyListingChange).mockResolvedValue({ withdrawn: true })
    await draw(waiting())
    await act(async () => button(host, "Withdraw change").click())
    expect(withdrawMyListingChange).not.toHaveBeenCalled()
    expect(document.body.textContent).toContain("Withdraw your change to Joe's Diner?")
    await act(async () => button(document.querySelector("[role=alertdialog], [role=dialog]")!, "Withdraw").click())
    expect(withdrawMyListingChange).toHaveBeenCalledWith("request-1")
    expect(invalidate).toHaveBeenCalled()
    await draw(owned({ tuesday: nineToFive }))
    expect(box("tuesday-close").value).toBe("17:00")
    expect(button(host, "Withdraw change")).toBeUndefined()
  })

  it("says when the last change was not made, with the admin's note", async () => {
    await draw({ ...owned(), changeRefused: "Send a photo of the sign." })
    expect(host.textContent).toContain("Your last change was not made. The admin said: Send a photo of the sign.")
    await draw({ ...owned(), changeRefused: "" })
    expect(host.textContent).toContain("Your last change was not made.")
    expect(host.textContent).not.toContain("The admin said")
  })

  it("brings a new address set by the admin to an open page", async () => {
    await draw(owned())
    await draw({ ...owned(), contactLinks: { address: "9 Low Road", menuLinks: [], socialLinks: [] } })
    expect(field("address").value).toBe("9 Low Road")
  })

  const wifi = { id: "f", key: "wifi", label: "Wifi", type: "text" }
  const sections = [{ id: "s", slug: "good_to_know", name: "Good to know", fields: [wifi, { ...wifi, id: "g", key: "parking", label: "Parking" }] }] as unknown as OwnerDesk["form"]["sections"]

  it("sends only the answer that changed from the site's own fields", async () => {
    vi.mocked(proposeListingChange).mockResolvedValue({ id: "request" })
    await draw({ ...owned(), customValues: { good_to_know: { wifi: "Yes", parking: "No" } } }, { sections, categories: [] })
    expect(host.textContent).toContain("Good to know")
    await typeInto(host.querySelector<HTMLInputElement>("#owner-claim-good_to_know-parking")!, "Out back")
    await send()
    expect(proposeListingChange).toHaveBeenCalledWith({ claimId: "claim", customValues: { good_to_know: { parking: "Out back" } } })
  })

  it("warns that a paid spot ends with a move, and links a waiting change to its preview", async () => {
    const cafes = { id: "cafes", name: "Cafes" }
    const featured = { active: true, endsAt: null, monthly: null }
    const moving = waiting({ category: cafes, featured, pendingChanges: { categoryId: "bars" } })
    await draw(moving, { sections: [], categories: [cafes, { id: "bars", name: "Bars" }] })
    expect(host.textContent).toContain("Moving ends a featured spot you bought in Cafes.")
    expect([...host.querySelectorAll("a")].map((each) => each.getAttribute("href"))).toContain("/change-preview/request-1")
  })
})
