// @vitest-environment jsdom

import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import type { ContentDraft } from "@/components/content-app/content-layout"
import { DraftCard } from "@/components/content-app/draft-grid-card"
import { EnterCardsOnDoubleClick } from "@/components/content-app/enter-on-double-click"
import { ContentKindMenu } from "@/components/content-app/content-kind-menu"
import { useDraftActions } from "@/components/content-app/draft-actions"
import { SideTogglesProvider } from "@/components/shared/three-panels"
import { TooltipProvider } from "@/components/ui/tooltip"

const calls = vi.hoisted(() => ({
  duplicateVideo: vi.fn(async () => ({ id: "copy" })),
  deleteVideos: vi.fn(async () => ({ deleted_ids: ["v1"], failed_ids: [] })),
  deleteCarousels: vi.fn(async () => undefined),
  removeThumbnails: vi.fn(async () => ({ ok: true })),
  duplicateThumbnail: vi.fn(async () => ({ id: "t-copy" })),
  open: vi.fn(),
  makeThumbnail: vi.fn(),
  anotherLanguage: vi.fn(),
  loadTrimPlan: vi.fn(async () => ({ running: false, freedBytes: 50_000_000, files: [{ skipped: false }] })),
  binThings: vi.fn(async () => undefined),
  loadArchivePlans: vi.fn(async () => [{
    videoId: "v1", name: "Union Station", refused: null, exports: 1, exportBytes: 1_000_000_000, links: 0, finishing: false,
    files: [{ mediaId: "m1", name: "station.mov", sizeBytes: 20_000_000_000, skipped: null, ai: false }],
  }]),
  archiveVideos: vi.fn(async () => ({ ok: true })),
  archived: vi.fn(),
  undoArchivedVideo: vi.fn(async () => ({ ok: true })),
}))

vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: vi.fn(), dismissErrorToast: vi.fn() }))
vi.mock("@/lib/api/video/project-videos", () => ({
  duplicateProjectVideo: calls.duplicateVideo,
  deleteProjectVideos: calls.deleteVideos,
  loadVideoDeleteSummary: async (ids: string[]) => ({ videos: ids.length, exports: 0 }),
}))
vi.mock("@/lib/api/video/carousels", () => ({
  deleteCarousels: calls.deleteCarousels,
  duplicateCarousel: vi.fn(),
  getCarouselErrorMessage: String,
  loadCarouselDeleteSummary: async (ids: string[]) => ({ carousels: ids.length, exports: 0 }),
  makeVideoFromCarousel: vi.fn(),
  markCarouselTemplate: vi.fn(),
  renameCarousel: vi.fn(),
}))
vi.mock("@/lib/api/video/thumbnails", () => ({
  removeThumbnails: calls.removeThumbnails,
  duplicateThumbnailDraft: calls.duplicateThumbnail,
  getThumbnailErrorMessage: String,
}))
vi.mock("@/lib/api/video/trim-to-used", () => ({ loadTrimPlan: calls.loadTrimPlan, startTrimToUsed: vi.fn(), getTrimErrorMessage: String }))
vi.mock("@/lib/api/video/projects", () => ({ getProjectErrorMessage: String }))
vi.mock("@/lib/api/archive/items", () => ({ binThings: calls.binThings, getArchiveErrorMessage: String }))
vi.mock("@/lib/api/video/archived-videos", () => ({
  loadArchivePlans: calls.loadArchivePlans,
  archiveVideos: calls.archiveVideos,
  undoArchivedVideo: calls.undoArchivedVideo,
  getArchivedErrorMessage: String,
}))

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
  document.body.innerHTML = ""
})

const at = "2026-12-05T10:00:00.000Z"
const ARCHIVED: Extract<ContentDraft, { kind: "video" }> = {
  kind: "video", id: "v9", name: "Old bridge", status: "archived", archivedFiles: { goAt: "2026-12-20T10:00:00.000Z", unfinished: false },
  durationMs: 60_000, updatedAt: at, thumbnailUrl: null, thumbnail: null, fromRun: null, aspect: "16:9",
}
const DRAFTS: ContentDraft[] = [
  { kind: "video", id: "v1", name: "Union Station", status: "exported", archivedFiles: null, durationMs: 1_212_000, updatedAt: at, thumbnailUrl: "/first-clip.jpg", thumbnail: { pictureUrl: "/made-thumbnail.jpg", design: { layers: [] } as never }, fromRun: null, aspect: "9:16" },
  { kind: "carousel", id: "c1", name: "Five hooks", status: "draft", slides: 5, updatedAt: at, thumbnailUrl: null, isTemplate: false, cover: null, format: "portrait" as never },
  { kind: "thumbnail", id: "t1", name: "Wide thumbnail", status: "draft", updatedAt: at, thumbnailUrl: null, shape: "wide", forVideo: null, design: { layers: [] } as never },
]

