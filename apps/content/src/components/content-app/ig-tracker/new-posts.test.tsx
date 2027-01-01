// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { TooltipProvider } from "@/components/ui/tooltip"

const api = vi.hoisted(() => ({
  loadNewPosts: vi.fn(),
  loadNewPostsState: vi.fn(),
  getAllNewPosts: vi.fn(),
  saveDailyNewPosts: vi.fn(),
  loadIgPostTimes: vi.fn(),
}))
vi.mock("@/lib/api/content-app/ig-tracker", () => ({
  ...api,
  getIgTrackerErrorMessage: (error: Error) => error.message,
  loadIgPostReadsFn: async () => [],
  loadIgPostCommentsFn: async () => ({ state: "none", comments: [] }),
}))
vi.mock("@/lib/api/content-app/channel-tracker", () => ({ getTrackerErrorMessage: (error: Error) => error.message }))
vi.mock("@/lib/api/viral/viral-videos", () => ({ getSavedVideoErrorMessage: (error: Error) => error.message }))
vi.mock("@/components/viral/video-ideas", () => ({
  VideoIdeas: ({ children }: { children: (ideas: { cards: null; actions: []; vaultItem: null }) => React.ReactNode }) => children({ cards: null, actions: [], vaultItem: null }),
}))
vi.mock("@/components/viral/comments-card", () => ({ TopCommentsCard: () => null }))
vi.mock("@/components/viral/player-panel", () => ({ Slides: () => null }))
vi.mock("@/components/content-app/ig-research/vault-project", () => ({ useVaultProject: () => vi.fn(), VaultProjectProvider: ({ children }: { children: React.ReactNode }) => children }))
const go = vi.hoisted(() => ({ navigate: vi.fn(), setListSearch: vi.fn(), setOpen: vi.fn() }))
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<object>()),
  createLink: (component: unknown) => component,
  useNavigate: () => go.navigate,
  useRouter: () => ({ invalidate: vi.fn() }),
  useRouterState: () => "/",
  useMatch: () => ({ loaderData: { user: { id: "user-1" } } }),
}))
vi.mock("@/components/viral/idea-actions", () => ({ useLinkActions: () => [], draftFailure: () => "" }))
vi.mock("@/lib/layout/wide-screen", () => ({ useWideScreen: () => true }))
vi.mock("@/components/social/guest/guest-mode", () => ({ usePromoGuest: () => null, usePromoShell: () => ({ rowsPerPage: 25, reportSaveStatus: () => undefined }) }))
vi.mock("@/lib/nav/list-search", async (original) => ({ ...(await original<object>()), useListSearchNavigate: () => go.setListSearch, useOpenRecord: () => go.setOpen }))

import { NewPosts } from "@/components/content-app/ig-tracker/new-posts"
import { useProjectReads } from "@/components/content-app/channel-tracker/project-reads"
import { readToolSearch, type AccountTool } from "@/lib/content-app/channel-tracker/tools-search"
import type { PostKind } from "@/lib/content-app/ig-tracker/ig-tally"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
beforeAll(() => {
  Object.assign(Element.prototype, { scrollTo: () => undefined, scrollIntoView: () => undefined })
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
})

const post = (code: string, title: string, kind: PostKind, account: string, over: object = {}) => ({
  code,
  title,
  caption: title,
  kind,
  thumbnailUrl: null,
  slides: [],
  plays: kind === "reel" ? 1200 : null,
  likes: 40,
  comments: 2,
  postedAt: "2026-12-20T10:00:00.000Z",
  durationSeconds: 0,
  sound: null,
  pinned: false,
  paid: false,
  sponsors: [],
  coauthors: [],
  readAt: "2026-12-21T08:00:00.000Z",
  account: { tallyId: `t-${account}`, name: account, handle: account.toLowerCase(), avatarUrl: null, followers: 100, projectId: "walks", lastReadAt: "2026-12-21T08:00:00.000Z", readBeforeAt: null as string | null },
  ...over,
})

let root: Root | null = null
let host: HTMLDivElement | null = null
beforeEach(() => {
  localStorage.clear()
  vi.clearAllMocks()
  api.loadNewPostsState.mockResolvedValue({ reading: 0, failed: [], daily: null, notes: [] })
  api.loadIgPostTimes.mockResolvedValue(3.2)
  const hidden = post("P2", "Lake photo", "photo", "Beta", { likes: null })
  api.loadNewPosts.mockResolvedValue({ total: 2, posts: [post("R1", "Rain walk", "reel", "Alpha"), { ...hidden, account: { ...hidden.account, readBeforeAt: "2026-12-19T08:00:00.000Z" } }] })
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  document.body.innerHTML = ""
})

