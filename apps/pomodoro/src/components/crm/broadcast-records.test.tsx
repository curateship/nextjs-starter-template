// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const api = vi.hoisted(() => ({
  getBroadcast: vi.fn(),
  updateBroadcast: vi.fn(),
  sendTestEmail: vi.fn(),
}))
const toast = vi.hoisted(() => ({ showErrorToast: vi.fn() }))
vi.mock("@/lib/api/email/broadcasts", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getBroadcast: api.getBroadcast,
  updateBroadcast: api.updateBroadcast,
  sendTestEmail: api.sendTestEmail,
}))
vi.mock("@/lib/toast/error-toast", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  showErrorToast: toast.showErrorToast,
}))
vi.mock("@/components/shell/shell-layout", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useShellRuntime: () => ({ reportSaveStatus: vi.fn() }),
}))
vi.mock("@/lib/branding", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useAppName: () => "Flowfly",
}))
vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
}))

import { BroadcastRecord } from "@/components/crm/broadcast-records"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { BroadcastDetail, BroadcastTemplateItem } from "@/lib/api/email/broadcasts"
import { createStarterBlocks } from "@/lib/broadcasts/blocks"
import { DEFAULT_DRIP_CONFIG } from "@/lib/broadcasts/drip"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

function newsletter(status: BroadcastDetail["status"]): BroadcastDetail {
  return {
    id: "b1",
    name: "December news",
    subject: "Hello",
    status,
    totalRecipients: 0,
    totalSent: 0,
    totalFailed: 0,
    sent_at: null,
    scheduled_at: null,
    next_batch_at: null,
    batchesSent: 0,
    updated_at: "2026-12-04T00:00:00.000Z",
    preheader: "",
    fromName: null,
    blocks: [],
    audienceFilter: { kind: "all" },
    dripConfig: DEFAULT_DRIP_CONFIG,
    pausedReason: null,
    created_at: "2026-12-04T00:00:00.000Z",
  }
}

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  api.getBroadcast.mockReset().mockResolvedValue(newsletter("draft"))
  api.updateBroadcast.mockReset().mockResolvedValue(newsletter("draft"))
  api.sendTestEmail.mockReset().mockResolvedValue({ ok: true })
  toast.showErrorToast.mockReset()
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

// The ⋮ draws into document.body, outside the container.
function buttonNamed(name: string) {
  return Array.from(document.body.querySelectorAll("button")).find((button) => button.textContent?.trim() === name)
}

async function openMenu() {
  const more = document.body.querySelector<HTMLButtonElement>('button[aria-label="Newsletter menu"]')
  expect(more).not.toBeNull()
  await act(async () => more!.click())
}

/** Types into a box the way React hears it. */
async function type(box: HTMLInputElement, text: string) {
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!
  await act(async () => {
    setValue.call(box, text)
    box.dispatchEvent(new Event("input", { bubbles: true }))
  })
}

async function open(templates: () => Promise<BroadcastTemplateItem[]> = async () => []) {
  await act(async () => {
    root.render(
      <TooltipProvider>
        <BroadcastRecord
          broadcastId="b1"
          myAddress="me@example.test"
          segments={[]}
          blockDefaults={{}}
          templates={templates}
          onListChanged={vi.fn()}
          onCopy={vi.fn()}
          onDelete={vi.fn()}
        />
      </TooltipProvider>
    )
  })
}

describe("the newsletter ⋮'s Send a test", () => {
  it("opens a box starting on my address, and sends this newsletter to what is typed", async () => {
    await open()
    expect(buttonNamed("Review and send")).toBeDefined()
    expect(buttonNamed("Send a test")).toBeUndefined()

    await openMenu()
    await act(async () => buttonNamed("Send a test")!.click())
    const box = document.body.querySelector<HTMLInputElement>('input[type="email"]')
    expect(box?.value).toBe("me@example.test")

    await type(box!, "friend@example.test")
    await act(async () => buttonNamed("Send")!.click())
    expect(api.sendTestEmail).toHaveBeenCalledTimes(1)
    expect(api.sendTestEmail).toHaveBeenCalledWith("b1", "friend@example.test")
    expect(toast.showErrorToast).not.toHaveBeenCalled()
  })

  it("says what is wrong with a mistyped address and sends nothing", async () => {
    await open()
    await openMenu()
    await act(async () => buttonNamed("Send a test")!.click())
    const box = document.body.querySelector<HTMLInputElement>('input[type="email"]')!
    await type(box, "friend@")
    await act(async () => buttonNamed("Send")!.click())
    expect(api.sendTestEmail).not.toHaveBeenCalled()
    expect(box.getAttribute("aria-invalid")).toBe("true")
    expect(toast.showErrorToast).toHaveBeenCalledWith("That address doesn't look right.")
  })

  it("says why when the send fails", async () => {
    api.sendTestEmail.mockResolvedValue({ ok: false, error: "Email is not set up" })
    await open()
    await openMenu()
    await act(async () => buttonNamed("Send a test")!.click())
    await act(async () => buttonNamed("Send")!.click())
    expect(toast.showErrorToast).toHaveBeenCalledWith("Email is not set up")
  })

  it("is there on a sent newsletter, which has no Review and send", async () => {
    api.getBroadcast.mockResolvedValue(newsletter("sent"))
    await open()
    expect(buttonNamed("Review and send")).toBeUndefined()
    await openMenu()
    expect(buttonNamed("Send a test")).toBeDefined()
  })
})

describe("a newsletter that has gone out", () => {
  it("shows its subject in the ⋮ without letting it be changed", async () => {
    api.getBroadcast.mockResolvedValue(newsletter("sent"))
    await open()
    await openMenu()
    // The ⋮ draws last; the email's own subject card above it says "Subject" too.
    const subject = Array.from(document.body.querySelectorAll("button"))
      .filter((button) => button.querySelector("span")?.textContent === "Subject")
      .at(-1)
    expect(subject).toBeDefined()
    expect(subject!.disabled).toBe(true)
  })
})

describe("Start from a template", () => {
  const welcome: BroadcastTemplateItem = {
    id: "t1",
    name: "Welcome",
    blocks: createStarterBlocks(),
    isDefault: false,
    updated_at: "2026-12-04T00:00:00.000Z",
  }

  it("asks before replacing an email that already has blocks", async () => {
    api.getBroadcast.mockResolvedValue({ ...newsletter("draft"), blocks: createStarterBlocks() })
    await open(async () => [welcome])
    await openMenu()
    await act(async () => await Promise.resolve())

    const startFrom = Array.from(document.body.querySelectorAll("button"))
      .filter((button) => button.querySelector("span")?.textContent === "Start from")
      .at(-1)!
    await act(async () =>
      startFrom.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }))
    )
    const pick = Array.from(document.body.querySelectorAll('[role="menuitem"], [role="menuitemradio"]')).find(
      (item) => item.textContent?.includes("Welcome")
    ) as HTMLElement
    await act(async () => pick.click())

    expect(document.body.textContent).toContain("Replace this email?")
    expect(api.updateBroadcast).not.toHaveBeenCalled()
  })
})
