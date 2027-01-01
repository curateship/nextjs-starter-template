// @vitest-environment jsdom

import { FilmIcon } from "lucide-react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import { TooltipProvider } from "@/components/ui/tooltip"
import { PiecesPanel, type PieceItem, type PiecesAdapter } from "@/components/video-assets/pieces-panel"
import { showErrorToast } from "@/lib/toast/error-toast"
import { VIDEO_STATUSES } from "@/lib/video/project-videos"

vi.mock("@/lib/toast/error-toast", () => ({
  showErrorToast: vi.fn(),
  dismissErrorToast: vi.fn(),
  useErrorToast: vi.fn(),
}))
vi.mock("@/lib/api/archive/items", () => ({ getArchiveErrorMessage: (error: Error) => error.message }))

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
})

let root: Root | null = null
let host: HTMLDivElement | null = null

afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
})

const pieces: PieceItem[] = [
  { id: "a", name: "First cut", status: "draft", pinned: false, archived: false },
  { id: "b", name: "Second cut", status: "exported", pinned: false, archived: false },
]

function adapter(projectId: string, list: PiecesAdapter<PieceItem>["list"]): PiecesAdapter<PieceItem> {
  const nothing = async () => ({ done_ids: [], skipped_ids: [] })
  return {
    one: "video",
    many: "videos",
    title: "Videos",
    icon: <FilmIcon className="size-4" />,
    projectId,
    openId: "a",
    openName: "First cut",
    canChange: true,
    list,
    open: async () => undefined,
    reopenProject: () => undefined,
    rename: async () => undefined,
    duplicate: async () => undefined,
    pin: async () => undefined,
    archive: nothing,
    statuses: VIDEO_STATUSES,
    move: { otherProjects: async () => [], run: nothing, note: "" },
    deleteSummary: async () => ({ count: 0, exports: 0 }),
    remove: async () => ({ deleted_ids: [] }),
    describeDelete: () => "",
    errorMessage: String,
    row: (item) => ({ thumbnail: null, lines: [item.name, ""], status: "draft", Icon: FilmIcon }),
  }
}

async function mount(panel: PiecesAdapter<PieceItem>) {
  act(() => root?.unmount())
  host?.remove()
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () => {
    root?.render(
      <TooltipProvider>
        <PiecesPanel adapter={panel} />
      </TooltipProvider>
    )
  })
}

const rowNames = () =>
  [...document.querySelectorAll("li")].map((row) => row.textContent ?? "").filter((text) => text.includes("cut"))
const loaded = async () => ({ items: pieces, total: 2, page: 1, total_pages: 1 })
const never = () => new Promise<never>(() => undefined)

