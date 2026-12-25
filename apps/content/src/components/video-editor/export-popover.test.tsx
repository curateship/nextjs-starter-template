// @vitest-environment jsdom

import { act, type ComponentProps } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const { startExport, stopExport } = vi.hoisted(() => ({
  startExport: vi.fn(async () => []),
  stopExport: vi.fn(async () => undefined),
}))
vi.mock("@/lib/api/video/exports", () => ({
  startExport,
  cancelExports: vi.fn(async () => []),
  stopExport,
  getExportErrorMessage: () => "The export could not be made.",
}))
vi.mock("@/lib/toast/error-toast", () => ({
  showErrorToast: vi.fn(),
  dismissErrorToast: vi.fn(),
}))

import { showErrorToast } from "@/lib/toast/error-toast"
import { ExportPopover } from "@/components/video-editor/export-popover"
import type { RenderJobSummary } from "@/lib/api/video/exports"
import type { AspectRatio } from "@/lib/video/timeline-schema"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

let root: Root | null = null
let host: HTMLDivElement | null = null

beforeEach(() => {
  startExport.mockClear()
  localStorage.clear()
})

afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
})

function job(aspect: AspectRatio, status: RenderJobSummary["status"] = "ready"): RenderJobSummary {
  return {
    id: `job-${aspect}-${status}`,
    kind: "video",
    project_id: "project",
    project_name: "Project",
    video_id: "video",
    video_name: "Video",
    language: null,
    original_video_id: null,
    original_video_name: null,
    carousel_id: null,
    carousel_name: null,
    slide_count: null,
    status,
    quality: "high",
    aspect,
    frame_rate: 30,
    error_message: null,
    queue_position: null,
    title: "Project",
    description: null,
    file_size: 1000,
    duration_ms: 10_000,
    width: 1080,
    height: 1920,
    has_thumbnail: false,
    created_at: "2026-09-24T00:00:00.000Z",
    started_at: "2026-09-24T00:00:10.000Z",
    progress: null,
    finished_at: "2026-09-24T00:01:00.000Z",
    ai_parts: null,
    ai_hand_edited: true,
    range: null,
  }
}

function open(
  jobs: RenderJobSummary[],
  projectMs = 10_000,
  extra: Partial<ComponentProps<typeof ExportPopover>> = {}
) {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  act(() =>
    root!.render(
      <ExportPopover
        open
        onOpenChange={() => undefined}
        videoId="video"
        videoName="Video"
        projectAspect="9:16"
        projectMs={projectMs}
        frameRate={30}
        jobs={jobs}
        onJobsChange={() => undefined}
        {...extra}
      >
        <button type="button">Opens it</button>
      </ExportPopover>
    )
  )
}

function exportButton() {
  return [...document.body.querySelectorAll("button")].find((button) =>
    /^(Re-export|Export)/.test(button.textContent ?? "")
  )!
}

function radio(name: string) {
  return [...document.body.querySelectorAll('[role="radio"]')].find((item) =>
    item.textContent?.startsWith(name)
  ) as HTMLButtonElement
}

function click(element: Element) {
  act(() => (element as HTMLElement).click())
}

describe("the frame rate", () => {
  it("has no choice in the window, and the video's rate goes with the export", async () => {
    open([], 10_000, { frameRate: 60 })
    expect(radio("60 frames a second")).toBeUndefined()
    await act(async () => exportButton().click())
    expect(startExport).toHaveBeenCalledWith(
      "video",
      ["9:16"],
      "high",
      60,
      true,
      "Video",
      true
    )
  })

  it("has no time estimate at 60, which has not been timed", () => {
    open([], 10 * 60_000)
    expect(document.body.textContent).toContain("Making it takes about")
    act(() => root!.unmount())
    host!.remove()
    open([], 10 * 60_000, { frameRate: 60 })
    expect(document.body.textContent).not.toContain("Making it takes")
  })
})

describe("the last edit", () => {
  it("is saved before the export starts", async () => {
    const order: string[] = []
    startExport.mockImplementationOnce(async () => {
      order.push("export")
      return []
    })
    open([], 10_000, {
      beforeStart: async () => {
        await Promise.resolve()
        order.push("save")
        return null
      },
    })
    await act(async () => exportButton().click())
    expect(order).toEqual(["save", "export"])
  })

  it("stops the export and says so when it cannot be saved", async () => {
    open([], 10_000, { beforeStart: async () => "Not saved." })
    await act(async () => exportButton().click())
    expect(startExport).not.toHaveBeenCalled()
    expect(showErrorToast).toHaveBeenCalledWith("Not saved.")
  })
})