/** The Content tab's draft cards and their right-click menus, as `archive-items-panel.tsx` draws them. */
function Drafts({ drafts = DRAFTS, bin }: { drafts?: ContentDraft[]; bin?: boolean }) {
  const [selecting, setSelecting] = React.useState(false)
  const actions = useDraftActions({
    massSelect: { on: selecting, onToggle: () => setSelecting(!selecting) },
    onChanged: () => undefined,
    onOpen: calls.open,
    onMakeThumbnail: calls.makeThumbnail,
    onAnotherLanguage: calls.anotherLanguage,
    bin,
  })
  return (
    <>
      {drafts.map((draft) => (
        <DraftCard
          key={draft.id}
          draft={draft}
          onOpen={() => undefined}
          tick={selecting ? { ticked: false, onToggle: () => undefined } : null}
          onRightClick={(x, y) => actions.openMenu(draft, x, y)}
        />
      ))}
      <button type="button" onClick={() => actions.askToDelete(DRAFTS)}>
        Delete all three
      </button>
      <button type="button" onClick={() => actions.askToArchive(DRAFTS, calls.archived)}>
        Archive all three
      </button>
      {actions.elements}
    </>
  )
}

async function mount(drafts?: ContentDraft[], bin?: boolean) {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () =>
    root?.render(
      <TooltipProvider>
        <Drafts drafts={drafts} bin={bin} />
      </TooltipProvider>
    )
  )
}

const card = (name: string) => [...document.querySelectorAll("button")].find((button) => button.textContent?.includes(name))!.parentElement!
async function rightClick(element: Element) {
  await act(async () => {
    element.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 40, clientY: 40 }))
  })
}
const menu = () => [...document.querySelectorAll('[role="menuitem"]')].map((item) => item.textContent?.trim())

const pressItem = (name: string) =>
  act(async () => ([...document.querySelectorAll('[role="menuitem"]')].find((item) => item.textContent?.trim() === name) as HTMLElement).click())

