// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { PollView } from "@/components/project/chat-poll"
import { ProjectChat } from "@/components/project/project-chat"
import { ChatThread } from "@/components/project/task-chat"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { ChatMessage } from "@/lib/api/project/chat"
import type { ProjectPage } from "@/lib/api/project/projects"
import { LIMITS } from "@/lib/project/rules"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver
const scrolledTo = vi.fn()
Element.prototype.scrollIntoView = function () {
  scrolledTo(this.textContent)
}

const errors = vi.hoisted(() => [] as string[])
const pages = vi.hoisted(() => ({ load: async (_page: { before?: { id: string } }): Promise<unknown> => null }))
vi.mock("@/lib/toast/error-toast", () => ({
  showErrorToast: (message: string) => errors.push(message),
  dismissErrorToast: () => undefined,
}))
vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
  getRouteApi: () => ({ useLoaderData: () => ({ user: { id: "me", name: "Tyler", role: "admin" } }) }),
}))
vi.mock("@/lib/api/project/chat", () => ({
  sendChatPoll: async () => undefined,
  voteOnChatPoll: async () => undefined,
  sendChatMessage: async () => undefined,
  loadProjectChatPage: (_projectId: string, page: { before?: { id: string } }) => pages.load(page),
}))
vi.mock("@/lib/api/project/project-notes", () => ({ findLinkTargets: async () => [] }))
vi.mock("@/lib/project/use-project-live", () => ({ useProjectLive: () => undefined }))
vi.mock("@/lib/project/use-people-room", () => ({ usePeopleRoom: () => ({}) }))

let root: ReturnType<typeof createRoot>
let host: HTMLDivElement
beforeEach(() => {
  errors.length = 0
  scrolledTo.mockClear()
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
})
const button = (name: string) =>
  [...host.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent)?.trim().startsWith(name))!

describe("the box a comment is written in", () => {
  const box = () => host.querySelector("textarea")!
  let answer!: (ok: boolean) => void
  const sent = vi.fn()

  /** Another task's chat is a chat of its own, as the task panel draws it. */
  const open = (taskId: string, fileRoom = 10) =>
    act(async () =>
      root.render(
        <TooltipProvider>
          <ChatThread
            key={taskId}
            chat={{ taskId }}
            messages={[]}
            people={[]}
            myUserId="me"
            readOnly={false}
            change={() => {
              sent()
              return new Promise((done) => (answer = done))
            }}
            room={{}}
            fileRoom={fileRoom}
            emptyText=""
          />
        </TooltipProvider>
      )
    )
  const type = (words: string) =>
    act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(box(), words)
      box().dispatchEvent(new Event("input", { bubbles: true }))
    })

  it("keeps half-written words for their own task", async () => {
    await open("one")
    await type("Which logo")
    await open("two")
    expect(box().value).toBe("")
    await open("one")
    expect(box().value).toBe("Which logo")
    await type("")
  })

  it("lets go of a sent message even when another task is open by the time it has sent", async () => {
    await open("one")
    await type("On it")
    await act(async () => button("Send").click())
    await open("two")
    await act(async () => answer(true))
    await open("one")
    expect(box().value).toBe("")
  })

  it("can't send a message twice by coming back while it is still on its way", async () => {
    sent.mockClear()
    await open("one")
    await type("On it")
    await act(async () => {
      button("Send").click()
      button("Send").click()
    })
    await open("two")
    expect(button("Send").disabled).toBe(false)
    await open("one")
    expect(button("Send").disabled).toBe(true)
    await act(
      async () => void box().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }))
    )
    expect(sent).toHaveBeenCalledTimes(1)
    await act(async () => answer(true))
    expect(box().value).toBe("")
    expect(button("Send").disabled).toBe(false)
  })

  it("keeps the words when the message was refused", async () => {
    await open("one")
    await type("On it")
    await act(async () => button("Send").click())
    await act(async () => answer(false))
    expect(box().value).toBe("On it")
    await type("")
  })

  it("names every refused file in one message, for size and for room", async () => {
    await open("one", 1)
    const file = (name: string, size: number) => Object.defineProperty(new File([], name), "size", { value: size })
    const input = host.querySelector<HTMLInputElement>("input[type=file]")!
    Object.defineProperty(input, "files", {
      configurable: true,
      value: [file("a.mov", LIMITS.fileBytes + 1), file("b.mov", LIMITS.fileBytes + 1), file("ok.png", 1), file("c.png", 1)],
    })
    await act(async () => void input.dispatchEvent(new Event("change", { bubbles: true })))
    expect(errors).toHaveLength(1)
    expect(errors[0]).toContain(`"a.mov" and "b.mov" weren't added.`)
    expect(errors[0]).toContain(`"c.png" wasn't added.`)
    expect(host.querySelector("[aria-label='Files to send']")!.textContent).toContain("ok.png")
  })
})