describe("the file size", () => {
  const clip = {
    id: "clip",
    kind: "video" as const,
    name: "Clip",
    startMs: 0,
    durationMs: 10_000,
    trimStartMs: 0,
    mediaId: "media",
  }
  const tracks = [{ id: "lane", muted: false, clips: [clip] }]

  it("ends each quality row with a size from the clips' smooth copies", () => {
    open([], 10_000, {
      tracks,
      footageSizes: new Map([["media", { bytesPerSecond: 1_000_000 }]]),
    })
    // 1 MB a second of busy smooth copy for 10 seconds, at 5.8, 1.45 and 0.33 times.
    expect(radio("Best").textContent).toContain("Full size, for posting · about 55 MB")
    expect(radio("Good").textContent).toContain("· about 14 MB")
    expect(radio("Small").textContent).toContain("· about 3 MB")
  })

  it("shows no size while a clip's smooth copy is being made", () => {
    open([], 10_000, {
      tracks,
      footageSizes: new Map([["media", { bytesPerSecond: null }]]),
    })
    expect(radio("Best").textContent).not.toContain("about")
  })

  it("goes by this video's last export in that shape and quality", () => {
    open([{ ...job("9:16"), file_size: 50 * 1024 ** 2 }], 10_000, {
      tracks,
      footageSizes: new Map([["media", { bytesPerSecond: null }]]),
    })
    expect(radio("Best").textContent).toContain("about 50 MB")
    expect(radio("Good").textContent).not.toContain("about")
  })
})

describe("the 4K row", () => {
  it("shows only when a clip was filmed in 4K, above Best", () => {
    open([])
    expect(radio("4K")).toBeUndefined()
    act(() => root!.unmount())
    host!.remove()
    open([], 10_000, { offer4k: true })
    const rows = [...document.body.querySelectorAll('[role="radio"]')].map((item) => item.textContent ?? "")
    expect(rows[0]).toMatch(/^4K/)
    expect(rows[1]).toMatch(/^Best/)
  })

  it("starts on 4K, and a pick of Best for the video stays", async () => {
    open([], 10_000, { offer4k: true })
    expect(radio("4K").getAttribute("aria-checked")).toBe("true")
    click(radio("Best"))
    act(() => root!.unmount())
    host!.remove()
    open([], 10_000, { offer4k: true })
    expect(radio("Best").getAttribute("aria-checked")).toBe("true")
  })

  it("starts on Best when no clip was filmed in 4K", async () => {
    open([])
    expect(radio("Best").getAttribute("aria-checked")).toBe("true")
    await act(async () => exportButton().click())
    expect(startExport).toHaveBeenLastCalledWith("video", ["9:16"], "high", 30, true, "Video", true)
  })

  it("opens on 4K once the footage has been read", () => {
    open([])
    act(() => root!.unmount())
    host!.remove()
    open([], 10_000, { offer4k: true })
    expect(radio("4K").getAttribute("aria-checked")).toBe("true")
  })

  it("sends a 4K export when picked, with no time estimate, which has not been timed", async () => {
    open([], 10 * 60_000, { offer4k: true })
    click(radio("4K"))
    expect(document.body.textContent).not.toContain("Making it takes")
    await act(async () => exportButton().click())
    expect(startExport).toHaveBeenCalledWith("video", ["9:16"], "4k", 30, true, "Video", true)
  })

  it("goes back to Best when the 4K footage leaves the timeline", async () => {
    open([], 10_000, { offer4k: true })
    click(radio("4K"))
    act(() =>
      root!.render(
        <ExportPopover
          open
          onOpenChange={() => undefined}
          videoId="video"
          videoName="Video"
          projectAspect="9:16"
          projectMs={10_000}
          frameRate={30}
          jobs={[]}
          onJobsChange={() => undefined}
        >
          <button type="button">Opens it</button>
        </ExportPopover>
      )
    )
    expect(radio("Best").getAttribute("aria-checked")).toBe("true")
    await act(async () => exportButton().click())
    expect(startExport).toHaveBeenLastCalledWith("video", ["9:16"], "high", 30, true, "Video", true)
  })
})

