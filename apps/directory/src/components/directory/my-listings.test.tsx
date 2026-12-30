// @vitest-environment jsdom
import { act } from "react"
import type * as React from "react"
import { createRoot } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"

vi.mock("@/lib/api/directory/featured", () => ({
  loadFeaturedPurchase: vi.fn(),
  getFeaturedErrorMessage: String,
  confirmFeatured: vi.fn(),
  startFeaturedCheckout: vi.fn(),
  cancelFeaturedMonthly: vi.fn(),
}))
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
import { cancelFeaturedMonthly, loadFeaturedPurchase } from "@/lib/api/directory/featured"
import { FeaturedPurchase, MyListings, OwnedListingCard } from "@/components/directory/my-listings"
import { SavedListings } from "@/components/directory/saved-listings"
import { TooltipProvider } from "@/components/ui/tooltip"
import { blankListingHours, type ListingHours } from "@/lib/directory/listing-details"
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

describe("an empty page of somebody's own", () => {
  const link = () => host.querySelector('a[href="/directory"]')?.textContent
  const nothing = { listings: [], people: { pages: [], claimable: [] }, ownerEvents: {}, ownerDeals: {}, ownerJobs: {}, ownerProperties: {} } as unknown as React.ComponentProps<typeof MyListings>

  it.each([
    ["Saved listings", (on: boolean) => <SavedListings initial={[]} mail={[]} directoryOn={on} />, "click its bookmark"],
    ["My listings", (on: boolean) => <MyListings {...nothing} directoryOn={on} />, 'click "Is this your business?" on its page'],
  ] as const)("leads from %s to the directory, only where there is one", async (_name, page, words) => {
    await act(async () => root.render(page(true)))
    expect(link()).toBe("Browse the directory")
    expect(host.textContent).toContain(words)
    await act(async () => root.render(page(false)))
    expect(link()).toBeUndefined()
  })
})

describe("owner featured status", () => {
  it.each([true, false])("shows loader status before opening, active=%s", async (active) => {
    await act(async () => root.render(<FeaturedPurchase onSale listingId="listing" featured={{ active, endsAt: null, monthly: null }} />))
    expect(host.textContent).toContain(active ? "Featured now" : "Feature this listing")
    expect(loadFeaturedPurchase).not.toHaveBeenCalled()
  })

  it("has no button with nothing on sale, and keeps where it ranks and a spot it already has", async () => {
    const draw = (active: boolean, note: string | null) =>
      act(async () => root.render(<FeaturedPurchase listingId="listing" onSale={false} featured={{ active, endsAt: null, monthly: null }} note={note} />))
    await draw(false, null)
    expect(host.textContent).toBe("")
    await draw(false, "2nd most viewed in Soup over the last 30 days.")
    expect(host.textContent).toBe("2nd most viewed in Soup over the last 30 days.")
    await draw(true, null)
    expect(host.textContent).toContain("Featured now")
  })

  it.each([true, false])("updates the label and popover together, active=%s", async (active) => {
    vi.mocked(loadFeaturedPurchase).mockResolvedValue({ active, plans: [] })
    await act(async () => root.render(<FeaturedPurchase onSale listingId="listing" featured={{ active: !active, endsAt: null, monthly: null }} />))
    await act(async () => host.querySelector("button")!.click())
    expect(host.textContent).toContain(active ? "Featured now" : "Feature this listing")
    expect(document.body.textContent).toContain(active ? "This listing is already featured." : "This site is not offering featured placement yet.")
  })

  it("says where the listing ranks above the button, and nothing when there is no rank", async () => {
    await act(async () =>
      root.render(
        <FeaturedPurchase onSale listingId="listing" featured={{ active: false, endsAt: null, monthly: null }} note="2nd most viewed in Soup over the last 30 days." />
      )
    )
    const line = host.querySelector("p")
    expect(line?.textContent).toBe("2nd most viewed in Soup over the last 30 days.")
    expect(line?.nextElementSibling?.textContent).toContain("Feature this listing")
    await act(async () => root.render(<FeaturedPurchase onSale listingId="listing" featured={{ active: false, endsAt: null, monthly: null }} note={null} />))
    expect(host.querySelector("p")).toBeNull()
  })

  it("keeps known status on a load failure and allows retry", async () => {
    vi.mocked(loadFeaturedPurchase).mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ active: false, plans: [] })
    await act(async () => root.render(<FeaturedPurchase onSale listingId="listing" featured={{ active: true, endsAt: null, monthly: null }} />))
    await act(async () => host.querySelector("button")!.click())
    expect(host.textContent).toContain("Featured now")
    const retry = Array.from(document.querySelectorAll("button")).find(button => button.textContent === "Try again")!
    expect(retry).toBeDefined()
    await act(async () => retry.click())
    expect(host.textContent).toContain("Feature this listing")
  })

  it("says when a monthly spot renews and cancels it only after asking", async () => {
    const paidThrough = new Date(Date.now() + 10 * 86_400_000).toISOString()
    const monthly = { id: "spot", renewal: "on" as const, paidThrough, endsAt: paidThrough }
    vi.mocked(cancelFeaturedMonthly).mockResolvedValue(undefined)
    await act(async () => root.render(<FeaturedPurchase onSale listingId="listing" featured={{ active: true, endsAt: paidThrough, monthly }} />))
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
    await act(async () => root.render(<FeaturedPurchase onSale listingId="listing" featured={{ active: true, endsAt: paidThrough, monthly }} />))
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
  const draw = (listing: OwnedListing) =>
    act(async () =>
      root.render(
        <TooltipProvider>
          <OwnedListingCard listing={listing} featuredOnSale />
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
    expect(host.querySelector("[role=group]")?.getAttribute("aria-labelledby")).toBe("owner-hours-claim-label")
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
})
