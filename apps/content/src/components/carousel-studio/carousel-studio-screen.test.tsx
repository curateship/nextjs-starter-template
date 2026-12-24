// @vitest-environment jsdom

import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

const api = vi.hoisted(() => ({
  saved: [] as unknown[],
  exported: 0,
  // Set to refuse every save with this message.
  refuseWith: null as string | null,
  kept: [] as unknown[],
}))

// A desktop window by default; the phone test flips it.
const screen = vi.hoisted(() => ({ wide: true }))
vi.mock("@/lib/layout/wide-screen", () => ({ useWideScreen: () => screen.wide }))

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, ...props }: { children: React.ReactNode }) => (
    <a {...(props as Record<string, unknown>)}>{children}</a>
  ),
  useNavigate: () => vi.fn(),
  // The back button reads where the carousel was opened from, and goes there through the router's history.
  useSearch: () => ({}),
  useRouter: () => ({ history: { push: vi.fn(), subscribe: () => () => undefined } }),
  useRouterState: ({ select }: { select: (state: { location: { pathname: string } }) => unknown }) =>
    select({ location: { pathname: "/admin/video-carousels/carousel-project-1" } }),
}))
vi.mock("@/components/shell/shell-layout", () => ({
  useShellRuntime: () => ({ reportSaveStatus: () => undefined }),
  useOptionalShellRuntime: () => null,
}))
vi.mock("@/lib/api/video/carousels", () => ({
  getCarouselErrorMessage: (error: unknown) =>
    error instanceof Error ? error.message : "Carousel request failed.",
  keepRefusedCarousel: vi.fn(async (_id: string, work: unknown) => {
    api.kept.push(work)
    return { id: "copy-1", name: "Tips (unsaved edits)", carousel_project_id: "carousel-project-1" }
  }),
  saveCarousel: vi.fn(async (_id: string, value: unknown) => {
    if (api.refuseWith) throw new Error(api.refuseWith)
    api.saved.push(value)
    return { version: api.saved.length + 1 }
  }),
  exportCarousel: vi.fn(async () => {
    api.exported += 1
    return { id: "export-1", title: "Tips" }
  }),
  duplicateCarousel: vi.fn(),
  polishCarouselText: vi.fn(),
  makeVideoFromCarousel: vi.fn(),
  suggestFirstSlide: vi.fn(async () => ["One", "Two", "Three"]),
  writeCaption: vi.fn(async () => "A caption"),
  listCollectionPictures: vi.fn(async () => ({ media: [], total: 0 })),
  loadCarouselMediaCounts: vi.fn(async () => ({})),
  searchStockPhotos: vi.fn(async () => []),
  keepStockPhoto: vi.fn(),
  listCarouselVersions: vi.fn(async () => []),
  restoreCarouselVersion: vi.fn(),
  translateCarouselCopies: vi.fn(),
}))
// The Carousels tab has its own list and calls; this screen is about one carousel.
// The carousel's own cards under the Slide card read the server, which this screen test does not.
vi.mock("@/components/content-app/draft-details/carousel-draft-cards", () => ({ EditorCarouselCards: () => null }))
vi.mock("@/components/carousel-studio/carousels-panel", () => ({
  CarouselsPanel: () => <div>Carousels list</div>,
}))
vi.mock("@/lib/api/media/media", () => ({
  getMediaErrorMessage: () => "Media request failed.",
  uploadMedia: vi.fn(),
}))
vi.mock("@/lib/api/video/media", () => ({
  attachEditorMedia: vi.fn(async () => undefined),
  listVideoMedia: vi.fn(async () => ({ media: [], total: 0 })),
  listMediaCollections: vi.fn(async () => []),
}))
// Its Delete is one button here, as the right-click menu and its confirm window are the shell's.
vi.mock("@/components/shared/editor-media-context-menu", () => ({
  EditorMediaContextMenu: (props: { mediaId: string; onDeleted: (id: string) => void; children: React.ReactNode }) => (
    <div>
      {props.children}
      <button type="button" aria-label={`Delete ${props.mediaId}`} onClick={() => props.onDeleted(props.mediaId)} />
    </div>
  ),
}))
vi.mock("@/lib/api/video/music", () => ({
  loadMusicShelf: vi.fn(async () => []),
}))
vi.mock("@/lib/api/video/stickers", () => ({
  STICKER_PICKER_PAGE_SIZE: 60,
  getStickerErrorMessage: () => "Stickers request failed.",
  loadStickers: vi.fn(async () => [{ kind: "emoji", emoji: "🔥" }]),
  addSticker: vi.fn(),
  removeSticker: vi.fn(),
  listStickerPictures: vi.fn(async () => ({ media: [], total: 0 })),
}))
vi.mock("@/lib/toast/error-toast", () => ({
  showErrorToast: vi.fn(),
  dismissErrorToast: vi.fn(),
  useErrorToast: vi.fn(),
}))

