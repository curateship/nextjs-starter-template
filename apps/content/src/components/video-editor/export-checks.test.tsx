// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"

// Trim clips has nothing to check here; its own list is tested in review-tool.test.tsx.
vi.mock("@/components/video-editor/use-review-rows", () => ({ useReviewRows: () => ({ rows: [], files: [] }) }))

import { ExportChecks } from "@/components/video-editor/export-checks"
import type { ProjectTimeline } from "@/lib/video/timeline-schema"

let root: Root | null = null
let host: HTMLDivElement | null = null

afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
})

type Clip = ProjectTimeline["tracks"][number]["clips"][number]

/** A 40 second wide walk, and the words "Thanks for walking" from 24 to 30 seconds where the player puts them. */
const walk = (x: number, y: number): ProjectTimeline["tracks"] => [
  { id: "footage", muted: false, clips: [{ id: "walk", kind: "video", name: "walk.mp4", mediaId: "m", startMs: 0, durationMs: 40_000, trimStartMs: 0 } as Clip] },
  { id: "words", muted: false, clips: [{ id: "thanks", kind: "text", name: "Thanks for walking", text: "Thanks for walking", startMs: 24_000, durationMs: 6_000, trimStartMs: 0, x, y } as Clip] },
]

async function draw(tracks: ProjectTimeline["tracks"], { aspect = "16:9" as const, outroMs = 0, onSeek = vi.fn() } = {}) {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () => {
    root!.render(<ExportChecks tracks={tracks} aspect={aspect} outroMs={outroMs} onCloseGaps={() => undefined} onSeek={onSeek} onOpenReview={() => undefined} />)
  })
  return onSeek
}

describe("the Export window's end screen check (youtube/end-screen.md)", () => {
  it("names words under Subscribe with the moment they are first under it, and that moment moves the playhead", async () => {
    const onSeek = await draw(walk(0.9, 0.7))
    expect(host!.textContent).toContain("YouTube's end screen covers \"Thanks for walking\" under Subscribe at 0:24")
    const button = host!.querySelector<HTMLButtonElement>("button[aria-label='Go to Thanks for walking at 0:24']")!
    await act(async () => button.click())
    expect(onSeek).toHaveBeenCalledWith(24_000)
  })

  it("says nothing for words in the middle, on a tall video, or when the outro takes the whole end screen", async () => {
    await draw(walk(0.5, 0.5))
    expect(host!.textContent).toBe("")
    act(() => root?.unmount())
    await draw(walk(0.9, 0.7), { aspect: "9:16" as never })
    expect(host!.textContent).toBe("")
    act(() => root?.unmount())
    await draw(walk(0.9, 0.7), { outroMs: 20_000 })
    expect(host!.textContent).toBe("")
  })
})
