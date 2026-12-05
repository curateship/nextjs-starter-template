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
import { cancelFeaturedMonthly, loadFeaturedPurchase } from "@/lib/api/directory/featured"
import { FeaturedPurchase } from "@/components/directory/my-listings"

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