import { CarouselBuilderPage } from "@/components/carousel-studio/carousel-studio"
import { TooltipProvider } from "@/components/ui/tooltip"
import { showErrorToast } from "@/lib/toast/error-toast"
import { CAROUSEL_CONFLICT_MESSAGE } from "@/lib/video/carousel-schema"
import { listVideoMedia } from "@/lib/api/video/media"
import type { CarouselDetail } from "@/lib/api/video/carousels"
import type { CarouselProjectItem } from "@/lib/api/video/carousel-projects"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

beforeAll(() => {
  // jsdom draws nothing, so the canvas's size watcher and Radix's pointer
  // calls have nothing to answer with.
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
  Element.prototype.scrollIntoView = () => undefined
  Element.prototype.hasPointerCapture = () => false
  Element.prototype.setPointerCapture = () => undefined
  Element.prototype.releasePointerCapture = () => undefined
  window.matchMedia ??= (() => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia
})

let root: Root | null = null
let host: HTMLDivElement | null = null

let consoleErrors: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  api.saved = []
  api.exported = 0
  api.refuseWith = null
  api.kept = []
  vi.mocked(showErrorToast).mockClear()
  consoleErrors = vi.spyOn(console, "error")
})

afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
  // Nothing React or the editor complained about while it was used.
  expect(consoleErrors.mock.calls).toEqual([])
  consoleErrors.mockRestore()
})

function text(id: string, words: string, y: number) {
  return {
    id,
    type: "text" as const,
    text: words,
    x: 0.1,
    y,
    width: 0.8,
    height: 0.1,
    zIndex: 10,
    fontId: "inter" as const,
    fontSize: 64,
    color: "#111827",
    align: "left" as const,
  }
}

const project: CarouselProjectItem = {
  id: "carousel-project-1",
  name: "My carousels",
  no_project: false,
  carousel_count: 1,
  slide_count: 2,
  formats: ["4:5"],
  thumbnail_url: null,
  look: {},
  caption_footer: "",
  folder_id: null,
  pinned: false,
  archived: false,
  created_at: "2099-01-01T00:00:00.000Z",
  updated_at: "2099-01-01T00:00:00.000Z",
}

const carousel: CarouselDetail = {
  id: "carousel-1",
  name: "Tips",
  format: "4:5",
  slide_count: 2,
  version: 1,
  thumbnail_url: null,
  first_slide: null,
  is_template: false,
  project_id: null,
  carousel_project_id: "carousel-project-1",
  pinned: false,
  archived: false,
  created_at: "2099-01-01T00:00:00.000Z",
  updated_at: "2099-01-01T00:00:00.000Z",
  caption: "",
  slides: [
    {
      id: "slide-1",
      title: "Hook",
      backgroundColor: "#f8fafc",
      items: [text("headline", "Get rich slowly", 0.1), text("body", "Body words", 0.4)],
    },
    {
      id: "slide-2",
      title: "Two",
      backgroundColor: "#f8fafc",
      items: [text("second", "Second slide", 0.1)],
    },
  ],
}

