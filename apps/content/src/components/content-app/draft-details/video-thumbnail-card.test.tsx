// @vitest-environment jsdom
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const navigate = vi.fn()
const showErrorToast = vi.hoisted(() => vi.fn())
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast, dismissErrorToast: vi.fn() }))
vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => navigate,
  useRouter: () => null,
}))
vi.mock("@/lib/api/video/thumbnails", () => ({
  downloadThumbnailJpeg: vi.fn(),
  getThumbnailErrorMessage: () => "failed",
}))

import { DraftPlaceProvider } from "@/components/content-app/draft-details/draft-card"
import { ThisThumbnailCard } from "@/components/content-app/draft-details/thumbnail-card"
import { CopyPlayer, ExportPlayer, ThumbnailCard } from "@/components/content-app/draft-details/video-thumbnail-card"
import type { VideoDraftDetails } from "@/lib/content-app/draft-details"
import { keptKey } from "@/lib/content-app/kept-in-browser"
import type { RenderJobSummary } from "@/server/video/render-queue"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | null = null
let host: HTMLDivElement | null = null

function draw(node: React.ReactNode, where: "content" | "editor" = "content") {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  act(() =>
    root?.render(
      <DraftPlaceProvider value={{ where, card: "panel", guest: false, showVideo: () => undefined }}>{node}</DraftPlaceProvider>
    )
  )
}

const thumbnail = {
  id: "t1",
  project_id: "p1",
  video_id: "v1",
  shape: "wide",
  background_color: "#000000",
  layers: [],
  is_main: true,
  picture_url: "/picture.jpg",
  title: null,
  check: null,
  version: 1,
  created_at: "2026-12-07T00:00:00Z",
  updated_at: "2026-12-07T00:00:00Z",
}

function details(thumbnails: unknown[]) {
  return { id: "v1", projectId: "p1", thumbnails } as unknown as VideoDraftDetails
}

function button(name: string) {
  const found = [...document.querySelectorAll("button")].find((each) => each.textContent?.includes(name))
  if (!found) throw new Error(`No button "${name}"`)
  return found
}

beforeEach(() => {
  localStorage.clear()
  navigate.mockClear()
  showErrorToast.mockClear()
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
})

describe("the Thumbnail card", () => {
  it("shows the main thumbnail with Edit, which opens it, and Download", () => {
    draw(<ThumbnailCard details={details([thumbnail])} />)
    expect(document.body.textContent).toContain("Thumbnail")
    expect(document.querySelector("img")?.getAttribute("src")).toBe("/picture.jpg")
    act(() => button("Edit").click())
    expect(navigate).toHaveBeenCalledWith({
      to: "/admin/thumbnails/$projectId",
      params: { projectId: "p1" },
      search: { thumbnail: "t1", video: "v1" },
    })
    expect(button("Download")).toBeTruthy()
  })

  it("says there is none yet and offers to make one", () => {
    draw(<ThumbnailCard details={details([])} />)
    expect(document.body.textContent).toContain("No thumbnail yet.")
    act(() => button("Make a thumbnail").click())
    expect(navigate).toHaveBeenCalledWith({
      to: "/admin/thumbnails/$projectId",
      params: { projectId: "p1" },
      search: { video: "v1" },
    })
  })
})

// Polish/18 Part 7: the card had a small outline Download and no Edit.
describe("a thumbnail's own card", () => {
  const own = { id: "t1", shape: "wide" as const, forVideo: "Rain walk", updatedAt: "2026-12-07T00:00:00Z" }
  // The card's heading is a button too: it folds the card.
  const names = () => [...document.querySelectorAll("button")].map((each) => each.textContent).filter((name) => name !== "This thumbnail")

  it("has Edit, which opens it, and Download on Content", () => {
    const onEdit = vi.fn()
    draw(<ThisThumbnailCard thumbnail={own} onEdit={onEdit} />)
    expect(names()).toEqual(["Edit", "Download"])
    act(() => button("Edit").click())
    expect(onEdit).toHaveBeenCalledTimes(1)
  })

  it("has no buttons in the Thumbnail editor, whose header has the download", () => {
    draw(<ThisThumbnailCard thumbnail={own} />, "editor")
    expect(document.body.textContent).toContain("This thumbnail")
    expect(names()).toEqual([])
  })
})

describe("the export's player", () => {
  const job = { id: "e1", has_thumbnail: false } as unknown as RenderJobSummary

  function video() {
    const found = document.querySelector("video")
    if (!found) throw new Error("No player")
    Object.defineProperty(found, "duration", { value: 60, configurable: true })
    return found
  }

  it("carries on from where it was stopped", () => {
    localStorage.setItem(keptKey("export-player-at", "guest", "e1"), "12.5")
    draw(<ExportPlayer job={job} poster={undefined} details={details([])} />)
    const player = video()
    act(() => player.dispatchEvent(new Event("loadedmetadata")))
    expect(player.currentTime).toBe(12.5)
  })

  it("keeps the moment it is paused at, and starts again once played to the end", () => {
    draw(<ExportPlayer job={job} poster={undefined} details={details([])} />)
    const player = video()
    player.currentTime = 30.04
    act(() => player.dispatchEvent(new Event("pause")))
    expect(localStorage.getItem(keptKey("export-player-at", "guest", "e1"))).toBe("30")
    act(() => player.dispatchEvent(new Event("ended")))
    expect(localStorage.getItem(keptKey("export-player-at", "guest", "e1"))).toBe("0")
  })

  it("has a Play button with the file's length until it is clicked, then the browser's own controls", async () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined)
    draw(<ExportPlayer job={{ ...job, duration_ms: 1_530_000 }} poster={undefined} details={details([])} />)
    expect(video().controls).toBe(false)
    const button = document.querySelector<HTMLButtonElement>("button[aria-label=Play]")
    expect(button?.textContent).toBe("25:30")
    await act(async () => button?.click())
    expect(play).toHaveBeenCalledTimes(1)
    expect(video().controls).toBe(true)
    expect(document.querySelector("button[aria-label=Play]")).toBeNull()
    expect(showErrorToast).not.toHaveBeenCalled()
    play.mockRestore()
  })

  it("says so when the file can't be played", async () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, "play").mockRejectedValue(new DOMException("gone", "NotSupportedError"))
    draw(<ExportPlayer job={job} poster={undefined} details={details([])} />)
    await act(async () => document.querySelector<HTMLButtonElement>("button[aria-label=Play]")?.click())
    expect(showErrorToast).toHaveBeenCalledWith("The video could not be played. Try again.")
    play.mockRestore()
  })

  it("plays and downloads the posting copy it is given", () => {
    draw(<CopyPlayer copy={{ id: "c1", fileUrl: "https://media.test/tall.mp4", coverUrl: "", durationMs: null }} details={details([])} />)
    expect(video().getAttribute("src")).toBe("https://media.test/tall.mp4")
    const download = host?.querySelector("a[download]")
    expect(download?.getAttribute("href")).toBe("https://media.test/tall.mp4")
    // Off this site it would replace the page, so it opens beside it.
    expect(download?.getAttribute("target")).toBe("_blank")
  })
})
