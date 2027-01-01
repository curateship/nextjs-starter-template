// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import type { MediumFindDetail, MediumModuleView } from "@/lib/api/social/medium"
import type { XFindDetail, XModuleView } from "@/lib/api/social/x"

vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-router")>()),
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
  useNavigate: () => vi.fn(),
  // Nobody signed in, so what is typed is kept under "guest".
  useRouter: () => null,
  useRouterState: () => undefined,
  useMatch: () => undefined,
}))
const api = vi.hoisted(() => ({ sendXReply: vi.fn(), takeBackXReply: vi.fn(), sendMediumResponse: vi.fn() }))
vi.mock("@/lib/api/social/x", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/social/x")>()),
  sendXReply: api.sendXReply,
  takeBackXReply: api.takeBackXReply,
}))
vi.mock("@/lib/api/social/medium", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/social/medium")>()),
  sendMediumResponse: api.sendMediumResponse,
}))

import { TooltipProvider } from "@/components/ui/tooltip"

import { MediumStoryPanel } from "./medium/medium-story-panel"
import { XFindPanel } from "./x/x-find-panel"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

const pace = {
  paused: null,
  slow: null,
  timeZone: "UTC",
  awake: true,
  nextWakeAt: null,
  warmUp: { endsAt: null, ageUnknown: false },
  young: false,
  lastHour: 0,
  lastDay: 0,
  warnPerHour: 5,
}
const person = { id: "account-1", handle: "sam_lee", runsIn: "Main", onPhone: false, voice: null, followers: 120, blocked: false, blockedReason: "", held: [] }
const xAccount = { ...person, paid: false, helpNext: false, reach: "", posting: { ...pace, perHour: 10, perDay: 100 } } as unknown as XModuleView["accounts"][number]
const mediumAccount = { ...person, posting: { ...pace, youngPerHour: 2, youngPerDay: 6 } } as unknown as MediumModuleView["accounts"][number]

const lists = { drafts: [], past: [], sentHere: [], keywords: [], readAt: new Date(), reading: false, postedAt: new Date(), rank: 9, band: "strong", reason: "", named: "", status: "new" }
const xFind = (id: string) =>
  ({
    ...lists,
    id,
    postId: "1900000000000000001",
    url: "https://x.com/jo/status/1900000000000000001",
    text: "How do you plan a week?",
    author: { id: "1", handle: "jo", name: "Jo", followers: 10 },
    topReplies: [],
    likes: 1,
    replies: 1,
    reposts: 0,
    views: 10,
  }) as unknown as XFindDetail
const mediumFind = (id: string) =>
  ({
    ...lists,
    id,
    storyId: "abc123",
    url: "https://medium.com/p/abc123",
    title: "Planning a week",
    subtitle: "",
    text: "Some words.",
    writer: { id: "1", handle: "jo", name: "Jo", followers: 10 },
    publication: null,
    tags: [],
    responses: [],
    claps: 1,
    responseCount: 0,
    membersOnly: false,
    read: true,
  }) as unknown as MediumFindDetail

const shared = {
  projectId: "project-1",
  row: null,
  loading: false,
  projectName: null,
  speaker: { accountId: "account-1", pageId: "" },
  onSpeaker: () => {},
  actions: [],
  onChanged: async () => {},
  onAccounts: async () => {},
  onRetry: () => {},
}
const xView = { accounts: [xAccount], freeAccounts: [] } as unknown as XModuleView
const mediumView = { accounts: [mediumAccount], freeAccounts: [] } as unknown as MediumModuleView
const panels = [
  { name: "X reply", draw: (id: string) => <XFindPanel {...shared} view={xView} openId={id} post={xFind(id)} />, send: api.sendXReply, answer: { replyId: "r", undoUntil: null, similarTo: "" } },
  {
    name: "Medium response",
    draw: (id: string) => <MediumStoryPanel {...shared} view={mediumView} openId={id} post={mediumFind(id)} />,
    send: api.sendMediumResponse,
    answer: { responseId: "r", undoUntil: null },
  },
]

beforeAll(() => {
  Object.assign(Element.prototype, { scrollTo: () => undefined, scrollIntoView: () => undefined })
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
})

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

const box = () => container.querySelector("textarea") as HTMLTextAreaElement

/** Opens the panel afresh on a post, as picking a row or reloading the page does. */
async function open(panel: React.ReactNode) {
  act(() => root.unmount())
  root = createRoot(container)
  await act(async () => root.render(<TooltipProvider>{panel}</TooltipProvider>))
}

async function type(words: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set
  await act(async () => {
    setter?.call(box(), words)
    box().dispatchEvent(new Event("input", { bubbles: true }))
  })
}

async function press(words: string) {
  const button = [...container.querySelectorAll("button")].find((item) => item.textContent?.trim() === words)
  if (!button) throw new Error(`No button "${words}"`)
  await act(async () => button.click())
}

describe.each(panels)("a half-typed $name", ({ draw, send, answer }) => {
  it("waits on its own post, and never shows on another", async () => {
    await open(draw("find-1"))
    await type("Half a thought")
    await open(draw("find-2"))
    expect(box().value).toBe("")
    await open(draw("find-1"))
    expect(box().value).toBe("Half a thought")
  })

  it("is gone once it was sent", async () => {
    send.mockResolvedValueOnce(answer)
    await open(draw("find-1"))
    await type("A whole thought")
    await press("Post")
    expect(send).toHaveBeenCalledOnce()
    await open(draw("find-1"))
    expect(box().value).toBe("")
  })
})

describe("a quote on X", () => {
  const picked = () => container.querySelector('[role="radio"][aria-checked="true"]')?.textContent?.trim()

  it("leaves the post on Reply once sent, and comes back as a quote when taken back", async () => {
    api.sendXReply.mockResolvedValueOnce({ replyId: "r", undoUntil: new Date(Date.now() + 10_000), similarTo: "" })
    await open(panels[0].draw("find-1"))
    await press("Quote")
    await type("Worth a read")
    await press("Post")
    expect(picked()).toBe("Reply")

    const takeBack = [...container.querySelectorAll("button")].find((item) => item.textContent?.includes("Take it back"))
    await act(async () => takeBack?.click())
    expect(api.takeBackXReply).toHaveBeenCalledWith("r")
    expect(picked()).toBe("Quote")
    expect(box().value).toBe("Worth a read")
  })
})