async function render() {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () => {
    root?.render(
      <TooltipProvider>
        <CarouselBuilderPage document={carousel} project={project} />
      </TooltipProvider>
    )
  })
}

function byLabel(label: string) {
  const found = document.querySelector<HTMLElement>(`[aria-label="${label}"]`)
  if (!found) throw new Error(`Nothing labelled "${label}"`)
  return found
}

function buttonNamed(name: string) {
  const found = [...document.querySelectorAll<HTMLButtonElement>("button")].find(
    (button) => button.textContent?.trim() === name
  )
  if (!found) throw new Error(`No button "${name}"`)
  return found
}

async function click(element: HTMLElement, init: MouseEventInit = {}) {
  await act(async () => {
    element.dispatchEvent(new MouseEvent("click", { bubbles: true, ...init }))
  })
}

async function key(keyName: string, init: KeyboardEventInit = {}) {
  await act(async () => {
    window.dispatchEvent(new KeyboardEvent("keydown", { key: keyName, bubbles: true, ...init }))
  })
}

async function typeHeadline(words: string) {
  const box = document.querySelector<HTMLTextAreaElement>("#carousel-text-headline")
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set
  await act(async () => {
    setter?.call(box, words)
    box?.dispatchEvent(new Event("input", { bubbles: true }))
  })
}