describe("a draft's right-click on a project's Content (Misc 4)", () => {
  it("gives every kind the same core, Open in the editor, Rename and Duplicate, then its own extras before Delete", async () => {
    // Tyler, 16 Dec 2026: "It should all have the same functions", then "Same core + extras".
    await mount()
    await rightClick(card("Union Station"))
    expect(menu()).toEqual([
      "Mass select",
      "Open in the editor",
      "Rename",
      "Duplicate",
      "Make a thumbnail",
      "Another language",
      "Trim to what's used",
      "Archived",
      "Move to the Bin",
    ])
    await act(async () => ([...document.querySelectorAll('[role="menuitem"]')].find((item) => item.textContent?.includes("Make a thumbnail")) as HTMLElement).click())
    expect(calls.makeThumbnail).toHaveBeenCalledWith(expect.objectContaining({ id: "v1" }))
    await rightClick(card("Union Station"))
    await act(async () => ([...document.querySelectorAll('[role="menuitem"]')].find((item) => item.textContent?.includes("Trim to what's used")) as HTMLElement).click())
    expect(calls.loadTrimPlan).toHaveBeenCalledWith("v1")
    expect(document.body.textContent).toContain("Trim this video to what's used?")
    await act(async () => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })))
    await rightClick(card("Union Station"))
    await act(async () => ([...document.querySelectorAll('[role="menuitem"]')].find((item) => item.textContent?.includes("Open in the editor")) as HTMLElement).click())
    expect(calls.open).toHaveBeenCalledWith(expect.objectContaining({ id: "v1" }))
    await rightClick(card("Union Station"))
    await act(async () => ([...document.querySelectorAll('[role="menuitem"]')].find((item) => item.textContent?.includes("Duplicate")) as HTMLElement).click())
    expect(calls.duplicateVideo).toHaveBeenCalledWith("v1")

    await rightClick(card("Wide thumbnail"))
    expect(menu()).toEqual(["Mass select", "Open in the editor", "Rename", "Duplicate", "Delete"])
    await act(async () => ([...document.querySelectorAll('[role="menuitem"]')].find((item) => item.textContent?.includes("Duplicate")) as HTMLElement).click())
    expect(calls.duplicateThumbnail).toHaveBeenCalledWith("t1")
    await rightClick(card("Wide thumbnail"))
    await rightClick(card("Five hooks"))
    expect(menu()).toEqual(["Mass select", "Open in the editor", "Rename", "Duplicate", "Make a video", "Offer as template", "Delete"])
  })

  it("asks in a window that names the files before it archives a finished video", async () => {
    await mount()
    await rightClick(card("Union Station"))
    await pressItem("Archived")
    expect(document.body.textContent).toContain("Archive Union Station?")
    expect(document.body.textContent).toContain("station.mov")
    expect(calls.archiveVideos).not.toHaveBeenCalled()
    const confirm = [...document.querySelectorAll("button")].find((button) => button.textContent?.startsWith("Archive it")) as HTMLElement
    await act(async () => confirm.click())
    expect(calls.archiveVideos).toHaveBeenCalledWith(["v1"])
  })

  it("archives the ticked videos and leaves the carousels and thumbnails, then drops the ticks", async () => {
    await mount()
    await act(async () => ([...document.querySelectorAll("button")].find((button) => button.textContent === "Archive all three") as HTMLElement).click())
    expect(calls.loadArchivePlans).toHaveBeenLastCalledWith(["v1"])
    expect(calls.archived).not.toHaveBeenCalled()
    const confirm = [...document.querySelectorAll("button")].find((button) => button.textContent?.startsWith("Archive it")) as HTMLElement
    await act(async () => confirm.click())
    expect(calls.archived).toHaveBeenCalledTimes(1)
  })

  it("offers an Archived video only what needs no files: Undo inside its day, then nothing in its place", async () => {
    await mount([ARCHIVED, { ...ARCHIVED, id: "v10", name: "Gone walk", archivedFiles: { goAt: null, unfinished: false } }, { ...ARCHIVED, id: "v11", name: "Stuck walk", archivedFiles: { goAt: null, unfinished: true } }])
    await rightClick(card("Gone walk"))
    expect(menu()).toEqual(["Mass select", "Rename", "Make a thumbnail", "Move to the Bin"])
    await rightClick(card("Stuck walk"))
    expect(menu()).toEqual(["Mass select", "Rename", "Make a thumbnail", "Delete the rest of its files", "Move to the Bin"])
    await rightClick(card("Old bridge"))
    expect(menu()).toEqual(["Mass select", "Rename", "Make a thumbnail", "Undo Archived", "Move to the Bin"])
    await pressItem("Undo Archived")
    expect(calls.undoArchivedVideo).toHaveBeenCalledWith("v9")
  })

  it("ticks every kind once Mass select is pressed", async () => {
    await mount()
    await rightClick(card("Wide thumbnail"))
    await act(async () => ([...document.querySelectorAll('[role="menuitem"]')].find((item) => item.textContent?.includes("Mass select")) as HTMLElement).click())
    expect(document.querySelectorAll('[role="checkbox"]')).toHaveLength(3)
  })

  it("bins an exported video at once, and asks once to delete the drafts with it", async () => {
    await mount()
    await act(async () => ([...document.querySelectorAll("button")].find((button) => button.textContent === "Delete all three") as HTMLElement).click())
    // Union Station is exported: it goes to the Bin for 30 days, unasked (Tyler, 16 Dec 2026: "Bin for 30 days").
    expect(calls.binThings).toHaveBeenCalledWith([{ kind: "video", id: "v1" }])
    expect(document.body.textContent).toContain("Delete 2 drafts?")
    expect(document.body.textContent).toContain("This deletes 1 carousel and 1 thumbnail and their history.")
    const confirm = [...document.querySelectorAll('[role="alertdialog"] button, [role="dialog"] button')].find((button) => button.textContent === "Delete") as HTMLElement
    await act(async () => confirm.click())
    expect(calls.deleteVideos).not.toHaveBeenCalled()
    expect(calls.deleteCarousels).toHaveBeenCalledWith(["c1"])
    expect(calls.removeThumbnails).toHaveBeenCalledWith(["t1"])
  })
})

describe("in No project, which has no page to show a Bin", () => {
  it("asks before it deletes a finished video, and deletes it for good", async () => {
    calls.binThings.mockClear()
    calls.deleteVideos.mockClear()
    await mount([DRAFTS[0]], false)
    await rightClick(card("Union Station"))
    await pressItem("Delete")
    expect(calls.binThings).not.toHaveBeenCalled()
    expect(document.body.textContent).toContain("Delete Union Station?")
    expect(calls.deleteVideos).not.toHaveBeenCalled()
    const confirm = [...document.querySelectorAll('[role="alertdialog"] button, [role="dialog"] button')].find((button) => button.textContent === "Delete") as HTMLElement
    await act(async () => confirm.click())
    expect(calls.deleteVideos).toHaveBeenCalledWith(["v1"])
  })
})

describe("a video draft's card on Content", () => {
  it("shows the thumbnail made for it in place of its first clip's picture", async () => {
    await mount()
    const pictures = [...card("Union Station").querySelectorAll("img")].map((img) => img.getAttribute("src"))
    expect(pictures).toContain("/made-thumbnail.jpg")
    expect(pictures).not.toContain("/first-clip.jpg")
  })
})

