// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, describe, expect, it } from "vitest"

import { RunningExportCard } from "@/components/video-editor/running-export-card"
import type { RenderJobSummary } from "@/lib/api/video/exports"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

let root: Root | null = null
afterEach(() => {
  act(() => root?.unmount())
  root = null
  document.body.innerHTML = ""
})

const job: Pick<RenderJobSummary, "id" | "status" | "error_message" | "queue_position" | "started_at" | "progress" | "aspect"> = {
  id: "job-1",
  status: "running",
  error_message: null,
  queue_position: null,
  started_at: new Date().toISOString(),
  progress: null,
  aspect: "16:9",
}

function mount(picture: string | null) {
  const host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  act(() => root!.render(<RunningExportCard job={job} name="Young street walk" picture={picture} onStop={() => undefined} />))
}

// Polish/10 Part 2: a running export shows the video's main thumbnail, as it has no cover yet.
describe("RunningExportCard's picture", () => {
  it("shows the video's main thumbnail, with Stop still on it", () => {
    mount("https://example.com/thumb.jpg")
    expect(document.querySelector("img")?.getAttribute("src")).toBe("https://example.com/thumb.jpg")
    expect(document.querySelector("[aria-label='Stop export Young street walk']")).toBeTruthy()
  })

  it("keeps the film icon with no thumbnail, and when the picture will not load", () => {
    mount(null)
    expect(document.querySelector("img")).toBeNull()
    expect(document.querySelector("svg.lucide-film")).toBeTruthy()
    act(() => root!.unmount())
    mount("https://example.com/gone.jpg")
    act(() => document.querySelector("img")!.dispatchEvent(new Event("error")))
    expect(document.querySelector("img")).toBeNull()
    expect(document.querySelector("svg.lucide-film")).toBeTruthy()
  })
})
