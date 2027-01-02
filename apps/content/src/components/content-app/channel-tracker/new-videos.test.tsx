// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { TooltipProvider } from "@/components/ui/tooltip"

const api = vi.hoisted(() => ({
  loadNewVideos: vi.fn(),
  loadNewVideoFigures: vi.fn(),
  loadNewVideosState: vi.fn(),
  getAllNewVideos: vi.fn(),
  saveDailyNewVideos: vi.fn(),
}))
vi.mock("@/lib/api/content-app/channel-tracker", () => ({ ...api, getTrackerErrorMessage: (error: Error) => error.message }))
vi.mock("@/lib/api/viral/viral-vault", () => ({ saveToVaultFn: vi.fn() }))
vi.mock("@/lib/api/content-app/ig-tracker", () => ({ getIgTrackerErrorMessage: (error: Error) => error.message }))
const go = vi.hoisted(() => ({ navigate: vi.fn(), setListSearch: vi.fn(), setOpen: vi.fn() }))
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<object>()),
  createLink: (component: unknown) => component,
  useNavigate: () => go.navigate,
  useRouter: () => ({ invalidate: vi.fn() }),
  useRouterState: () => "/",
  useMatch: () => ({ loaderData: { user: { id: "user-1" } } }),
}))
vi.mock("@/components/viral/idea-actions", () => ({ useCopyAction: () => ({ tick: "copy-link", label: "Copy link", icon: () => null, act: () => undefined }) }))
vi.mock("@/lib/layout/wide-screen", () => ({ useWideScreen: () => true }))
vi.mock("@/components/social/guest/guest-mode", () => ({ usePromoGuest: () => null, usePromoShell: () => ({ rowsPerPage: 25, reportSaveStatus: () => undefined }) }))
vi.mock("@/lib/nav/list-search", async (original) => ({ ...(await original<object>()), useListSearchNavigate: () => go.setListSearch, useOpenRecord: () => go.setOpen }))

import { NewVideos } from "@/components/content-app/channel-tracker/new-videos"
import { VideoPopupProvider } from "@/components/content-app/channel-tracker/video-player"
import { useProjectReads } from "@/components/content-app/channel-tracker/project-reads"
import { newAtLastRead, minuteOfTimeBox, clockWords, timeBoxValue } from "@/lib/content-app/channel-tracker/new-videos"
import { readToolSearch, type ToolSearch } from "@/lib/content-app/channel-tracker/tools-search"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
beforeAll(() => {
  Object.assign(Element.prototype, { scrollTo: () => undefined, scrollIntoView: () => undefined })
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
})

let root: Root | null = null
let host: HTMLDivElement | null = null
beforeEach(() => {
  localStorage.clear()
  vi.clearAllMocks()
  api.loadNewVideosState.mockResolvedValue({ reading: 0, failed: [], daily: null })
  api.loadNewVideos.mockResolvedValue({ total: 2, videos: [video("a1", "Rain walk", "Alpha"), video("b1", "Night walk", "Beta", "short")] })
  api.loadNewVideoFigures.mockResolvedValue({ money: { unpaidViews: 200, monetized: true, dollars: 4 }, outlier: 1.4 })
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  document.body.innerHTML = ""
  vi.useRealTimers()
})

const video = (id: string, title: string, channel: string, kind = "long") => ({
  id,
  title,
  kind,
  thumbnailUrl: null,
  durationSeconds: 90,
  views: 1200,
  likes: 1,
  comments: 0,
  postedAt: "2026-12-20T10:00:00.000Z",
  roughDate: false,
  monthKnown: true,
  channel: { tallyId: `t-${channel}`, title: channel, avatarUrl: null, lastReadAt: "2026-12-21T08:00:00.000Z", readBeforeAt: null as string | null },
})