function Page({ tool = "ig-account", open }: { tool?: AccountTool; open?: string }) {
  const reads = useProjectReads(tool, "walks", () => undefined)
  return (
    <NewPosts
      search={{ tool, project: "walks", feed: "new", open }}
      projectId="walks"
      projects={[]}
      frame={(({ middle, right, windows }: { middle: React.ReactNode; right: { content: React.ReactNode }; windows?: React.ReactNode }) => [<main key="m">{middle}</main>, <aside key="r">{right.content}</aside>, <div key="w">{windows}</div>]) as never}
      reads={reads}
      version={0}
      newTally={null}
      onFiled={() => undefined}
    />
  )
}
async function mount(node: React.ReactNode) {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root?.render(<TooltipProvider>{node}</TooltipProvider>))
}
const words = (selector: string) => document.querySelector(selector)?.textContent ?? ""
const button = (label: string) => [...document.querySelectorAll("button")].find((each) => each.textContent?.trim().startsWith(label) || each.getAttribute("aria-label") === label) as HTMLElement
const click = (element: HTMLElement) => act(async () => element.click())

describe("a project's New posts tab (Features 18, Part 5)", () => {
  it.each(["grid", "list"])("lists every account's posts with its name and kind, a hidden number said so, in the %s", async (layout) => {
    localStorage.setItem("content-new-posts-layout", layout)
    await mount(<Page />)
    expect(api.loadNewPosts).toHaveBeenCalledWith("instagram", "walks", { q: "", limit: 25 })
    expect(words("main")).toMatch(/Rain walk.*Alpha · Reel.*Lake photo.*Beta · Photo/)
    const photo = [...document.querySelectorAll(layout === "grid" ? "main [data-list-card]" : "main tbody tr")].find((each) => each.textContent?.includes("Lake photo"))
    expect(photo?.textContent).toContain(layout === "grid" ? "likes hidden" : "NoneNone")
    // Beta's was put up since the read before its last; Alpha has had one read.
    const chips = [...document.querySelectorAll("main span")].filter((each) => each.textContent === "New" && !each.children.length)
    expect(chips).toHaveLength(1)
    expect(photo?.contains(chips[0])).toBe(true)
    expect(go.setListSearch).toHaveBeenCalledWith({ open: "t-Alpha:R1" })
  })

  it("shows a post on the right as its account's Posts tab does, with Open tally", async () => {
    await mount(<Page open="t-Alpha:R1" />)
    expect(words("aside")).toContain("Rain walk@alpha")
    expect(words("aside")).toContain("3.2x usual")
    await click(button("More for this post"))
    await click(button("Open tally"))
    expect(go.navigate).toHaveBeenCalledWith({ to: "/admin/projects", search: { tool: "ig-account", tally: "t-Alpha" } })
  })

  it("says what waits for tomorrow, and calls TikTok's videos", async () => {
    api.loadNewPostsState.mockResolvedValue({ reading: 0, failed: ["@a", "@b", "@c", "@d"], daily: null, notes: ["Today's 500 posts are used up."] })
    await mount(<Page />)
    expect(words("main")).toContain("AccountsNew posts")
    expect(words("main")).toContain("Today's 500 posts are used up.")
    expect(words("main")).toContain("Could not read @a, @b, @c and 1 more. Open the account to see why.")
    api.getAllNewPosts.mockResolvedValue({ reading: 5, failed: [], daily: null, notes: [] })
    await click(button("More for posts"))
    await click(button("Get new posts"))
    expect(api.getAllNewPosts).toHaveBeenCalledWith("instagram", "walks")
    expect(document.querySelector(`[aria-label="Reading 5 accounts…"]`)).toBeTruthy()
    act(() => root?.unmount())
    document.body.innerHTML = ""

    await mount(<Page tool="tiktok-account" />)
    expect(words("main")).toContain("AccountsNew videos")
    expect(words("main")).not.toContain("Reel")
    expect(api.loadNewPosts).toHaveBeenLastCalledWith("tiktok", "walks", { q: "", limit: 25 })
  })

  it("keeps the tab in the address only inside a project", () => {
    expect(readToolSearch({ tool: "ig-account", project: "walks", feed: "new", open: "4f0c:C1_a-b" })).toEqual({ tool: "ig-account", project: "walks", feed: "new", open: "4f0c:C1_a-b" })
    expect(readToolSearch({ tool: "tiktok-account", feed: "new" })).toEqual({ tool: "tiktok-account" })
  })
})
