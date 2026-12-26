// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const toast = vi.hoisted(() => ({ showErrorToast: vi.fn() }))
vi.mock("@/lib/toast/error-toast", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  showErrorToast: toast.showErrorToast,
}))
vi.mock("@/components/media/media-picker", () => ({ MediaPicker: () => null }))
// The store saves a draft to the server a second after typing stops.
vi.mock("@/lib/api/crm/inbox", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  saveReplyDraftToServer: vi.fn(async () => undefined),
}))

import { ReplyComposer } from "@/components/crm/reply-composer"
import { changeReplyDraft, readReplyStore } from "@/components/crm/reply-store"
import { TooltipProvider } from "@/components/ui/tooltip"
import { CRM_MAX_BODY_LENGTH } from "@/lib/crm/crm"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

let container: HTMLDivElement
let root: Root

beforeEach(async () => {
  toast.showErrorToast.mockReset()
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () =>
    root.render(
      <TooltipProvider>
        <ReplyComposer
          threadId="thread-1"
          canSend
          replyFrom="Shop <hello@example.com>"
          status={null}
          onDraft={async () => ""}
          onScheduled={vi.fn()}
        />
      </TooltipProvider>
    )
  )
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

const send = () =>
  Array.from(container.querySelectorAll("button")).find((button) => button.textContent?.trim() === "Send")!
const sendLater = () => container.querySelector<HTMLButtonElement>('button[aria-label="Send later"]')!
const box = () => container.querySelector("textarea")!

it("answers a click on Send over an empty box, and sends nothing", async () => {
  expect(send().disabled).toBe(false)
  await act(async () => send().click())

  expect(toast.showErrorToast).toHaveBeenCalledWith("Write a reply first.")
  expect(document.activeElement).toBe(box())
  expect(readReplyStore().pending["thread-1"]).toBeUndefined()
})

it("keeps the Send later menu shut over an empty box", async () => {
  expect(sendLater().disabled).toBe(false)
  await act(async () => {
    sendLater().dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0 }))
  })

  expect(toast.showErrorToast).toHaveBeenCalledWith("Write a reply first.")
  expect(document.querySelector('[role="menu"]')).toBeNull()
})

it("says the text was cut once the box is full, and not before", async () => {
  expect(container.textContent).not.toContain("Cut at")
  expect(box().maxLength).toBe(CRM_MAX_BODY_LENGTH)

  await act(async () => changeReplyDraft("thread-1", "a".repeat(CRM_MAX_BODY_LENGTH)))
  expect(container.textContent).toContain("Cut at 20,000 characters, the most one email can carry.")

  await act(async () => changeReplyDraft("thread-1", ""))
  expect(container.textContent).not.toContain("Cut at")
})
