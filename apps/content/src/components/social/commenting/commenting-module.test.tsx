// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/lib/nav/list-search", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/nav/list-search")>()),
  useListSearchNavigate: () => vi.fn(),
  useOpenRecord: () => vi.fn(),
}))
vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-router")>()),
  useNavigate: () => vi.fn(),
  // Nobody signed in, so what is typed is kept under "guest".
  useRouter: () => null,
  useRouterState: () => undefined,
  useMatch: () => undefined,
}))
vi.mock("@/components/social/guest/guest-mode", () => ({
  usePromoGuest: () => null,
  usePromoShell: () => ({ rowsPerPage: 25, reportSaveStatus: () => undefined }),
}))
vi.mock("@/lib/layout/wide-screen", () => ({ useWideScreen: () => true }))
// The video renderer reads files beside it, which a browser test has no address for.
vi.mock("@/server/video/stock-sound-files", () => ({ STOCK_SOUND_MISSING_MESSAGE: "", requireStockSoundFile: () => "" }))
vi.mock("@/server/video/text-font-files", () => ({ FONT_MISSING_MESSAGE: "", requireTextFontFiles: () => ({}) }))
vi.mock("@/components/content-app/module-keywords-list", () => ({ NewKeywordOf: () => null, ModuleKeywordsList: () => null }))
vi.mock("@/components/social/reddit/jobs-window", () => ({ JobsDropdown: () => null }))

import { RecordFooter } from "@/components/shared/record-footer"
import { TooltipProvider } from "@/components/ui/tooltip"
import { keptKey } from "@/lib/content-app/kept-in-browser"

import { CommentingModule } from "./commenting-module"
import type { CommentingDef, FoundPost, ModuleView } from "./commenting-types"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

const found: FoundPost = {
  id: "find-1",
  title: "How do you plan a week?",
  by: "@jo",
  projectId: "p1",
  projectName: "Taskly",
  postedAt: new Date(),
  band: "strong",
  rank: 9,
  reason: "",
  status: "new",
  url: "https://x.com/jo/status/1",
  chips: [],
  keywords: [],
  figures: [],
  hides: [],
} as unknown as FoundPost

const view = {
  keywords: [{ id: "k1", label: "weekly plan" }],
  counts: { toLook: 1, skipped: 0, failed: 0, toAnswer: 0 },
  jobs: { queued: 0, running: 0, programRunning: true },
  spend: { totalCents: 0, parts: {} },
} as unknown as ModuleView

const skip = vi.fn(async (ids: string[]) => ({ completed: ids, skipped: [] as string[] }))
const def = {
  network: "x",
  name: "X",
  tabs: { new: "new", replied: "replied", skipped: "skipped", today: "today", sent: "replies" },
  post: { one: "post", many: "posts" },
  reply: { one: "reply", many: "replies" },
  figures: [],
  sentFigures: [],
  describeError: () => "failed",
  keywords: { form: () => null },
  readView: async () => view,
  readPosts: async () => [found],
  readPost: async () => ({}),
  readToday: async () => ({ posts: [], answers: [] }),
  readSent: async () => [],
  replied: () => 0,
  canSearch: () => true,
  emptyLine: "",
  searchLine: "",
  warnings: () => [],
  notice: () => null,
  skip,
  keptNames: ["x-reply", "x-reply-kind"],
  hide: async () => undefined,
  hidden: () => [],
  hiddenWords: { title: "Hidden", none: "" },
  show: async () => undefined,
  spendParts: () => [],
  searchAll: async () => ({ queued: 1 }),
  ideas: { title: "Ideas", tip: "", Draw: () => null },
  check: async () => undefined,
  edit: async () => undefined,
  remove: async () => undefined,
  deal: async () => undefined,
  PostPanel: ({ actions }: { actions: React.ComponentProps<typeof RecordFooter>["actions"] }) => <RecordFooter kind="test" defaults={["skip"]} label="More" actions={actions} />,
  AnswerBox: () => null,
} as unknown as CommentingDef<ModuleView, object, object>

describe("Commenting on X, LinkedIn and Medium", () => {
  let root: Root
  let host: HTMLDivElement
  beforeAll(() => {
    Object.assign(Element.prototype, { scrollTo: () => undefined, scrollIntoView: () => undefined })
    globalThis.ResizeObserver ??= class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver
  })
  beforeEach(() => {
    localStorage.clear()
    vi.clearAllMocks()
    host = document.body.appendChild(document.createElement("div"))
    root = createRoot(host)
  })
  afterEach(() => {
    act(() => root.unmount())
    host.remove()
  })

  it("forgets what was half typed for a post once it is skipped, and keeps another post's", async () => {
    localStorage.setItem(keptKey("x-reply", "guest", "find-1"), JSON.stringify("Not worth it"))
    localStorage.setItem(keptKey("x-reply", "guest", "find-2"), JSON.stringify("Half a thought"))
    await act(async () =>
      root.render(
        <TooltipProvider>
          <CommentingModule
            def={def}
            list="new"
            projects={[{ id: "p1", name: "Taskly" }]}
            projectId={null}
            frame={(panels) => (
              <>
                <main>{panels.middle}</main>
                <aside>{panels.right?.content}</aside>
              </>
            )}
            search={{ commenting: "x", open: "find-1" } as React.ComponentProps<typeof CommentingModule>["search"]}
            onSearch={() => undefined}
            onProjectsChanged={async () => undefined}
          />
        </TooltipProvider>
      )
    )
    expect(host.querySelector("main")?.textContent).toContain("How do you plan a week?")
    const button = [...host.querySelectorAll<HTMLButtonElement>("aside button")].find((each) => each.textContent?.trim() === "Skip")
    await act(async () => button?.click())
    expect(skip).toHaveBeenCalledWith(["find-1"])
    expect(localStorage.getItem(keptKey("x-reply", "guest", "find-1"))).toBeNull()
    expect(localStorage.getItem(keptKey("x-reply", "guest", "find-2"))).toBe(JSON.stringify("Half a thought"))
  })
})
