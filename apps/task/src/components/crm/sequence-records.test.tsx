// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const api = vi.hoisted(() => ({
  saveSequence: vi.fn(),
  sendSequenceTestEmail: vi.fn(),
  loadSequenceStats: vi.fn(),
  loadSequenceEmailDeliveries: vi.fn(),
  loadSequenceEmailSentByDay: vi.fn(),
}))
vi.mock("@/lib/api/email/sequences", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  saveSequence: api.saveSequence,
  sendSequenceTestEmail: api.sendSequenceTestEmail,
  loadSequenceStats: api.loadSequenceStats,
  loadSequenceEmailDeliveries: api.loadSequenceEmailDeliveries,
  loadSequenceEmailSentByDay: api.loadSequenceEmailSentByDay,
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

import { SequenceRecord } from "@/components/crm/sequence-records"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { SequenceItem } from "@/lib/api/email/sequences"
import { newSequenceEmail } from "@/lib/broadcasts/sequence-graph"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

const sequence: SequenceItem = {
  id: "seq-1",
  name: "Welcome series",
  steps: {
    emails: [
      { ...newSequenceEmail(true), id: "one", subject: "Welcome" },
      { ...newSequenceEmail(false), id: "two", subject: "Three days in" },
    ],
  },
  used_by: [],
  in_progress: 0,
  finished: 0,
  updated_at: "2026-11-17T00:00:00.000Z",
}

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  api.saveSequence.mockReset().mockResolvedValue(sequence)
  api.sendSequenceTestEmail.mockReset().mockResolvedValue({ ok: true })
  api.loadSequenceStats.mockReset().mockRejectedValue(new Error("not read"))
  api.loadSequenceEmailDeliveries.mockReset().mockResolvedValue({ deliveries: [], hasMore: false })
  api.loadSequenceEmailSentByDay.mockReset().mockResolvedValue({})
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

function buttonNamed(name: string) {
  return Array.from(container.querySelectorAll("button")).find((button) => button.textContent?.trim() === name)
}

describe("the sequence footer's Send myself a test", () => {
  it("sends the open email, and only that one", async () => {
    await act(async () => {
      root.render(
        <TooltipProvider>
          <SequenceRecord
            initial={sequence}
            blockDefaults={{}}
            onListChanged={vi.fn()}
            onCopy={vi.fn()}
            onDelete={vi.fn()}
          />
        </TooltipProvider>
      )
    })
    // On the list of emails the button is there too, as a picker.
    expect(buttonNamed("Send myself a test")).toBeDefined()

    const secondRow = Array.from(container.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("Three days in")
    )
    expect(secondRow).toBeDefined()
    await act(async () => secondRow!.click())
    expect(container.textContent).toContain("Email 2 of 2")

    await act(async () => buttonNamed("Send myself a test")!.click())
    expect(api.sendSequenceTestEmail).toHaveBeenCalledTimes(1)
    expect(api.sendSequenceTestEmail).toHaveBeenCalledWith("seq-1", "two")
  })
})

describe("an email's row in the list", () => {
  async function showList() {
    await act(async () => {
      root.render(
        <TooltipProvider>
          <SequenceRecord
            initial={sequence}
            blockDefaults={{}}
            onListChanged={vi.fn()}
            onCopy={vi.fn()}
            onDelete={vi.fn()}
          />
        </TooltipProvider>
      )
    })
    return Array.from(container.querySelectorAll("ol > li"))
  }

  it("says how many it went to, over a bar of that out of everyone in the sequence", async () => {
    const emailOne = { sent: 2, failed: 1, opened: 1, clicked: 1, bounced: 0, complained: 0, unsubscribed: 0, waiting: 4 }
    api.loadSequenceStats.mockResolvedValue({
      people: 5,
      finished: 0,
      totals: emailOne,
      byEmail: { "email-one": emailOne },
    })

    const [first, second] = await showList()

    expect(first!.textContent).toBe("1WelcomeRight away2 sent")
    const bar = first!.querySelector('[role="meter"]')!
    expect(bar.getAttribute("aria-valuetext")).toBe("2 of 5 people in the sequence")
    expect(bar.getAttribute("aria-valuenow")).toBe("2")
    expect(bar.getAttribute("aria-valuemax")).toBe("5")

    // An email nobody has reached: nothing sent, an empty bar, no other numbers.
    expect(second!.textContent).toContain("0 sent")
    expect(second!.querySelector('[role="meter"]')!.getAttribute("aria-valuenow")).toBe("0")
  })

  it("shows no count while the numbers have not been read", async () => {
    const [first] = await showList()

    expect(first!.textContent).toBe("1WelcomeRight away")
    expect(first!.querySelector('[role="meter"]')).toBeNull()
  })
})

describe("an open email's send summary", () => {
  const emailOne = { sent: 2, failed: 1, opened: 1, clicked: 0, bounced: 0, complained: 0, unsubscribed: 0, waiting: 0 }

  async function openEmail(subject: string) {
    await act(async () => {
      root.render(
        <TooltipProvider>
          <SequenceRecord
            initial={sequence}
            blockDefaults={{}}
            onListChanged={vi.fn()}
            onCopy={vi.fn()}
            onDelete={vi.fn()}
          />
        </TooltipProvider>
      )
    })
    const row = Array.from(container.querySelectorAll("button")).find((button) =>
      // An email's row starts with its number; the sequence's name is a line of its own.
      button.textContent?.match(/^\d/) && button.textContent.includes(subject)
    )
    await act(async () => row!.click())
  }

  it("sums up an email that has gone out, with who it went to under the day", async () => {
    api.loadSequenceStats.mockResolvedValue({
      people: 3,
      finished: 0,
      totals: emailOne,
      byEmail: { "email-one": emailOne },
    })
    // Noon in the browser's own timezone, so the day heading is the 11th wherever the test runs.
    const at = new Date(2026, 11, 11, 12).toISOString()
    api.loadSequenceEmailDeliveries.mockResolvedValue({
      hasMore: false,
      deliveries: [
        { id: "d1", toEmail: "ann@example.test", status: "sent", error: null, created_at: at },
        { id: "d2", toEmail: "bo@example.test", status: "failed", error: "Mailbox full", created_at: at },
      ],
    })
    api.loadSequenceEmailSentByDay.mockResolvedValue({ "2026-12-11": 2 })

    await openEmail("Welcome")

    const text = container.textContent ?? ""
    expect(text).toContain("Welcome series · Right away")
    expect(text).toContain("Sent to 2 of 3 people in the sequence")
    expect(text).toContain("Failed1")
    expect(text).toContain("People3")
    expect(text).toContain("Unsub")
    expect(text).toContain("50%")
    expect(text).toContain("Recent sends")
    expect(text).toContain("· 2 sent")
    expect(text).toContain("ann@example.test")
    expect(text).toContain("Mailbox full")
    expect(api.loadSequenceEmailDeliveries).toHaveBeenCalledWith("seq-1", "one", { limit: 25 })
    expect(api.loadSequenceEmailSentByDay).toHaveBeenCalledWith("seq-1", "one")
  })

  it("draws nothing over an email nobody has reached yet", async () => {
    api.loadSequenceStats.mockResolvedValue({
      people: 3,
      finished: 0,
      totals: emailOne,
      byEmail: { "email-one": emailOne },
    })

    await openEmail("Three days in")

    expect(container.textContent).toContain("Email 2 of 2")
    expect(container.textContent).not.toContain("people in the sequence")
    expect(api.loadSequenceEmailDeliveries).not.toHaveBeenCalled()
  })
})

describe("the Statistics card when its numbers cannot be read", () => {
  it("says so and reads again on Try again", async () => {
    await act(async () => {
      root.render(
        <TooltipProvider>
          <SequenceRecord
            initial={sequence}
            blockDefaults={{}}
            onListChanged={vi.fn()}
            onCopy={vi.fn()}
            onDelete={vi.fn()}
          />
        </TooltipProvider>
      )
    })
    expect(api.loadSequenceStats).toHaveBeenCalledTimes(1)
    expect(buttonNamed("Try again")).toBeDefined()

    api.loadSequenceStats.mockResolvedValue({
      people: 5,
      finished: 2,
      totals: { sent: 4, failed: 0, opened: 2, clicked: 1, bounced: 0, complained: 0, unsubscribed: 0, waiting: 0 },
      byEmail: {},
    })
    await act(async () => buttonNamed("Try again")!.click())

    expect(api.loadSequenceStats).toHaveBeenCalledTimes(2)
    expect(buttonNamed("Try again")).toBeUndefined()
  })
})
