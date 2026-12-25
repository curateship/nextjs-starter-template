// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@tanstack/react-router", () => ({ Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>, useRouter: () => null, useNavigate: () => vi.fn() }))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: vi.fn(), dismissErrorToast: vi.fn(), useErrorToast: vi.fn() }))
const api = vi.hoisted(() => ({ draft: vi.fn(), send: vi.fn() }))
vi.mock("@/lib/api/social/x", async (original) => ({ ...(await original<object>()), draftXAnswer: api.draft, sendXAnswer: api.send }))
vi.mock("@/lib/api/social/linkedin", async (original) => ({ ...(await original<object>()), draftLinkedinAnswer: api.draft, sendLinkedinAnswer: api.send }))
vi.mock("@/lib/api/social/medium", async (original) => ({
  ...(await original<object>()),
  draftMediumAnswer: async () => ({ text: await api.draft() }),
  sendMediumAnswer: api.send,
}))

import { LinkedinIncomingAnswer } from "@/components/social/linkedin/linkedin-comments"
import { IncomingAnswer } from "@/components/social/medium/medium-responses"
import { XIncomingAnswer } from "@/components/social/x/x-replies"
import { TooltipProvider } from "@/components/ui/tooltip"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

let root: Root
let host: HTMLElement
beforeEach(() => {
  vi.clearAllMocks()
  host = document.body.appendChild(document.createElement("div"))
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

const shared = { projectId: "p", accountId: "a", mine: "Ours", onChanged: async () => undefined }
const boxes = {
  X: <XIncomingAnswer {...shared} handle="me" paid={false} under={{ replyId: "r" }} item={{ id: "i", handle: "sam", name: "Sam", text: "Hi", likes: 0, postedAt: null } as never} />,
  LinkedIn: <LinkedinIncomingAnswer {...shared} handle="me" under={{ commentRowId: "c" }} item={{ id: "i", name: "Sam", text: "Hi", likes: 0, postedAt: null } as never} />,
  Medium: <IncomingAnswer {...shared} title="Story" under={{ responseId: "r" }} item={{ id: "i", writer: "sam", text: "Hi", claps: 0 } as never} />,
}
const box = () => host.querySelector("textarea")!
const button = (words: string) => [...host.querySelectorAll("button")].find((each) => each.textContent?.trim() === words)
const click = (words: string) => act(async () => button(words)!.click())
const type = (words: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(box(), words)
    box().dispatchEvent(new Event("input", { bubbles: true }))
  })

/** Write with AI keeps the typed words (Polish/21 Part 2). */
describe.each(Object.entries(boxes))("the answer box on %s", (_name, answer) => {
  beforeEach(() => act(async () => root.render(<TooltipProvider>{answer}</TooltipProvider>)))

  it("offers no Undo when the box was empty, and none after a write that failed", async () => {
    api.draft.mockResolvedValueOnce("AI words")
    await click("Write with AI")
    expect(box().value).toBe("AI words")
    expect(button("Undo rewrite")).toBeUndefined()
    await type("Mine")
    api.draft.mockRejectedValueOnce(new Error("busy"))
    await click("Write with AI")
    expect(box().value).toBe("Mine")
    expect(button("Undo rewrite")).toBeUndefined()
  })

  it("puts typed words back, those typed while it wrote and those before two tries", async () => {
    await type("Half")
    let land: (words: string) => void = () => undefined
    api.draft.mockImplementationOnce(() => new Promise((resolve) => (land = resolve)))
    await click("Write with AI")
    await type("Half and the rest")
    await act(async () => land("First try"))
    api.draft.mockResolvedValueOnce("Second try")
    await click("Write with AI")
    expect(box().value).toBe("Second try")
    await click("Undo rewrite")
    expect(box().value).toBe("Half and the rest")
    expect(button("Undo rewrite")).toBeUndefined()
  })

  it("takes the Undo away once the answer is sent", async () => {
    api.send.mockResolvedValueOnce({ replyId: "1", commentRowId: "1", undoUntil: null, runAfter: null, similarTo: null })
    await type("Mine")
    api.draft.mockResolvedValueOnce("AI words")
    await click("Write with AI")
    await click("Send")
    expect(api.send).toHaveBeenCalledWith(expect.objectContaining({ text: "AI words" }))
    expect(button("Undo rewrite")).toBeUndefined()
  })
})