function Page({ open, q, filters, onRead = () => undefined }: { open?: string; q?: string; filters?: Pick<ToolSearch, "channel" | "vkind" | "since">; onRead?: () => void }) {
  const reads = useProjectReads("yt-channel", "walks", onRead)
  return (
    <NewVideos
      search={{ tool: "yt-channel", project: "walks", feed: "new", open, q, ...filters }}
      projectId="walks"
      projects={[]}
      channels={[{ id: "t-Alpha", title: "Alpha" }, { id: "t-Beta", title: "Beta" }]}
      frame={(({ middle, right, windows }: { middle: React.ReactNode; right: { content: React.ReactNode }; windows?: React.ReactNode }) => [<main key="m">{middle}</main>, <aside key="r">{right.content}</aside>, <div key="w">{windows}</div>]) as never}
      reads={reads}
      version={0}
      newTally={null}
    />
  )
}
async function mount(node: React.ReactNode) {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root?.render(
    <TooltipProvider>
      <VideoPopupProvider place="new">{node}</VideoPopupProvider>
    </TooltipProvider>
  ))
}
/** A card's picture, which plays its video. */
const picture = (title: string) => document.querySelector(`main [aria-label="Watch ${title}"]`) as HTMLElement
const named = (name: string) => document.querySelector(`[aria-label="${name}"]`) as HTMLElement
const row = (words: string) => [...document.querySelectorAll("[data-slot=popover-content] button")].find((each) => each.textContent?.trim().startsWith(words)) as HTMLElement
const click = (element: HTMLElement) => act(async () => element.click())

