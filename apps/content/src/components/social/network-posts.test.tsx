// @vitest-environment jsdom

import { PlayIcon } from "lucide-react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const navigate = vi.hoisted(() => vi.fn())
vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  createLink: (component: unknown) => component,
  useNavigate: () => navigate,
  useRouter: () => ({ invalidate: vi.fn() }),
  useRouterState: () => "/",
  useMatch: () => ({ loaderData: { user: { id: "user-1" } } }),
}))
vi.mock("@/components/social/guest/guest-mode", () => ({
  usePromoGuest: () => null,
  usePromoShell: () => ({ rowsPerPage: 25, reportSaveStatus: () => undefined }),
}))

import { NetworkPosts, type NetworkPost } from "@/components/social/network-posts"
import { TooltipProvider } from "@/components/ui/tooltip"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
Object.assign(Element.prototype, { scrollTo: () => {}, scrollIntoView: () => {} })
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver

const post = (more: Partial<NetworkPost>): NetworkPost => ({
  id: "a",
  title: "Morning walk",
  words: "Morning walk in Hanoi",
  kind: { label: "Video", icon: PlayIcon },
  account: { handle: "deskfit" },
  status: "posted",
  postUrl: "https://www.youtube.com/watch?v=a",
  lastError: "",
  cancellable: false,
  views: 12000,
  likes: null,
  comments: 3,
  numbersReadAt: null,
  createdAt: "2026-12-10T10:00:00.000Z",
  postedAt: "2026-12-10T11:00:00.000Z",
  ...more,
})

let host: HTMLDivElement
let root: Root
beforeEach(() => {
  navigate.mockClear()
  host = document.body.appendChild(document.createElement("div"))
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  document.body.innerHTML = ""
})

async function draw({ posts, open, reading = null, guest = false }: { posts: NetworkPost[]; open?: string; reading?: React.ReactNode; guest?: boolean }) {
  await act(async () =>
    root.render(
      <TooltipProvider>
        <NetworkPosts
          name="test-posts"
          network="youtube"
          noun={{ one: "video", many: "videos" }}
          accountLabel="Channel"
          posts={posts}
          reading={reading}
          search={{ open }}
          tabs={null}
          newPost={null}
          onNewPost={guest ? null : () => undefined}
          projectMenu={{}}
          accounts={<p>The accounts</p>}
          callOff={guest ? null : async (ids) => ({ done: ids, same: [], kept: [] })}
          refresh={async () => undefined}
          describeError={() => "no"}
          frame={(panels) => (
            <>
              <main>{panels.middle}</main>
              <aside>{panels.right?.content}</aside>
            </>
          )}
        />
      </TooltipProvider>
    )
  )
}
const right = () => host.querySelector("aside")!.textContent ?? ""

describe("a network's posts on Promote", () => {
  it("keeps the accounts on the right until a post is clicked", async () => {
    await draw({ posts: [post({})] })
    expect(right()).toContain("The accounts")
    expect(navigate).not.toHaveBeenCalled()
  })

  it("shows a clicked post with its words, its numbers and why it failed", async () => {
    await draw({ posts: [post({ status: "failed", lastError: "The sign-in ran out", postUrl: "" })], open: "a" })
    expect(right()).toContain("Morning walk in Hanoi")
    expect(right()).toContain("12,000")
    expect(right()).not.toContain("The accounts")
    await act(async () => host.querySelector<HTMLButtonElement>("aside [aria-label*='Failed']")!.click())
    expect(document.body.textContent).toContain("The sign-in ran out")
  })

  it("offers Call off only while a post is waiting, and never to a guest", async () => {
    const waiting = post({ status: "waiting", cancellable: true, postUrl: "" })
    await draw({ posts: [waiting], open: "a" })
    expect(right()).toContain("Call off")
    await draw({ posts: [waiting], open: "a", guest: true })
    expect(right()).not.toContain("Call off")
  })

  it("says it is reading in place of an empty line", async () => {
    await draw({ posts: [], reading: <p>Reading the videos</p> })
    expect(host.textContent).toContain("Reading the videos")
    expect(host.textContent).not.toContain("Nothing posted")
  })
})
