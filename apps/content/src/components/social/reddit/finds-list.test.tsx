// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

const setListSearch = vi.hoisted(() => vi.fn())
const openRecord = vi.hoisted(() => vi.fn())
vi.mock("@/lib/nav/list-search", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/nav/list-search")>()),
  useListSearchNavigate: () => setListSearch,
  useOpenRecord: () => openRecord,
}))
vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-router")>()),
  useNavigate: () => vi.fn(),
  useRouter: () => ({ invalidate: async () => undefined }),
  useRouterState: () => undefined,
  useMatch: () => undefined,
}))
vi.mock("@/components/social/guest/guest-mode", () => ({
  usePromoGuest: () => null,
  usePromoShell: () => ({ rowsPerPage: 25, reportSaveStatus: () => undefined }),
}))
vi.mock("@/lib/layout/wide-screen", () => ({ useWideScreen: () => true }))

import { useRecordWork } from "@/components/shared/three-panel/record-actions"
import { ProjectNamesProvider } from "@/components/social/project-names"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { FindsTab } from "@/lib/social/reddit/options"
import type { FindRow } from "@/server/social/keywords"

import { FindsList, findsTabCounts } from "./finds-list"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

function row(overrides: Partial<FindRow>): FindRow {
  return {
    id: "r1",
    keywordId: "k1",
    projectId: "p1",
    projectName: "Taskly",
    permalink: "/r/nosleep/comments/one/",
    url: "https://www.reddit.com/r/nosleep/comments/one/",
    subreddit: "nosleep",
    title: "A horror story",
    author: "someone",
    score: 314,
    commentCount: 28,
    postedAt: null,
    fit: "strong",
    place: "1st in Reddit's search",
    status: "new",
    threadRead: false,
    ...overrides,
  }
}

describe("Commenting's list of Reddit posts", () => {
  let root: Root
  let host: HTMLDivElement
  const skip = vi.fn(async (ids: string[]) => ({ completed: ids, skipped: [] as string[] }))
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

  function List({ finds, tab, q, everyProject }: { finds: FindRow[]; tab: FindsTab; q?: string; everyProject: boolean }) {
    const work = useRecordWork({ describeError: () => "failed", refresh: async () => undefined })
    return (
      <TooltipProvider>
        <ProjectNamesProvider value={everyProject}>
          <FindsList
            frame={(panels) => (
              <>
                <main>{panels.middle}</main>
                <aside>{panels.right?.content}</aside>
              </>
            )}
            tab={tab}
            tabs={() => null}
            search={{ q }}
            openId={finds[0]?.id}
            known
            finds={finds}
            loading={false}
            error={null}
            onRetry={() => undefined}
            everything
            hasKeywords
            filter={null}
            view={null}
            primary={null}
            onNewKeyword={() => undefined}
            work={work}
            onSkip={skip}
            onBlock={async () => undefined}
            record={(actionsOf) => <p>{finds[0] ? actionsOf(finds[0]).map((action) => action.label).join(", ") : null}</p>}
            windows={null}
          />
        </ProjectNamesProvider>
      </TooltipProvider>
    )
  }
  const draw = (finds: FindRow[], { tab = "new", q, everyProject = false }: { tab?: FindsTab; q?: string; everyProject?: boolean } = {}) =>
    act(async () => root.render(<List finds={finds} tab={tab} q={q} everyProject={everyProject} />))
  const middle = () => host.querySelector("main")!.textContent ?? ""
  const offered = () => host.querySelector("aside")!.textContent

  it("offers Skip, Open on Reddit and Block on a post to look at, and only Open on one replied to, which is never hidden", async () => {
    await draw([row({})])
    expect(offered()).toBe("Skip, Open on Reddit, Block r/nosleep")
    await draw([row({ status: "commented" })], { tab: "commented" })
    expect(offered()).toBe("Open on Reddit")
  })

  it("groups the rows under their band, and narrows them to the words searched", async () => {
    const finds = [row({}), row({ id: "r2", title: "Pricing a tool", subreddit: "SaaS" })]
    await draw(finds)
    expect(middle()).toContain("Strong fit")
    await draw(finds, { q: "pricing" })
    expect(middle()).toContain("Pricing a tool")
    expect(middle()).not.toContain("A horror story")
  })

  it("names the project while every project's posts show, and not inside one project", async () => {
    await draw([row({})], { everyProject: true })
    expect(middle()).toContain("Taskly")
    await draw([row({})])
    expect(middle()).not.toContain("Taskly")
  })

  it("lets only posts still to look at be ticked", async () => {
    await draw([row({})])
    expect(host.querySelector('[aria-label="Mass select"]')).not.toBeNull()
    await draw([row({ status: "commented" })], { tab: "commented" })
    expect(host.querySelector('[aria-label="Mass select"]')).toBeNull()
  })

  it("counts a shortlisted post with the ones to look at", () => {
    expect(findsTabCounts([row({ status: "shortlisted" }), row({ status: "skipped" }), row({ status: "commented" })])).toEqual({ new: 1, commented: 1, skipped: 1 })
  })
})
