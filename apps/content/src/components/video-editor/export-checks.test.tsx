// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"

// Trim clips has nothing to check here; its own list is tested in review-tool.test.tsx.
vi.mock("@/components/video-editor/use-review-rows", () => ({ useReviewRows: () => ({ rows: [], files: [] }) }))

const kept = vi.hoisted(() => ({ description: "", subtitles: [] as { text: string }[] }))
vi.mock("@/components/video-editor/subtitles-description", () => ({
  readDescriptionAhead: async () => kept.description,
  useKeptDescription: () => kept.description,
}))
vi.mock("@/components/video-editor/editor-store", async (original) => ({
  ...(await original<typeof import("@/components/video-editor/editor-store")>()),
  useEditorSelector: (pick: (state: { subtitles: { text: string }[] }) => unknown) => pick(kept),
}))
vi.mock("@/lib/api/video/words-to-avoid", () => ({
  loadWordsToAvoid: async () => ({ words: ["December", "on now"], anyYear: true }),
}))

import { ExportChecks } from "@/components/video-editor/export-checks"
import type { ProjectTimeline } from "@/lib/video/timeline-schema"

let root: Root | null = null
let host: HTMLDivElement | null = null

afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
  kept.description = ""
  kept.subtitles = []
})

type Clip = ProjectTimeline["tracks"][number]["clips"][number]

/** A 40 second wide walk, and the words "Thanks for walking" from 24 to 30 seconds where the player puts them. */
const walk = (x: number, y: number): ProjectTimeline["tracks"] => [
  { id: "footage", muted: false, clips: [{ id: "walk", kind: "video", name: "walk.mp4", mediaId: "m", startMs: 0, durationMs: 40_000, trimStartMs: 0 } as Clip] },
  { id: "words", muted: false, clips: [{ id: "thanks", kind: "text", name: "Thanks for walking", text: "Thanks for walking", startMs: 24_000, durationMs: 6_000, trimStartMs: 0, x, y } as Clip] },
]

/** The text that tells viewers to switch subtitles on, as the walking-tour skill laid it on older walks. */
const turnOnCc = (name = "Text"): ProjectTimeline["tracks"][number] => ({
  id: "cc",
  muted: false,
  clips: [{ id: "cc", kind: "text", name, text: "Turn on CC (subtitles) for the stories along the way", startMs: 1_500, durationMs: 5_000, trimStartMs: 0 } as Clip],
})

const onAddTurnOnCc = vi.fn()

async function draw(tracks: ProjectTimeline["tracks"], { aspect = "16:9" as const, outroMs = 0, name = "A walk", onSeek = vi.fn() } = {}) {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () => {
    root!.render(<ExportChecks videoId="v" name={name} tracks={tracks} aspect={aspect} outroMs={outroMs} onCloseGaps={() => undefined} onSeek={onSeek} onOpenReview={() => undefined} onAddTurnOnCc={onAddTurnOnCc} />)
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

describe("the Export window's words to avoid (words-to-avoid.md)", () => {
  it("names the words and where each is, with nothing to click, and never holds Export back", async () => {
    kept.subtitles = [{ text: "The ice rink is on now" }]
    await draw([...walk(0.5, 0.5), turnOnCc()], { name: "Union Square, December 2026" })
    expect(host!.textContent).toContain("Words to avoid. Name: December, 2026. Subtitles: on now.")
    expect(host!.textContent).toContain("The export can still go ahead.")
    expect(host!.querySelector("button")).toBeNull()
  })
})

describe("the Export window's Turn on CC check (social-stickers.md)", () => {
  const LINE = "No Turn on CC text. Viewers only see your subtitles with CC on."

  it("names a wide video with subtitles and no Turn on CC text, and Add it lays one", async () => {
    kept.subtitles = [{ text: "Union Square" }]
    await draw(walk(0.5, 0.5))
    expect(host!.textContent).toContain(LINE)
    expect(host!.textContent).toContain("The export can still go ahead.")
    const add = [...host!.querySelectorAll("button")].find((button) => button.textContent === "Add it")!
    await act(async () => add.click())
    expect(onAddTurnOnCc).toHaveBeenCalledTimes(1)
  })

  it("says nothing once the text is there, by its name or by its words", async () => {
    kept.subtitles = [{ text: "Union Square" }]
    await draw([...walk(0.5, 0.5), turnOnCc("Turn on CC")])
    expect(host!.textContent).toBe("")
    act(() => root?.unmount())
    // One the skill laid on an older walk is a clip called Text.
    await draw([...walk(0.5, 0.5), turnOnCc("Text")])
    expect(host!.textContent).toBe("")
  })

  it("never shows on a Short, or on a video with no subtitles", async () => {
    kept.subtitles = [{ text: "Union Square" }]
    await draw(walk(0.5, 0.5), { aspect: "9:16" as never })
    expect(host!.textContent).toBe("")
    act(() => root?.unmount())
    kept.subtitles = []
    await draw(walk(0.5, 0.5))
    expect(host!.textContent).toBe("")
  })
})