describe("the carousel editor", () => {
  it("shows one part at a time on a phone, as pills for Slide, Panels and Options", async () => {
    screen.wide = false
    try {
      await render()
      const pills = [...document.querySelectorAll('[role="tab"]')].map((tab) => tab.textContent)
      expect(pills).toEqual(expect.arrayContaining(["Slide", "Panels", "Options"]))
      // The two parts not showing stay open but cannot be reached.
      expect(document.querySelectorAll("[inert]").length).toBe(2)
    } finally {
      screen.wide = true
    }
  })

  it("makes selected words bold, and the canvas draws them with a line in their colour", async () => {
    await render()
    const content = document.querySelector<HTMLTextAreaElement>("#carousel-text-headline")
    expect(content?.value).toBe("Get rich slowly")
    await act(async () => {
      content?.focus()
      content?.setSelectionRange(4, 8)
      content?.dispatchEvent(new Event("select", { bubbles: true }))
    })
    await click(buttonNamed("Bold"))
    const span = [...document.querySelectorAll<HTMLSpanElement>("[data-carousel-artboard] span")].find(
      (element) => element.textContent === "rich"
    )
    // 4.5 out of 100 of the font size, in the letters' own colour.
    expect(span?.style.webkitTextStroke).toMatch(/px #111827$/)
    expect(buttonNamed("Bold").getAttribute("aria-pressed")).toBe("true")
  })

  it("tries a failed save again by itself, and says Not saved until one goes through", async () => {
    vi.useFakeTimers()
    try {
      await render()
      api.refuseWith = "No connection"
      await typeHeadline("First words")
      await act(async () => vi.advanceTimersByTimeAsync(1_200))
      expect(document.querySelector('[aria-label^="Not saved"]')).not.toBeNull()
      api.refuseWith = null
      await act(async () => vi.advanceTimersByTimeAsync(5_000))
      expect(api.saved).toHaveLength(1)
      expect(document.querySelector('[aria-label^="Not saved"]')).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it("keeps its work once as a new carousel when another window saved first, then takes no more edits", async () => {
    vi.useFakeTimers()
    try {
      await render()
      api.refuseWith = CAROUSEL_CONFLICT_MESSAGE
      await typeHeadline("My words")
      await act(async () => vi.advanceTimersByTimeAsync(1_200))
      expect(api.kept).toHaveLength(1)
      expect(JSON.stringify(api.kept[0])).toContain("My words")
      expect(vi.mocked(showErrorToast).mock.lastCall?.[0]).toContain('kept as "Tips (unsaved edits)"')

      await typeHeadline("More words")
      expect(document.querySelector<HTMLTextAreaElement>("#carousel-text-headline")?.value).toBe("My words")
      await act(async () => vi.advanceTimersByTimeAsync(120_000))
      expect(api.kept).toHaveLength(1)
      expect(document.querySelector('[aria-label^="Not saved"]')).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it("stops saying Not saved when the save it tried again was refused by a clash", async () => {
    vi.useFakeTimers()
    try {
      await render()
      api.refuseWith = "No connection"
      await typeHeadline("My words")
      await act(async () => vi.advanceTimersByTimeAsync(1_200))
      api.refuseWith = CAROUSEL_CONFLICT_MESSAGE
      await act(async () => vi.advanceTimersByTimeAsync(5_000))
      expect(api.kept).toHaveLength(1)
      expect(document.querySelector('[aria-label^="Not saved"]')).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it("nudges the picked layer one pixel with an arrow, ten with Shift", async () => {
    await render()
    const x = () => document.querySelector<HTMLInputElement>("#carousel-position-headline-x")
    expect(x()?.value).toBe("10")
    await key("ArrowRight", { shiftKey: true })
    await key("ArrowRight", { shiftKey: true })
    await key("ArrowRight", { shiftKey: true })
    await key("ArrowRight", { shiftKey: true })
    await key("ArrowRight", { shiftKey: true })
    await key("ArrowRight", { shiftKey: true })
    await key("ArrowRight", { shiftKey: true })
    await key("ArrowRight", { shiftKey: true })
    await key("ArrowRight", { shiftKey: true })
    await key("ArrowRight", { shiftKey: true })
    await key("ArrowRight", { shiftKey: true })
    // 110 pixels of 1080 is 10.2 out of 100, so the box reads 20.
    expect(x()?.value).toBe("20")
  })

  it("skips no picture when one is deleted before the next 30 load (Polish/20 Part 43)", async () => {
    let shelf = Array.from({ length: 35 }, (_, index) => ({
      id: `pic-${index + 1}`,
      original_name: `pic-${index + 1}.png`,
      file_type: "image",
      url: `/pic-${index + 1}.png`,
    }))
    vi.mocked(listVideoMedia).mockImplementation((async ({ page = 1 }: { page?: number }) => ({
      media: shelf.slice((page - 1) * 30, page * 30),
      total: shelf.length,
    })) as unknown as typeof listVideoMedia)
    // The foot of the list comes into view when the test says so.
    const watching = new Set<() => void>()
    class FakeObserver {
      private readonly see: () => void
      constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
        this.see = () => callback([{ isIntersecting: true }])
      }
      observe() {
        watching.add(this.see)
      }
      disconnect() {
        watching.delete(this.see)
      }
    }
    vi.stubGlobal("IntersectionObserver", FakeObserver)
    const shown = () => document.querySelectorAll('[aria-label^="Add pic-"]').length
    try {
      await render()
      await click(buttonNamed("Image"))
      expect(shown()).toBe(30)
      shelf = shelf.filter((item) => item.id !== "pic-3")
      await click(byLabel("Delete pic-3"))
      expect(shown()).toBe(29)
      for (let turn = 0; turn < 5 && watching.size; turn += 1) {
        await act(async () => [...watching].forEach((see) => see()))
      }
      expect(shown()).toBe(34)
      expect(byLabel("Add pic-31.png, or right-click to delete")).toBeTruthy()
      // Everything is on the shelf, so nothing is left waiting to ask again.
      expect(watching.size).toBe(0)
    } finally {
      vi.unstubAllGlobals()
      vi.mocked(listVideoMedia).mockImplementation((async () => ({ media: [], total: 0 })) as unknown as typeof listVideoMedia)
    }
  })

  it("lets go of the snap the moment Alt goes down mid-drag, with the pointer still", async () => {
    await render()
    const layer = [...document.querySelectorAll<HTMLElement>("[data-carousel-artboard] span")]
      .find((element) => element.textContent === "Get rich slowly")
      ?.closest<HTMLElement>("[data-carousel-artboard] > div")
    if (!layer) throw new Error("No headline on the canvas")
    const guides = () => document.querySelectorAll("[data-snap-line]").length
    const pointer = (type: string, clientX: number) =>
      act(async () => {
        layer.dispatchEvent(
          new PointerEvent(type, { bubbles: true, button: 0, pointerId: 1, clientX, clientY: 100 })
        )
      })
    await pointer("pointerdown", 100)
    // 4 pixels right: the headline is centred, so it snaps back onto the middle.
    await pointer("pointermove", 104)
    expect(layer.style.left).toBe("10%")
    expect(guides()).toBeGreaterThan(0)
    await key("Alt", { altKey: true })
    expect(layer.style.left).not.toBe("10%")
    expect(guides()).toBe(0)
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keyup", { key: "Alt", bubbles: true }))
    })
    expect(layer.style.left).toBe("10%")
    await pointer("pointerup", 104)
  })

  it("picks two layers with Shift and deletes both with one key", async () => {
    await render()
    await click(buttonNamed("Layers"))
    await click(buttonNamed("Body words"), { shiftKey: true })
    expect(document.body.textContent).toContain("2 layers picked")
    await key("Delete")
    expect(document.querySelector("#carousel-text-headline")).toBeNull()
    expect(document.body.textContent).not.toContain("Body words")
    await key("z", { metaKey: true })
    expect(document.body.textContent).toContain("Body words")
  })

  it("leaves the slide alone while a window is open over it", async () => {
    await render()
    // Any open window, such as Add a picture sticker, owns the keys.
    const window_ = document.createElement("div")
    window_.setAttribute("role", "dialog")
    window_.setAttribute("data-state", "open")
    document.body.append(window_)
    await key("Delete")
    expect(document.querySelector("#carousel-text-headline")).not.toBeNull()
    window_.remove()
    await key("Delete")
    expect(document.querySelector("#carousel-text-headline")).toBeNull()
  })

  it("hides a layer from the canvas through the Layers list", async () => {
    await render()
    await click(buttonNamed("Layers"))
    const artboard = () => document.querySelector("[data-carousel-artboard]")?.textContent ?? ""
    expect(artboard()).toContain("Body words")
    await click(byLabel("Hide Body words"))
    expect(artboard()).not.toContain("Body words")
    // The button now says what pressing it again does.
    expect(byLabel("Show Body words")).toBeTruthy()
  })

  it("puts a slide number on every slide that reads its own place", async () => {
    await render()
    await click(buttonNamed("Text"))
    await click(buttonNamed("Every slide"))
    const artboard = document.querySelector("[data-carousel-artboard]")?.textContent ?? ""
    expect(artboard).toContain("1/2")
  })

  it("previews one slide at a time and steps to the next", async () => {
    await render()
    await click(buttonNamed("Preview"))
    const place = () => document.querySelector("[data-preview-place]")?.textContent
    expect(place()).toBe("1/2")
    const next = document.querySelector<HTMLElement>(
      '[role="dialog"] [aria-label="Next slide"]'
    )
    if (!next) throw new Error("No Next slide in the preview")
    await click(next)
    expect(place()).toBe("2/2")
  })

  it("exports the PDF: saves, keeps the export, then downloads it as a PDF", async () => {
    const opened: string[] = []
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        opened.push(this.href)
      })
    await render()
    await click(buttonNamed("Export"))
    const pdfTab = [...document.querySelectorAll<HTMLElement>("[role=tab]")].find(
      (tab) => tab.textContent === "PDF for LinkedIn"
    )
    await act(async () => {
      pdfTab?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }))
      pdfTab?.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }))
    })
    await click(buttonNamed("Download PDF"))
    expect(api.exported).toBe(1)
    expect(opened[0]).toContain("/api/v1/video/exports/export-1/file?format=pdf")
    clickSpy.mockRestore()
  })
})