describe("where an export's card sits (Polish/21 Part 4)", () => {
  const show = (jobs: RenderJobSummary[], isOpen = true) =>
    act(() =>
      root!.render(
        <ExportPopover open={isOpen} onOpenChange={() => undefined} videoId="video" videoName="Video" projectAspect="9:16" projectMs={10_000} frameRate={30} jobs={jobs} onJobsChange={() => undefined} checks={<p>A warning</p>}>
          <button type="button">Opens it</button>
        </ExportPopover>
      )
    )
  const order = (...words: string[]) => words.map((each) => document.body.textContent!.indexOf(each))
  const inOrder = (places: number[]) => places.every((place, i) => place >= 0 && (i === 0 || place > places[i - 1]))

  it("is under the warnings and above the choices while it runs, and stays there when it ends", () => {
    const running = job("9:16", "running")
    open([running, job("1:1")], 10_000, { checks: <p>A warning</p> })
    expect(inOrder(order("A warning", "This export", "What to call it", "The latest in each shape"))).toBe(true)
    show([{ ...running, status: "ready" }, job("1:1")])
    expect(inOrder(order("A warning", "This export", "Download the 9:16 file", "What to call it", "Download the 1:1 file"))).toBe(true)
    // Opened again, a finished one is back under the choices.
    show([{ ...running, status: "ready" }, job("1:1")], false)
    show([{ ...running, status: "ready" }, job("1:1")])
    expect(inOrder(order("What to call it", "Download the 9:16 file"))).toBe(true)
  })

  it("moves up when it starts while the window is open", () => {
    open([job("9:16")])
    expect(inOrder(order("What to call it", "This export"))).toBe(true)
    show([job("9:16", "queued")])
    expect(inOrder(order("This export", "What to call it"))).toBe(true)
  })
})

describe("an export being made", () => {
  // The time it has run joins the card once the window's clock ticks; the
  // wording of each step is in export-status.test.ts.
  const running = {
    ...job("9:16", "running"),
    started_at: new Date(Date.now() - 197_000).toISOString(),
    progress: { stage: "picture" as const, done_ms: 760_000, of_ms: 1_857_000 },
  }

  it("is a card with how much of the film is exported, a bar, and the step after it", () => {
    open([running])
    expect(document.body.textContent).toContain("12:40 of 30:57 exported")
    expect(document.body.textContent).toContain("9:16 · 30:57 runtime")
    const bar = document.querySelector('[role="progressbar"]')!
    expect(bar.getAttribute("aria-valuenow")).toBe("41")
    act(() => root!.unmount())
    host!.remove()

    open([{ ...running, progress: { stage: "saving", done_ms: 1_857_000, of_ms: 1_857_000 } }])
    expect(document.body.textContent).toContain("Saving the file")
    expect(document.body.textContent).not.toContain("of 30:57 exported")
  })

  it("stops one export from its own card, with no second Stop at the foot", async () => {
    open([running])
    // The card holds one Stop for a narrow width and one for a wide; the
    // width shows one of them.
    const stops = [...document.querySelectorAll("button")].filter((button) => /Stop/.test(button.textContent ?? ""))
    expect(stops.map((button) => button.textContent)).toEqual(["Stop", "Stop export"])
    await act(async () => stops[1].click())
    expect(vi.mocked(stopExport)).toHaveBeenCalledWith(running.id)
  })

  it("stops several at once from the foot", () => {
    open([running, { ...job("16:9", "queued") }])
    const labels = [...document.querySelectorAll("button")].map((button) => button.textContent)
    expect(labels).toContain("Stop all 2 exports")
    expect(labels.filter((label) => label === "Stop export")).toHaveLength(2)
  })
})

describe("the export button", () => {
  it("says Export for a shape never exported", () => {
    open([])
    expect(exportButton().textContent).toBe("Export")
  })

  it("says Re-export once the ticked shape has an export", () => {
    open([job("9:16")])
    expect(exportButton().textContent).toBe("Re-export")
  })

  it("says Export while the shape's every try failed or was stopped", () => {
    open([job("9:16", "error"), job("9:16", "cancelled")])
    expect(exportButton().textContent).toBe("Export")
  })

  it("says Re-export once one try of the shape finished, whatever failed beside it", () => {
    open([job("9:16", "error"), job("9:16")])
    expect(exportButton().textContent).toBe("Re-export")
  })

  it("says Export while any ticked shape is new", () => {
    open([job("9:16")])
    click(document.getElementById("export-shape-1x1")!)
    expect(exportButton().textContent).toBe("Export 2 shapes")
  })

  it("says Re-export for several shapes all exported before", () => {
    open([job("9:16"), job("1:1")])
    click(document.getElementById("export-shape-1x1")!)
    expect(exportButton().textContent).toBe("Re-export 2 shapes")
  })

  it("says Export with nothing ticked", () => {
    open([job("9:16")])
    click(document.getElementById("export-shape-9x16")!)
    expect(exportButton().textContent).toBe("Export")
  })
})

describe("no part of the project", () => {
  it("has no start and end to type, and always sends the whole project", async () => {
    open([], 45 * 60_000)
    expect(document.getElementById("export-part-start")).toBeNull()
    expect(document.body.textContent).not.toContain("Which part")
    await act(async () => exportButton().click())
    // The video, shapes, quality, rate, sound, name and intro: no part between.
    expect(vi.mocked(startExport).mock.lastCall).toHaveLength(7)
  })
})
