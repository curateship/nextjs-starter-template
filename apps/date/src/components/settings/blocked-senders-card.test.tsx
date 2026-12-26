// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const api = vi.hoisted(() => ({ loadBlockedSenders: vi.fn(), unblockAddress: vi.fn() }))
vi.mock("@/lib/api/crm/blocked", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  loadBlockedSenders: api.loadBlockedSenders,
  unblockAddress: api.unblockAddress,
}))

import { BlockedSendersCard } from "@/components/settings/blocked-senders-card"
import { TooltipProvider } from "@/components/ui/tooltip"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

let container: HTMLDivElement
let root: Root

beforeEach(async () => {
  api.loadBlockedSenders
    .mockReset()
    .mockResolvedValue([{ id: "row-1", pattern: "sales@example.com", note: null, created_at: "2026-12-01T00:00:00.000Z" }])
  api.unblockAddress.mockReset().mockResolvedValue({ ok: true })
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => root.render(
      <TooltipProvider>
        <BlockedSendersCard />
      </TooltipProvider>
    ))
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

const bin = () => container.querySelector<HTMLButtonElement>('button[aria-label="Unblock sales@example.com"]')!
const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]')
const dialogButton = (name: string) =>
  Array.from(dialog()!.querySelectorAll("button")).find((button) => button.textContent?.trim() === name)!

it("asks before unblocking, naming the address, and Cancel changes nothing", async () => {
  await act(async () => bin().click())

  expect(dialog()!.textContent).toContain("Unblock sales@example.com?")
  expect(dialog()!.textContent).toContain("Mail from this sender will reach the inbox again.")
  expect(api.unblockAddress).not.toHaveBeenCalled()

  await act(async () => dialogButton("Cancel").click())
  expect(api.unblockAddress).not.toHaveBeenCalled()
})

it("unblocks once the question is answered", async () => {
  await act(async () => bin().click())
  await act(async () => dialogButton("Unblock").click())

  expect(api.unblockAddress).toHaveBeenCalledTimes(1)
  expect(api.unblockAddress).toHaveBeenCalledWith("row-1")
})
