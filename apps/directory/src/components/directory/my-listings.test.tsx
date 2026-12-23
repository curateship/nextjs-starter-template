// @vitest-environment jsdom
import { act } from "react"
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
}))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: vi.fn(), dismissErrorToast: vi.fn() }))
vi.mock("@/lib/api/directory/claims", async (actual) => ({
  ...(await actual<typeof import("@/lib/api/directory/claims")>()),
  proposeListingChange: vi.fn(),
}))
import { proposeListingChange, type OwnedListing } from "@/lib/api/directory/claims"
import { cancelFeaturedMonthly, loadFeaturedPurchase } from "@/lib/api/directory/featured"
import { FeaturedPurchase, OwnedListingCard } from "@/components/directory/my-listings"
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

describe("owner featured status", () => {
  it.each([true, false])("shows loader status before opening, active=%s", async (active) => {
    await act(async () => root.render(<FeaturedPurchase listingId="listing" featured={{ active, endsAt: null, monthly: null }} />))
    expect(host.textContent).toContain(active ? "Featured now" : "Feature this listing")
    expect(loadFeaturedPurchase).not.toHaveBeenCalled()
  })

  it.each([true, false])("updates the label and popover together, active=%s", async (active) => {
    vi.mocked(loadFeaturedPurchase).mockResolvedValue({ active, plans: [] })
    await act(async () => root.render(<FeaturedPurchase listingId="listing" featured={{ active: !active, endsAt: null, monthly: null }} />))
    await act(async () => host.querySelector("button")!.click())
    expect(host.textContent).toContain(active ? "Featured now" : "Feature this listing")
    expect(document.body.textContent).toContain(active ? "This listing is already featured." : "This site is not offering featured placement yet.")
  })

  it("says where the listing ranks above the button, and nothing when there is no rank", async () => {
    await act(async () =>
      root.render(
        <FeaturedPurchase listingId="listing" featured={{ active: false, endsAt: null, monthly: null }} note="2nd most viewed in Soup over the last 30 days." />
      )
    )
    const line = host.querySelector("p")
    expect(line?.textContent).toBe("2nd most viewed in Soup over the last 30 days.")
    expect(line?.nextElementSibling?.textContent).toContain("Feature this listing")
    await act(async () => root.render(<FeaturedPurchase listingId="listing" featured={{ active: false, endsAt: null, monthly: null }} note={null} />))
    expect(host.querySelector("p")).toBeNull()
  })

  it("keeps known status on a load failure and allows retry", async () => {
    vi.mocked(loadFeaturedPurchase).mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ active: false, plans: [] })
    await act(async () => root.render(<FeaturedPurchase listingId="listing" featured={{ active: true, endsAt: null, monthly: null }} />))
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
    await act(async () => root.render(<FeaturedPurchase listingId="listing" featured={{ active: true, endsAt: paidThrough, monthly }} />))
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
    await act(async () => root.render(<FeaturedPurchase listingId="listing" featured={{ active: true, endsAt: paidThrough, monthly }} />))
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
      rank: null,
      awards: { open: [], badges: [] },
    }
  }
  const draw = (listing: OwnedListing) =>
    act(async () =>
      root.render(
        <TooltipProvider>
          <OwnedListingCard listing={listing} />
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
    expect(showErrorToast).toHaveBeenCalledWith("Tuesday needs both an opening and a closing time.")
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
})
