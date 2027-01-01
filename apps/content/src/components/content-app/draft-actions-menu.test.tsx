// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import type { ContentDraft } from "@/components/content-app/content-layout"
import { DraftCardFace } from "@/components/content-app/draft-card-face"
import { ContentKindMenu } from "@/components/content-app/content-kind-menu"
import { useDraftActions } from "@/components/content-app/draft-actions"
import { useRecordWork } from "@/components/shared/three-panel/record-actions"
import { RecordsList, useRecordsList } from "@/components/shared/three-panel/records-list"
import { TooltipProvider } from "@/components/ui/tooltip"

const calls = vi.hoisted(() => ({
  duplicateVideo: vi.fn(async () => ({ id: "copy" })),
  deleteVideos: vi.fn(async () => ({ deleted_ids: ["v1"], failed_ids: [] })),
  deleteCarousels: vi.fn(async () => undefined),
  removeThumbnails: vi.fn(async () => ({ ok: true })),
  duplicateThumbnail: vi.fn(async () => ({ id: "t-copy" })),
  open: vi.fn(),
  renameVideo: vi.fn(async () => undefined),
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

const nav = vi.hoisted(() => ({ search: vi.fn(), open: vi.fn() }))
vi.mock("@/lib/nav/list-search", async (original) => ({
  ...(await original<object>()),
  useListSearchNavigate: () => nav.search,
  useOpenRecord: () => nav.open,
}))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: vi.fn(), dismissErrorToast: vi.fn() }))
vi.mock("@/lib/api/video/project-videos", () => ({
  duplicateProjectVideo: calls.duplicateVideo,
  moveProjectVideos: vi.fn(),
  renameProjectVideo: calls.renameVideo,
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
  renameThumbnailDraft: vi.fn(),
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
  Object.assign(Element.prototype, { scrollTo: () => {}, scrollIntoView: () => {} })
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

/** The drafts as cards of the shared list, with the actions Content and the Editors lists give them. */
function Drafts({ drafts = DRAFTS, bin }: { drafts?: ContentDraft[]; bin?: boolean }) {
  const work = useRecordWork({ describeError: String, refresh: async () => undefined })
  const list = useRecordsList({ noun: { one: "item", many: "items" }, rows: drafts, openId: undefined, openFirst: false, filterKey: "", listKey: "", work, describeError: String })
  const actions = useDraftActions({
    work,
    list,
    onOpen: calls.open,
    onMakeThumbnail: calls.makeThumbnail,
    onAnotherLanguage: calls.anotherLanguage,
    bin,
  })
  const ticked = drafts.filter((draft) => list.ticked.includes(draft.id))
  return (
    <RecordsList
      name="drafts"
      list={list}
      rows={drafts}
      heading={{ icon: () => null, label: "Drafts" } as never}
      search={null}
      main={{ key: "name", label: "Name", cell: (draft) => ({ name: draft.name }) }}
      columns={[]}
      sort="name"
      direction="asc"
      onSort={() => undefined}
      actions={(draft) => actions.actionsFor(draft)}
      bulk={{ actions: [...actions.archiveThese(ticked, calls.archived), actions.deleteThese(ticked)] }}
      empty="None yet."
      grid={{ layout: "grid", onLayout: () => undefined, card: (draft) => <DraftCardFace draft={draft} /> }}
    />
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
const settle = () => act(async () => new Promise((done) => setTimeout(done, 20)))
const pressItem = async (name: string) => {
  await act(async () => ([...document.querySelectorAll('[role="menuitem"]')].find((item) => item.textContent?.trim() === name) as HTMLElement).click())
  await settle()
}
const pressButton = async (name: string | RegExp) => {
  const button = [...document.querySelectorAll("button")].find((each) => (typeof name === "string" ? each.textContent?.trim() === name : name.test(each.textContent ?? "")))
  if (!button) throw new Error(`No button ${name}`)
  await act(async () => button.click())
  await settle()
}
/** Select, then every card ticked, then the "N selected" menu open. */
async function tickAll() {
  await rightClick(card("Wide thumbnail"))
  await pressItem("Mass select")
  for (const box of document.querySelectorAll<HTMLElement>('[role="checkbox"][aria-label^="Tick"]')) {
    if (box.getAttribute("aria-checked") !== "true") await act(async () => box.click())
  }
  await pressButton(/selected/)
}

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
    await pressItem("Make a thumbnail")
    expect(calls.makeThumbnail).toHaveBeenCalledWith(expect.objectContaining({ id: "v1" }))
    await rightClick(card("Union Station"))
    await pressItem("Open in the editor")
    expect(calls.open).toHaveBeenCalledWith(expect.objectContaining({ id: "v1" }))
    await rightClick(card("Union Station"))
    await pressItem("Duplicate")
    expect(calls.duplicateVideo).toHaveBeenCalledWith("v1")
    // The copy opens in place of the one it was made from.
    expect(nav.open).toHaveBeenCalledWith("copy")
    await rightClick(card("Wide thumbnail"))
    expect(menu()).toEqual(["Mass select", "Open in the editor", "Rename", "Duplicate", "Delete"])
    await pressItem("Duplicate")
    expect(calls.duplicateThumbnail).toHaveBeenCalledWith("t1")
    await rightClick(card("Five hooks"))
    expect(menu()).toEqual(["Mass select", "Open in the editor", "Rename", "Duplicate", "Make a video", "Offer as template", "Delete"])
  })

  it("renames where it was clicked, and won't save an empty name", async () => {
    await mount()
    await rightClick(card("Union Station"))
    await pressItem("Rename")
    const box = document.querySelector<HTMLInputElement>("input[maxlength]")!
    const type = (words: string) =>
      act(async () => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(box, words)
        box.dispatchEvent(new Event("input", { bubbles: true }))
      })
    await type(" ")
    await pressButton("Rename")
    expect(document.body.textContent).toContain("Type a name first.")
    await type("Union Station at night ")
    await pressButton("Rename")
    expect(calls.renameVideo).toHaveBeenCalledWith("v1", "Union Station at night")
  })

  it("says what Trim to what's used frees before it starts", async () => {
    await mount()
    await rightClick(card("Union Station"))
    await pressItem("Trim to what's used")
    expect(calls.loadTrimPlan).toHaveBeenCalledWith("v1")
    expect(document.body.textContent).toContain("Trim this video to what's used?")
  })

  it("names the files before it archives a finished video", async () => {
    await mount()
    await rightClick(card("Union Station"))
    await pressItem("Archived")
    expect(document.body.textContent).toContain("Archive Union Station?")
    expect(document.body.textContent).toContain("station.mov")
    expect(calls.archiveVideos).not.toHaveBeenCalled()
    await pressButton(/^Archive it/)
    expect(calls.archiveVideos).toHaveBeenCalledWith(["v1"])
  })

  it("archives the ticked videos and leaves the carousels and thumbnails, then says it is done", async () => {
    await mount()
    await tickAll()
    await pressButton("Archived · 1 video")
    expect(calls.loadArchivePlans).toHaveBeenLastCalledWith(["v1"])
    expect(calls.archived).not.toHaveBeenCalled()
    await pressButton(/^Archive it/)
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

  it("asks once about the ticked drafts, and bins the exported video beside them", async () => {
    await mount()
    await tickAll()
    calls.binThings.mockClear()
    await pressButton("Delete 2 drafts")
    expect(document.body.textContent).toContain("This deletes 1 carousel and 1 thumbnail and their history.")
    // Union Station is exported: it goes to the Bin for 30 days (Tyler, 16 Dec 2026: "Bin for 30 days").
    expect(document.body.textContent).toContain("The other 1 goes to the Bin for 30 days.")
    expect(calls.binThings).not.toHaveBeenCalled()
    await pressButton("Delete drafts")
    expect(calls.binThings).toHaveBeenCalledWith([{ kind: "video", id: "v1" }])
    expect(calls.deleteVideos).not.toHaveBeenCalled()
    expect(calls.deleteCarousels).toHaveBeenCalledWith(["c1"])
    expect(calls.removeThumbnails).toHaveBeenCalledWith(["t1"])
  })

  it("sends a finished video to the Bin without asking", async () => {
    await mount()
    calls.binThings.mockClear()
    await rightClick(card("Union Station"))
    await pressItem("Move to the Bin")
    expect(calls.binThings).toHaveBeenCalledWith([{ kind: "video", id: "v1" }])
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
    await pressButton("Delete video")
    expect(calls.deleteVideos).toHaveBeenCalledWith(["v1"])
  })
})

describe("a video draft's card on Content", () => {
  it("shows the thumbnail made for it in place of its first clip's image", async () => {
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
    expect(menu()).toEqual(["All content", "Videos", "Shorts", "Carousels", "Images"])
    await act(async () => ([...document.querySelectorAll('[role="menuitem"]')].find((item) => item.textContent?.trim() === "Shorts") as HTMLElement).click())
    expect(onPick).toHaveBeenCalledWith("short")
  })
})