describe("the Videos and Carousels tab", () => {
  it("shows no loading circle while its first list is on the way", async () => {
    await mount(adapter("project-new", never))

    expect(document.querySelector(".animate-spin")).toBeNull()
    expect(document.querySelector("[role=status]")).toBeNull()
    expect(rowNames()).toEqual([])
  })

  it("says whose videos they are in its heading, and only Videos when they are in no project", async () => {
    const said = () => [...document.querySelectorAll("h2 .truncate")].map((each) => each.parentElement?.textContent)
    await mount({ ...adapter("project-5", loaded), owner: "Strolling Toronto" })
    expect(said()).toEqual(["Strolling Torontovideos"])
    await mount(adapter("project-5", loaded))
    expect(document.querySelector("h2")?.textContent).toBe("Videos")
  })

  it("draws its last list at once when the editor is drawn again for another piece", async () => {
    await mount(adapter("project-1", loaded))
    expect(rowNames()).toHaveLength(2)

    // Opening another video draws the editor afresh; its list read is slow.
    const again = vi.fn(never)
    await mount(adapter("project-1", again))

    expect(rowNames()).toHaveLength(2)
    expect(rowNames()[0]).toContain("First cut")
    // It still reads the list again, so a change made elsewhere shows up.
    expect(again).toHaveBeenCalledTimes(1)
  })

  it("opens Mass select, Duplicate and Delete on a row's right-click (Misc 4)", async () => {
    const panel = adapter("project-4", loaded)
    const duplicate = vi.fn(async () => undefined)
    await mount({ ...panel, duplicate })
    const row = document.querySelector("li")!
    const rightClick = () =>
      act(async () => {
        row.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 20, clientY: 20 }))
      })
    const items = () => [...document.querySelectorAll('[role="menuitem"]')] as HTMLElement[]
    await rightClick()
    expect(items().map((item) => item.textContent?.trim())).toEqual(["Mass select", "Duplicate", "Delete"])
    await act(async () => items()[1].click())
    expect(duplicate).toHaveBeenCalledWith("a")

    await rightClick()
    await act(async () => items()[0].click())
    expect(document.querySelectorAll('[role="checkbox"]')).toHaveLength(2)

    await rightClick()
    await act(async () => items()[2].click())
    expect(document.body.textContent).toContain("Delete this video?")
  })

  it("puts a heading with how many over the pinned rows and over each status (Misc 10)", async () => {
    const items: PieceItem[] = [{ ...pieces[1], id: "p", name: "Pinned cut", pinned: true }, ...pieces]
    await mount(adapter("project-6", async () => ({ items, total: 209, page: 1, total_pages: 2, group_counts: { pinned: 1, draft: 200, exported: 8 } })))
    const groups = [...document.querySelectorAll("section")]
    // The whole list's counts, not the rows loaded so far.
    expect(groups.map((group) => group.querySelector("h3")?.textContent)).toEqual(["Pinned1", "Draft200", "Exported8"])
    expect(groups.map((group) => group.querySelectorAll("li").length)).toEqual([1, 1, 1])
  })

  /** The words of every menu row and button on the page, and a click on one. */
  const all = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)]
  const press = (words: string) =>
    act(async () => all("button, [role=menuitem]").find((each) => (each.textContent?.trim() || each.getAttribute("aria-label")) === words)!.click())
  const rightClick = (index: number) =>
    act(async () => void document.querySelectorAll("li")[index].dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 20, clientY: 20 })))
  const lastMenuRow = () => all('[role="menuitem"]').at(-1)?.textContent?.trim()

  it("moves a finished one to the Bin without asking, and asks for a draft (Polish/21 Part 1)", async () => {
    const moveToBin = vi.fn(async () => undefined)
    const remove = vi.fn(async () => ({ deleted_ids: [] }))
    const reopenProject = vi.fn()
    await mount({ ...adapter("bin-1", loaded), moveToBin, remove, reopenProject })
    await rightClick(1)
    expect(lastMenuRow()).toBe("Move to the Bin")
    await press("Move to the Bin")
    expect(moveToBin).toHaveBeenCalledWith(["b"])
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    expect(reopenProject).not.toHaveBeenCalled()
    await rightClick(0)
    expect(lastMenuRow()).toBe("Delete")
    await press("Delete")
    expect(document.body.textContent).toContain("Delete this video?")
    expect(remove).not.toHaveBeenCalled()
  })

  it("opens another one when the open one goes to the Bin, and says why when it could not go", async () => {
    const reopenProject = vi.fn()
    const moveToBin = vi.fn(async (): Promise<void> => undefined)
    await mount({ ...adapter("bin-2", loaded), openId: "b", moveToBin, reopenProject })
    await rightClick(1)
    await press("Move to the Bin")
    expect(reopenProject).toHaveBeenCalledTimes(1)
    moveToBin.mockRejectedValueOnce(new Error("Not there any more."))
    await rightClick(1)
    await press("Move to the Bin")
    expect(showErrorToast).toHaveBeenCalledWith("Not there any more.")
    expect(reopenProject).toHaveBeenCalledTimes(1)
  })

  it("keeps finished ones and drafts apart when both are ticked, also once a filter hides a row", async () => {
    const moveToBin = vi.fn(async () => undefined)
    const drafts = vi.fn(async () => ({ count: 1, exports: 0 }))
    const list = vi.fn(async (query: { status?: string }) => {
      const items = pieces.filter((piece) => !query.status || piece.status === query.status)
      return { items, total: items.length, page: 1, total_pages: 1 }
    })
    await mount({ ...adapter("bin-3", list), moveToBin, deleteSummary: drafts })
    await press("Select videos")
    for (const box of all('[role="checkbox"]')) await act(async () => box.click())
    await press("Filter videos")
    await press("Exported")
    expect(rowNames()).toHaveLength(1)
    await act(async () => all("button").find((each) => each.textContent?.includes("2 selected"))!.click())
    const rows = all("button").map((each) => each.textContent?.trim())
    expect(rows).toContain("Move 1 video to the Bin")
    expect(rows).toContain("Delete 1 draft")
    await press("Move 1 video to the Bin")
    expect(moveToBin).toHaveBeenCalledWith(["b"])
    expect(drafts).not.toHaveBeenCalled()
  })

  it("deletes a finished one for good, after asking, where there is no Bin", async () => {
    await mount(adapter("bin-4", loaded))
    await rightClick(1)
    expect(lastMenuRow()).toBe("Delete")
    await press("Delete")
    expect(document.body.textContent).toContain("Delete this video?")
  })

  it("says in the Delete window that the count failed, tries again, and starts clean for another row (Polish/21 Part 7)", async () => {
    const deleteSummary = vi.fn(async (): Promise<{ count: number; exports: number }> => {
      throw new Error("The server is busy.")
    })
    const describeDelete = ({ count }: { count: number }) => `This deletes ${count} video.`
    const panel = { ...adapter("fail-1", loaded), deleteSummary, describeDelete, errorMessage: (error: unknown) => (error as Error).message }
    await mount(panel)
    await rightClick(0)
    await press("Delete")
    const words = () => document.querySelector('[role="dialog"]')?.textContent
    expect(words()).toContain("The server is busy.")
    expect(words()).toContain("could not be counted")
    expect(all('[role="dialog"] button').find((each) => each.textContent === "Delete video")).toHaveProperty("disabled", false)
    deleteSummary.mockResolvedValue({ count: 1, exports: 0 })
    await press("Try again")
    expect(words()).toContain("This deletes 1 video.")
    expect(words()).not.toContain("The server is busy.")
    await press("Cancel")
    deleteSummary.mockImplementation(never)
    await rightClick(1)
    await press("Delete")
    expect(words()).toContain("Counting what goes with them.")
  })

  it("says in the Move window that the projects could not be read, and tries again", async () => {
    const otherProjects = vi.fn(async (): Promise<{ id: string; name: string }[]> => {
      throw new Error("The server is busy.")
    })
    const panel = adapter("fail-2", loaded)
    await mount({ ...panel, move: { ...panel.move!, otherProjects }, errorMessage: (error) => (error as Error).message })
    await press("Select videos")
    await act(async () => all('[role="checkbox"]')[0].click())
    await act(async () => all("button").find((each) => each.textContent?.includes("1 selected"))!.click())
    await press("Move to project")
    const words = () => document.querySelector('[role="dialog"]')?.textContent
    expect(words()).toContain("The server is busy.")
    otherProjects.mockResolvedValue([{ id: "p2", name: "Six City" }])
    await press("Try again")
    expect(words()).toContain("Pick a project")
  })

  it("clears a filter that finds nothing from the list, and offers nothing to clear on an empty project (Polish/21 Part 10)", async () => {
    const list = async (query: { status?: string }) => ({ items: query.status ? [] : pieces, total: query.status ? 0 : 2, page: 1, total_pages: 1 })
    await mount(adapter("empty-1", list))
    await press("Filter videos")
    await press("Posted")
    expect(rowNames()).toEqual([])
    expect(document.body.textContent).toContain("No videos match those filters.")
    await act(async () => all("p button").find((each) => each.textContent === "Clear filters")!.click())
    expect(rowNames()).toHaveLength(2)
    await mount(adapter("empty-2", async () => ({ items: [], total: 0, page: 1, total_pages: 1 })))
    expect(document.body.textContent).toContain("No videos in this project yet.")
    expect(document.querySelector("p button")).toBeNull()
  })

  it("never shows one project's list in another project", async () => {
    await mount(adapter("project-2", loaded))
    await mount(adapter("project-3", never))

    expect(rowNames()).toEqual([])
  })
})