describe("a project's New videos tab (Misc 10)", () => {
  it("offers to clear a search that finds nothing, in Grid and in List, and only then (Polish/21 Part 10)", async () => {
    api.loadNewVideos.mockResolvedValue({ total: 0, videos: [] })
    const clear = () => [...document.querySelectorAll("main button")].find((each) => each.textContent === "Clear filters") as HTMLElement | undefined
    for (const layout of ["grid", "list"]) {
      localStorage.setItem("content-new-videos-layout", layout)
      await mount(<Page q="tram" />)
      expect(document.querySelector("main table") !== null).toBe(layout === "list")
      expect(document.querySelector("main")?.textContent).toContain('No videos match "tram".')
      go.setListSearch.mockClear()
      await click(clear()!)
      expect(go.setListSearch).toHaveBeenCalledWith({ channel: undefined, vkind: undefined, since: undefined, page: undefined, q: undefined })
      act(() => root?.unmount())
      host?.remove()
    }
    await mount(<Page />)
    expect(document.querySelector("main")?.textContent).toContain("No videos yet.")
    expect(clear()).toBeUndefined()
  })

  it("lists every channel's videos with the channel's name, and opens the first on the right", async () => {
    await mount(<Page />)
    expect(document.querySelector("main")?.textContent).toMatch(/Rain walk.*Alpha.*Night walk.*Beta/)
    expect(go.setListSearch).toHaveBeenCalledWith({ open: "a1" })
  })

  const figures = () => Object.fromEntries([...document.querySelectorAll("aside section > div > div, aside [data-slot=panel-card] div")].filter((each) => each.children.length === 2 && each.children[0].querySelector("svg")).map((each) => [each.children[0].textContent, each.children[1].textContent]))

  it("shows a video with the panel its channel's tally has, all eight figures of it (Misc 15)", async () => {
    await mount(<Page open="a1" />)
    expect(api.loadNewVideoFigures).toHaveBeenCalledWith("t-Alpha", "a1")
    expect(figures()).toMatchObject({ Views: "1.2K", Likes: "1", Comments: "0", Length: "2 minutes", "Against the usual": "1.4x usual", Earned: "$4.00", "Paid views": "1K", "Unpaid views": "200" })
    expect(document.querySelector("aside")?.textContent).toMatch(/Save to Vault.*Open on YouTube/)
    await click(named("More for this video"))
    expect(document.body.textContent).toContain("Open tally")
  })

  it("says why the figures are missing: too few videos, no CPM, or a read that failed and can be tried again", async () => {
    api.loadNewVideoFigures.mockResolvedValueOnce({ money: { unpaidViews: 0, monetized: true, dollars: null }, outlier: null })
    await mount(<Page open="a1" />)
    expect(figures()).toMatchObject({ "Against the usual": "Too few videos to say", Earned: "None" })
    expect(document.querySelector("aside")?.textContent).toContain("Open the tally and type a CPM")
    act(() => root?.unmount())
    host?.remove()
    api.loadNewVideoFigures.mockRejectedValueOnce(new Error("It broke."))
    await mount(<Page open="a1" />)
    expect(figures()).toMatchObject({ Views: "1.2K", "Against the usual": "None", Earned: "None" })
    expect(document.querySelector("aside")?.textContent).toContain("It broke.")
    await click([...document.querySelectorAll("aside button")].find((each) => /try again|retry/i.test(each.textContent ?? "")) as HTMLElement)
    expect(figures()).toMatchObject({ Earned: "$4.00" })
  })

  const heading = (name: string) => document.querySelector(`main th [aria-label="${name}"]`) as HTMLElement
  const lastOrder = () => api.loadNewVideos.mock.lastCall?.[1].order

  it("sorts by each heading, keeps the sort in this browser, and leaves the grid newest first (Misc 15)", async () => {
    localStorage.setItem("content-new-videos-layout", "list")
    await mount(<Page open="a1" />)
    expect(lastOrder()).toEqual({ sort: "posted", direction: "desc" })
    await click(heading("Posted"))
    expect(lastOrder()).toEqual({ sort: "posted", direction: "asc" })
    await click(heading("Video"))
    expect(lastOrder()).toEqual({ sort: "title", direction: "asc" })
    await click(heading("Length"))
    expect(lastOrder()).toEqual({ sort: "length", direction: "desc" })
    await click(heading("Views"))
    expect(lastOrder()).toEqual({ sort: "views", direction: "desc" })
    expect(heading("Views").closest("th")?.getAttribute("aria-sort")).toBe("descending")
    act(() => root?.unmount())
    host?.remove()
    await mount(<Page open="a1" />)
    expect(lastOrder()).toEqual({ sort: "views", direction: "desc" })
    act(() => root?.unmount())
    host?.remove()
    localStorage.setItem("content-new-videos-layout", "grid")
    await mount(<Page open="a1" />)
    expect(lastOrder()).toEqual({ sort: "posted", direction: "desc" })
  })

  it("has the sort in the Filter too, in the list alone, as a narrow table hides Posted, and never counts it", async () => {
    localStorage.setItem("content-new-videos-layout", "list")
    localStorage.setItem("content-new-videos-sort", "views")
    await mount(<Page open="a1" />)
    await click(named("Filter"))
    const sortRow = () => document.querySelector<HTMLElement>("#new-videos-sort")
    expect(sortRow()?.textContent).toBe("Most viewed")
    await act(async () => sortRow()?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })))
    const newest = [...document.querySelectorAll<HTMLElement>("[role=option]")].find((each) => each.textContent === "Newest first")
    await act(async () => newest?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })))
    expect(lastOrder()).toEqual({ sort: "posted", direction: "desc" })
    act(() => root?.unmount())
    host?.remove()
    localStorage.setItem("content-new-videos-layout", "grid")
    await mount(<Page open="a1" />)
    await click(named("Filter"))
    expect(sortRow()).toBeNull()
  })

  it("filters from the address, counts the filters set, and Clear takes them off (Misc 15)", async () => {
    await mount(<Page open="a1" filters={{ channel: "t-Beta", vkind: "short" }} />)
    expect(api.loadNewVideos.mock.lastCall?.[1].filters).toEqual({ channel: "t-Beta", kind: "short", since: undefined })
    await click(named("Filter, 2 set"))
    const popover = document.querySelector("[data-slot=popover-content]")
    expect(popover?.textContent).toMatch(/Channel.*Beta.*Type.*Shorts.*Posted.*All time/)
    await click(row("Clear"))
    expect(go.setListSearch).toHaveBeenLastCalledWith({ channel: undefined, vkind: undefined, since: undefined, page: undefined })
  })

  it("says the filters found nothing, and one click takes them and the search off", async () => {
    api.loadNewVideos.mockResolvedValue({ total: 0, videos: [] })
    await mount(<Page q="tram" filters={{ since: "month" }} />)
    expect(document.querySelector("main")?.textContent).not.toContain("No videos yet")
    await click([...document.querySelectorAll("main button")].find((each) => each.textContent === "Clear filters") as HTMLElement)
    expect(go.setListSearch).toHaveBeenLastCalledWith({ channel: undefined, vkind: undefined, since: undefined, page: undefined, q: undefined })
  })

  it("says no videos match when only filters are set, and shows a length not known yet as a dash", async () => {
    localStorage.setItem("content-new-videos-layout", "list")
    api.loadNewVideos.mockResolvedValueOnce({ total: 0, videos: [] })
    await mount(<Page filters={{ vkind: "stream" }} />)
    expect(document.querySelector("main")?.textContent).toContain("No videos match those filters.")
    act(() => root?.unmount())
    host?.remove()
    api.loadNewVideos.mockResolvedValueOnce({ total: 1, videos: [{ ...video("a1", "Rain walk", "Alpha"), durationSeconds: 0 }] })
    await mount(<Page open="a1" />)
    expect(document.querySelectorAll("main tbody td")[2].textContent).toBe("None")
    expect(figures().Length).toBe("None")
  })

  it.each(["grid", "list"])("marks only the videos the last read brought as New, in the %s", async (layout) => {
    const brought = video("a1", "Rain walk", "Alpha")
    api.loadNewVideos.mockResolvedValue({ total: 2, videos: [{ ...brought, channel: { ...brought.channel, readBeforeAt: "2026-12-19T08:00:00.000Z" } }, video("b1", "Night walk", "Beta")] })
    localStorage.setItem("content-new-videos-layout", layout)
    await mount(<Page open="a1" />)
    const chips = [...document.querySelectorAll("main span")].filter((each) => each.textContent === "New" && !each.children.length)
    expect(chips).toHaveLength(1)
    expect(chips[0].closest(layout === "grid" ? "button" : "tr")?.textContent).toContain("Rain walk")
  })

  it("plays a video in a popup from a click on its image, without picking it, and has no play icon there", async () => {
    await mount(<Page open="a1" />)
    expect(document.querySelector("[role=dialog]")).toBeNull()
    expect(document.querySelector("main .lucide-play")).toBeNull()
    picture("Night walk").focus()
    await click(picture("Night walk"))
    const popup = document.querySelector("[role=dialog]")
    expect(popup?.textContent).toContain("Night walk")
    expect(popup?.querySelector("iframe")?.getAttribute("src")).toBe("https://www.youtube-nocookie.com/embed/b1?autoplay=1")
    expect(go.setOpen).not.toHaveBeenCalled()
    // Escape closes it, and the keyboard is back on the picture.
    await act(async () => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })))
    await act(async () => new Promise((done) => setTimeout(done, 20)))
    expect(document.querySelector("[role=dialog]")).toBeNull()
    expect(document.activeElement).toBe(picture("Night walk"))
  })

  it("opens a video on the right from a click below its image, and plays nothing", async () => {
    await mount(<Page open="a1" />)
    const below = picture("Night walk").previousElementSibling as HTMLElement
    expect(below.textContent).toMatch(/Night walk.*Beta.*views/)
    await click(below)
    expect(go.setOpen).toHaveBeenCalledWith("b1")
    expect(document.querySelector("[role=dialog]")).toBeNull()
  })

  it("still plays a video from the icon at the end of its row, in the list", async () => {
    localStorage.setItem("content-new-videos-layout", "list")
    await mount(<Page open="a1" />)
    await click(named("Watch Night walk"))
    expect(document.querySelector("[role=dialog] iframe")?.getAttribute("src")).toContain("/embed/b1")
    expect(go.setOpen).not.toHaveBeenCalled()
  })

  it("asks for every channel's new videos, says how many are being read, and tells the lists as each finishes", async () => {
    const onRead = vi.fn()
    vi.useFakeTimers()
    await mount(<Page open="a1" onRead={onRead} />)
    api.getAllNewVideos.mockResolvedValue({ reading: 2, failed: [], daily: null })
    api.loadNewVideosState.mockResolvedValue({ reading: 0, failed: ["Beta"], daily: null })
    await click(named("More for videos"))
    await click(row("Get new videos"))
    expect(api.getAllNewVideos).toHaveBeenCalledWith("walks")
    expect(named("Reading 2 channels…")).toBeTruthy()
    expect(onRead).toHaveBeenCalledTimes(1)
    await act(async () => vi.advanceTimersByTimeAsync(3_000))
    expect(onRead).toHaveBeenCalledTimes(2)
    expect(document.body.textContent).toContain("Could not read Beta. Open the channel to see why.")
    // Nothing left to read, so it stops asking.
    const asked = api.loadNewVideosState.mock.calls.length
    await act(async () => vi.advanceTimersByTimeAsync(9_000))
    expect(api.loadNewVideosState.mock.calls.length).toBe(asked)
  })

  it("switches the daily read on in this browser's time zone, and off", async () => {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
    await mount(<Page open="a1" />)
    api.saveDailyNewVideos.mockResolvedValueOnce({ reading: 0, failed: [], daily: { minuteOfDay: 480, timeZone, nextRunAt: "2026-12-25T13:00:00.000Z" } })
    await click(named("More for videos"))
    expect(row("New videos every day").textContent).toBe("New videos every day: Off")
    await click(row("New videos every day"))
    await click(document.querySelector("[role=switch]") as HTMLElement)
    expect(api.saveDailyNewVideos).toHaveBeenLastCalledWith("walks", { minuteOfDay: 480, timeZone })
    await click(named("More for videos"))
    expect(row("New videos every day").textContent).toBe("New videos every day: 8:00 AM")
    await click(row("New videos every day"))
    api.saveDailyNewVideos.mockResolvedValueOnce({ reading: 0, failed: [], daily: null })
    await click(document.querySelector("[role=switch]") as HTMLElement)
    expect(api.saveDailyNewVideos).toHaveBeenLastCalledWith("walks", null)
  })
})

