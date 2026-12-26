// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const api = vi.hoisted(() => ({ addLeads: vi.fn() }))
const toast = vi.hoisted(() => ({ showErrorToast: vi.fn() }))
vi.mock("@/lib/api/crm/leads", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  addLeads: api.addLeads,
}))
vi.mock("@/lib/toast/error-toast", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  showErrorToast: toast.showErrorToast,
}))

import { LeadImportDialog } from "@/components/crm/lead-import"
import { LEAD_IMPORT_BATCH } from "@/lib/crm/lead-csv"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

let container: HTMLDivElement
let root: Root
const onClose = vi.fn()
const onImported = vi.fn(async () => {})

beforeEach(async () => {
  api.addLeads.mockReset()
  toast.showErrorToast.mockReset()
  onClose.mockReset()
  onImported.mockClear()
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => root.render(<LeadImportDialog onClose={onClose} onImported={onImported} />))
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

const button = (name: string) =>
  Array.from(document.querySelectorAll("button")).find((item) => item.textContent?.trim() === name)

/** Hands the window a file the way the picker does. */
async function pick(name: string, text: string) {
  const input = document.querySelector<HTMLInputElement>('input[type="file"]')!
  const file = new File([text], name)
  Object.defineProperty(file, "text", { value: async () => text })
  Object.defineProperty(input, "files", { value: [file], configurable: true })
  await act(async () => {
    input.dispatchEvent(new Event("change", { bubbles: true }))
  })
}

it("turns away a file that is not a CSV, by name", async () => {
  await pick("leads.xlsx", "PK binary")

  expect(toast.showErrorToast).toHaveBeenCalledWith(
    "leads.xlsx is not a CSV file. Save it as a CSV first, then import it."
  )
  expect(document.body.textContent).toContain("Drop a CSV file here, or choose one.")
})

it("stops between batches and says how many are in", async () => {
  const total = LEAD_IMPORT_BATCH * 2
  const rows = Array.from({ length: total }, (_, index) => `person${index}@example.com`)
  // The first batch waits until the test lets it go, so Stop is clicked
  // while it is on its way.
  let letFirstBatchLand = () => {}
  api.addLeads.mockImplementationOnce(() => new Promise((resolve) => (letFirstBatchLand = () => resolve({ added: 0 }))))
  api.addLeads.mockResolvedValue({ added: 0 })

  await pick("leads.csv", ["Email", ...rows].join("\n"))
  await act(async () => button(`Import ${total.toLocaleString()} leads`)!.click())
  expect(button("Cancel")).toBeUndefined()

  await act(async () => button("Stop")!.click())
  expect(button("Stopping…")).toBeDefined()
  await act(async () => letFirstBatchLand())

  expect(api.addLeads).toHaveBeenCalledTimes(1)
  expect(document.body.textContent).toContain(
    `Stopped. ${LEAD_IMPORT_BATCH.toLocaleString()} of ${total.toLocaleString()} leads are in.`
  )
  expect(onImported).toHaveBeenCalledTimes(1)
  expect(onClose).not.toHaveBeenCalled()

  await act(async () => button("Close")!.click())
  expect(onClose).toHaveBeenCalledTimes(1)
})
