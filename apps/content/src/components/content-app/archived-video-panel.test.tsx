// @vitest-environment jsdom

import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

// Reached through the panel's cards, and both look for files beside the server.
vi.mock("@/server/video/stock-sound-files", () => ({ STOCK_SOUND_MISSING_MESSAGE: "", requireStockSoundFile: () => "" }))
vi.mock("@/server/video/text-font-files", () => ({ FONT_MISSING_MESSAGE: "", requireTextFontFiles: () => ({}) }))
const archive = vi.hoisted(() => ({ ask: vi.fn(), undo: vi.fn(), busy: false, dialog: null }))
vi.mock("@/components/content-app/use-archive-video", () => ({ useArchiveVideo: () => archive }))
vi.mock("@/lib/api/content-app/draft-details", () => ({ loadVideoDraftDetails: () => new Promise(() => {}), getDraftDetailsErrorMessage: () => "failed" }))
vi.mock("@/components/content-app/draft-details/draft-panel-frame", () => ({ DraftPanelFrame: ({ top }: { top: React.ReactNode }) => <div>{top}</div> }))

import { ArchivedVideoPanel } from "@/components/content-app/archived-video-panel"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

let container: HTMLDivElement
let root: ReturnType<typeof createRoot>
beforeEach(() => {
  container = document.body.appendChild(document.createElement("div"))
  root = createRoot(container)
})
afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

const draw = (archivedFiles: object) =>
  act(async () =>
    root.render(<ArchivedVideoPanel projectId="p1" draft={{ kind: "video", id: "v1", name: "Walk", archivedFiles } as never} onChanged={() => {}} onLeft={() => {}} />)
  )
const click = (words: string) => act(async () => Array.from(container.querySelectorAll("button")).find((one) => one.textContent?.trim() === words)!.click())

// Polish/19 Part 39: each line names its button, and used to send you to the ⋮ for it.
it("has Undo Archived under the line that says when the files go", async () => {
  await draw({ goAt: new Date(Date.now() + 3_600_000), unfinished: false })
  expect(container.textContent).not.toContain("⋮")
  await click("Undo Archived")
  expect(archive.undo).toHaveBeenCalledWith("v1")
})

it("has Delete the rest of its files under the line about the ones left", async () => {
  await draw({ goAt: null, unfinished: true })
  await click("Delete the rest of its files")
  expect(archive.ask).toHaveBeenCalledWith(["v1"])
})
