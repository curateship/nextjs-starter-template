// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const api = vi.hoisted(() => ({ canEmailFromSite: vi.fn(), startConversation: vi.fn() }))
const refused = vi.hoisted(() => vi.fn())
vi.mock("@/lib/api/crm/inbox", () => ({
  ...api,
  getCrmErrorMessage: (error: unknown) => (error as Error).message,
  loadReplyDrafts: async () => ({}),
  saveReplyDraftToServer: vi.fn(),
  sendReply: vi.fn(),
}))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: refused, dismissErrorToast: vi.fn() }))

import { emailAction, mailAppHref } from "@/components/shared/three-panel/email-them"
import { Popover } from "@/components/ui/popover"
import { TooltipProvider } from "@/components/ui/tooltip"

/** Writing to somebody who used a form on the site: from the site, with ten seconds to take it back. */

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

const SAM = { name: "Sam", email: "sam@example.test", subject: "Cook at 43 Down" }
let root: Root
const close = vi.fn()
const draw = () =>
  act(async () => {
    root = createRoot(document.body.appendChild(document.createElement("div")))
    root.render(
      <TooltipProvider>
        <Popover open>{emailAction(SAM).view!({ back: false, onLeave: close, onClose: close })}</Popover>
      </TooltipProvider>
    )
  })
const type = (words: string) =>
  act(async () => {
    const box = document.querySelector("textarea")!
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(box, words)
    box.dispatchEvent(new Event("input", { bubbles: true }))
  })
const click = (label: string) =>
  act(async () => [...document.querySelectorAll("button")].find((button) => button.textContent === label)!.click())

beforeEach(() => {
  vi.useFakeTimers()
  for (const each of [...Object.values(api), refused, close]) each.mockReset()
})
afterEach(async () => {
  await act(async () => root?.unmount())
  document.body.innerHTML = ""
  vi.useRealTimers()
})

it("opens the form only where the site has an address of its own", async () => {
  api.canEmailFromSite.mockResolvedValue(true)
  expect(await emailAction(SAM).before!()).toBe(true)
  api.canEmailFromSite.mockRejectedValue(new Error("No connection."))
  expect(await emailAction(SAM).before!()).toBe(false)
  expect(refused).toHaveBeenCalledWith("No connection.")
})

it("names one address and the subject for the mail app, whatever was typed", () => {
  expect(mailAppHref({ email: "sam@example.test", subject: "Cook & host" })).toBe("mailto:sam@example.test?subject=Cook%20%26%20host")
  expect(mailAppHref({ email: "sam@example.test?bcc=all@example.test", subject: "Hi" })).not.toContain("?bcc")
})

it("waits ten seconds, can be taken back, keeps the words, and closes once it has gone", async () => {
  api.startConversation.mockResolvedValue({ threadId: "t1" })
  await draw()
  await click("Send")
  expect(refused).toHaveBeenCalledWith("Fill in the subject and the message.")
  await type("Can you come Tuesday?")
  await click("Send")
  await click("Undo")
  await act(async () => vi.advanceTimersByTimeAsync(20_000))
  expect(api.startConversation).not.toHaveBeenCalled()

  // Shut and opened again, what was typed is still there.
  await act(async () => root.unmount())
  await draw()
  expect(document.querySelector("textarea")!.value).toBe("Can you come Tuesday?")
  await click("Send")
  await act(async () => vi.advanceTimersByTimeAsync(10_000))
  expect(api.startConversation).toHaveBeenCalledWith({ to: SAM.email, name: "Sam", subject: SAM.subject, body: "Can you come Tuesday?" })
  expect(close).toHaveBeenCalledOnce()

  await act(async () => root.unmount())
  await draw()
  expect(document.querySelector("textarea")!.value).toBe("")
})