describe("its address and its times", () => {
  it("keeps the tab only inside a project, and Channels has no value", () => {
    expect(readToolSearch({ tool: "yt-channel", project: "walks", feed: "new" })).toEqual({ tool: "yt-channel", project: "walks", feed: "new" })
    expect(readToolSearch({ tool: "yt-channel", project: "walks", feed: "channels" })).toEqual({ tool: "yt-channel", project: "walks" })
    expect(readToolSearch({ tool: "yt-channel", feed: "new" })).toEqual({ tool: "yt-channel" })
  })

  it("keeps New videos' filters on that tab alone, and drops ones it does not know", () => {
    const filters = { channel: "t-1", vkind: "long", since: "month" }
    expect(readToolSearch({ tool: "yt-channel", project: "walks", feed: "new", ...filters })).toEqual({ tool: "yt-channel", project: "walks", feed: "new", ...filters })
    expect(readToolSearch({ tool: "yt-channel", project: "walks", ...filters })).toEqual({ tool: "yt-channel", project: "walks", since: "month" })
    expect(readToolSearch({ tool: "yt-channel", project: "walks", feed: "new", channel: "a b", vkind: "clip", since: "week" })).toEqual({ tool: "yt-channel", project: "walks", feed: "new" })
  })

  it("calls a video new when it went up since the read before the last one, or in the last day with the daily read on", () => {
    const reads = { lastReadAt: "2026-12-24T08:00:00.000Z", readBeforeAt: "2026-12-20T08:00:00.000Z" }
    const secondToday = { ...reads, readBeforeAt: "2026-12-24T07:55:00.000Z" }
    const once = { ...reads, readBeforeAt: null }
    const [yesterday, days, before] = ["2026-12-23T20:00:00.000Z", "2026-12-21T08:00:00.000Z", "2026-12-20T08:00:00.000Z"]
    const off = (postedAt: string, each = reads as Parameters<typeof newAtLastRead>[1]) => newAtLastRead(postedAt, each, false)
    const on = (postedAt: string, each = reads as Parameters<typeof newAtLastRead>[1]) => newAtLastRead(postedAt, each, true)
    expect([off(yesterday), off(days), off(before)]).toEqual([true, true, false])
    // The day alone, though the last read brought four days of videos.
    expect([on(yesterday), on(days)]).toEqual([true, false])
    // A second read the same day brings nothing, and leaves the daily read's chips.
    expect([off(yesterday, secondToday), on(yesterday, secondToday)]).toEqual([false, true])
    expect([off(yesterday, once), on(yesterday, once)]).toEqual([false, true])
    expect(on(yesterday, { lastReadAt: null, readBeforeAt: null })).toBe(false)
  })

  it("reads and writes the time box", () => {
    expect([timeBoxValue(450), minuteOfTimeBox("07:30"), minuteOfTimeBox("23:59:00"), minuteOfTimeBox(""), minuteOfTimeBox("24:00")]).toEqual(["07:30", 450, 1439, null, null])
    expect([clockWords(0), clockWords(450), clockWords(1170)]).toEqual(["12:00 AM", "7:30 AM", "7:30 PM"])
  })
})
