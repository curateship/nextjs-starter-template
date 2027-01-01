// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, test, vi } from "vitest"

const doors = vi.hoisted(() => ({ load: vi.fn(), save: vi.fn(), toast: vi.fn() }))
vi.mock("@/lib/api/directory/settings", () => ({ loadDirectorySettings: doors.load }))
vi.mock("@/lib/api/directory/claims", () => ({ saveClaimSettings: doors.save, getClaimErrorMessage: () => "Not saved." }))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: doors.toast, dismissErrorToast: vi.fn() }))

import { ClaimSettings } from "@/components/directory/listings-dashboard/claim-settings"
import { TabbedMenu } from "@/components/shared/notes/tabbed-menu"
import { TooltipProvider } from "@/components/ui/tooltip"

const SAVED = { claimsEnabled: true, claimButtonLabel: "", claimPendingMessage: "", claimApprovedMessage: "" }
let host: HTMLDivElement
let root: Root
beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
  doors.load.mockResolvedValue(SAVED)
  host = document.body.appendChild(document.createElement("div"))
  root = createRoot(host)
  await act(async () =>
    root.render(
      <TooltipProvider>
        <TabbedMenu flat open onOpenChange={() => undefined} label="Settings" tabs={[{ value: "settings", label: "Settings", content: <ClaimSettings /> }]} />
      </TooltipProvider>
    )
  )
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})

const row = () => [...document.querySelectorAll("button")].find((each) => /^Claims(On|Off)$/.test(each.textContent ?? ""))!
/** Ticks the box and goes straight back, before the wait after typing is over. */
const tickAndLeave = async () => {
  await act(async () => document.querySelector<HTMLElement>("#claims-enabled")!.click())
  await act(async () => [...document.querySelectorAll("button")].find((each) => each.textContent === "Claims")!.click())
}

test("one row opens every field, and leaving sends what the wait had not yet", async () => {
  doors.save.mockResolvedValue(undefined)
  expect(row().textContent).toBe("ClaimsOn")
  await act(async () => row().click())
  for (const id of ["claims-enabled", "claimButtonLabel", "claimPendingMessage", "claimApprovedMessage"]) {
    expect(document.getElementById(id)).not.toBeNull()
  }
  await tickAndLeave()
  expect(doors.save).toHaveBeenCalledWith({ ...SAVED, claimsEnabled: false })
  expect(row().textContent).toBe("ClaimsOff")
})

test("a refused save says why and the row still says what is saved", async () => {
  doors.save.mockRejectedValue(new Error("no"))
  await act(async () => row().click())
  await tickAndLeave()
  expect(doors.toast).toHaveBeenCalledWith("Not saved.")
  expect(row().textContent).toBe("ClaimsOn")
})