describe("clicking a quoted reply in the project's chat", () => {
  const message = (n: number, replyTo: number | null = null): ChatMessage => ({
    id: `m${n}`,
    body: `Message ${n}`,
    createdAt: new Date(Date.UTC(2026, 0, 1, 0, n)).toISOString(),
    editedAt: null,
    deleted: false,
    author: { id: "ben", name: "Ben", avatarUrl: "" },
    canEdit: false,
    canDelete: false,
    replyTo: replyTo === null ? null : { id: `m${replyTo}`, authorName: "Ana", words: "Older words", deleted: false },
    reactions: [],
    files: [],
    links: {},
    poll: null,
  })
  const page = {
    project: { id: "p1", archived: false },
    members: [],
  } as unknown as ProjectPage

  /** Messages 0 to 9, three a page, the newest three first; the last one quotes `quoted`. */
  async function draw(quoted: number) {
    const all = Array.from({ length: 10 }, (_, n) => message(n, n === 9 ? quoted : null))
    const load = vi.fn(async ({ before }: { before?: { id: string } }) => {
      const end = before ? all.findIndex((m) => m.id === before.id) : all.length
      const start = Math.max(0, end - 3)
      return { messages: all.slice(start, end), earlier: start > 0 }
    })
    pages.load = load
    await act(async () =>
      root.render(
        <TooltipProvider>
          <ProjectChat page={page} />
        </TooltipProvider>
      )
    )
    load.mockClear()
    return load
  }
  const quote = () => button("Go to the message from Ana")
  const shown = () => host.querySelectorAll("ul[aria-label=Messages] > li").length

  it("loads back as far as it has to in one click, and a second click meanwhile does nothing", async () => {
    const load = await draw(2)
    expect(shown()).toBe(3)
    await act(async () => {
      quote().click()
      quote().click()
    })
    await vi.waitFor(() => expect(scrolledTo).toHaveBeenCalledTimes(1))
    expect(scrolledTo.mock.calls[0][0]).toContain("Message 2")
    // Pages 4 to 6, then 1 to 3.
    expect(load).toHaveBeenCalledTimes(2)
    expect(shown()).toBe(9)
    expect(errors).toEqual([])
  })

  it("says so when the message is nowhere, and leaves the chat as it was", async () => {
    await draw(77)
    await act(async () => quote().click())
    await vi.waitFor(() => expect(errors).toEqual(["That message isn't in this chat any more."]))
    expect(shown()).toBe(3)
  })
})

it("turns a new poll's empty question and choices red, and sends nothing", async () => {
  const change = vi.fn(async () => true)
  await act(async () =>
    root.render(
      <TooltipProvider>
        <PollView projectId="p" change={change} back={false} onLeave={() => undefined} onClose={() => undefined} />
      </TooltipProvider>
    )
  )
  await act(async () => void host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })))
  expect(change).not.toHaveBeenCalled()
  expect(host.querySelectorAll("[aria-invalid=true]")).toHaveLength(3)
  expect(host.textContent).toContain("Write the question first.")
})