describe("Content's What kind dropdown", () => {
  it("has Shorts between Videos and Carousels", async () => {
    const onPick = vi.fn()
    host = document.createElement("div")
    document.body.append(host)
    root = createRoot(host)
    await act(async () =>
      root?.render(
        <TooltipProvider>
          <ContentKindMenu value="all" onPick={onPick} />
        </TooltipProvider>
      )
    )
    await act(async () => {
      host?.querySelector("button")?.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, cancelable: true, button: 0 }))
    })
    expect(menu()).toEqual(["All content", "Videos", "Shorts", "Carousels", "Pictures"])
    await act(async () => ([...document.querySelectorAll('[role="menuitem"]')].find((item) => item.textContent?.trim() === "Shorts") as HTMLElement).click())
    expect(onPick).toHaveBeenCalledWith("short")
  })
})

describe("a draft card's clicks", () => {
  /** One card with a pick that sticks, as the Content tab draws it. */
  function OneCard({ onPick, onEnter }: { onPick: () => void; onEnter: () => void }) {
    const [open, setOpen] = React.useState(false)
    return (
      <DraftCard
        draft={DRAFTS[0]}
        open={open}
        onOpen={() => {
          onPick()
          setOpen(true)
        }}
        onEnter={onEnter}
      />
    )
  }
  const press = (detail: number) =>
    act(async () => document.querySelector("button[aria-pressed]")!.dispatchEvent(new MouseEvent("click", { bubbles: true, detail })))
  const doubleClick = () => act(async () => document.querySelector("button[aria-pressed]")!.dispatchEvent(new MouseEvent("dblclick", { bubbles: true })))
  const mount = async (onPick: () => void, onEnter: () => void, rightCollapsed = false) => {
    host = document.createElement("div")
    document.body.append(host)
    root = createRoot(host)
    await act(async () =>
      root!.render(
        <SideTogglesProvider value={{ left: () => {}, right: () => {}, leftCollapsed: false, rightCollapsed }}>
          <EnterCardsOnDoubleClick>
            <OneCard onPick={onPick} onEnter={onEnter} />
          </EnterCardsOnDoubleClick>
        </SideTogglesProvider>
      )
    )
  }

  it("picks on the first click and opens the editor on a click once picked", async () => {
    const onPick = vi.fn()
    const onEnter = vi.fn()
    await mount(onPick, onEnter)
    await press(1)
    expect(onPick).toHaveBeenCalledTimes(1)
    expect(onEnter).not.toHaveBeenCalled()
    await press(1)
    expect(onEnter).toHaveBeenCalledTimes(1)
    expect(onPick).toHaveBeenCalledTimes(1)
  })

  it("shows the picked card first while the right panel is shut, and a double click still goes in (Tyler, 27 Dec 2026)", async () => {
    const onEnter = vi.fn()
    await mount(vi.fn(), onEnter, true)
    await press(1)
    await press(1)
    expect(onEnter).not.toHaveBeenCalled()
    await press(1)
    await press(2)
    await doubleClick()
    expect(onEnter).toHaveBeenCalledTimes(1)
  })

  it("goes into the card first clicked when the panel slides another one under the mouse", async () => {
    const entered: string[] = []
    const picked: string[] = []
    host = document.createElement("div")
    document.body.append(host)
    root = createRoot(host)
    await act(async () =>
      root!.render(
        <SideTogglesProvider value={{ left: () => {}, right: () => {}, leftCollapsed: false, rightCollapsed: true }}>
          <EnterCardsOnDoubleClick>
            {["first", "second"].map((id) => (
              <DraftCard key={id} draft={{ ...DRAFTS[0], id }} open={false} onOpen={() => picked.push(id)} onEnter={() => entered.push(id)} />
            ))}
          </EnterCardsOnDoubleClick>
        </SideTogglesProvider>
      )
    )
    const [first, second] = document.querySelectorAll("button[aria-pressed]")
    const send = (target: Element, type: string, detail: number) => act(async () => target.dispatchEvent(new MouseEvent(type, { bubbles: true, detail })))
    await send(first, "click", 1)
    await send(second, "click", 2)
    await send(second, "dblclick", 2)
    expect(entered).toEqual(["first"])
    expect(picked).toEqual(["first"])
  })

  it("opens once on a double click, picked or not", async () => {
    const onPick = vi.fn()
    const onEnter = vi.fn()
    await mount(onPick, onEnter)
    // Not picked: the first click picks, the double click goes in.
    await press(1)
    await press(2)
    await doubleClick()
    expect(onEnter).toHaveBeenCalledTimes(1)
    // Picked: the first click goes in, and the double click does not again.
    await press(1)
    await press(2)
    await doubleClick()
    expect(onEnter).toHaveBeenCalledTimes(2)
  })
})
