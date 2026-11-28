// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const api = vi.hoisted(() => ({
  updateActor: vi.fn(),
}))
vi.mock("@/lib/api/video/actors", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/video/actors")>()),
  updateActor: api.updateActor,
}))
// The voice picker asks for voices; these tests only save, so it gets none.
vi.mock("@/lib/api/video/ai-tools", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/video/ai-tools")>()),
  loadVoices: vi.fn(async () => []),
}))
vi.mock("@/components/shell/shell-layout", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useShellRuntime: () => ({ reportSaveStatus: vi.fn() }),
}))
vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useMatch: () => ({ loaderData: { user: { id: "user-1" } } }),
}))
// Two server files find their fonts and sounds beside themselves on disk,
// which a browser test cannot do.
vi.mock("@/server/video/stock-sound-files", () => ({
  STOCK_SOUND_MISSING_MESSAGE: "",
  requireStockSoundFile: () => "",
}))
vi.mock("@/server/video/text-font-files", () => ({
  FONT_MISSING_MESSAGE: "",
  requireTextFontFiles: () => ({}),
}))

import { TooltipProvider } from "@/components/ui/tooltip"
import { ActorRecord } from "@/components/video-assets/actor-record"
import type { ActorItem } from "@/lib/api/video/actors"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

const actor = {
  id: "actor-1",
  name: "Maya",
  prompt: "A runner in her thirties",
  model: "gemini-2.5-flash-image",
  status: "active",
  tags: [],
  image_url: "/maya.png",
  reference_media_url: null,
  voice_id: null,
  sheet: [],
} as unknown as ActorItem

let root: Root | null = null

beforeEach(() => {
  api.updateActor.mockReset().mockImplementation(async (_id: string, payload: { name: string }) => ({ ...actor, name: payload.name }))
})

afterEach(() => {
  act(() => root?.unmount())
  document.body.innerHTML = ""
  root = null
  vi.useRealTimers()
})

async function open(onChanged = vi.fn()) {
  const host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () => {
    root!.render(
      <TooltipProvider>
        <ActorRecord actor={actor} projects={[]} onChanged={onChanged} onDelete={() => undefined} />
      </TooltipProvider>
    )
  })
  return onChanged
}

function type(id: string, value: string) {
  const box = document.getElementById(id) as HTMLInputElement | HTMLTextAreaElement
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(box), "value")!.set!
  act(() => {
    setter.call(box, value)
    box.dispatchEvent(new Event("input", { bubbles: true }))
  })
  return box
}

describe("an actor on Assets' right panel", () => {
  it("opens with no red boxes", async () => {
    await open()
    expect(document.querySelector("[aria-invalid=true]")).toBeNull()
  })

  it("saves a typed name by itself, without a picture, and hands the list the actor", async () => {
    vi.useFakeTimers()
    const onChanged = await open()
    type("actor-name", "Maya Lee")
    await act(async () => {
      await vi.advanceTimersByTimeAsync(800)
    })
    expect(api.updateActor).toHaveBeenCalledTimes(1)
    expect(api.updateActor.mock.calls[0][1]).toMatchObject({ name: "Maya Lee" })
    // A plain save never makes a new picture.
    expect(api.updateActor.mock.calls[0][2]).toBe(false)
    expect(onChanged).toHaveBeenCalledWith(expect.objectContaining({ name: "Maya Lee" }))
  })

  it("never saves an actor with no name, and marks the box red", async () => {
    vi.useFakeTimers()
    await open()
    const name = type("actor-name", "")
    await act(async () => {
      await vi.advanceTimersByTimeAsync(800)
    })
    expect(api.updateActor).not.toHaveBeenCalled()
    expect(name.getAttribute("aria-invalid")).toBe("true")
  })

  it("sends a waiting change before Re-pose, so the new picture is the last word", async () => {
    await open()
    type("actor-description", "Now smiling")
    const repose = Array.from(document.querySelectorAll("button")).find((button) => button.textContent?.startsWith("Re-pose"))!
    await act(async () => {
      repose.click()
    })
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(api.updateActor.mock.calls.map((call) => call[2])).toEqual([false, true])
    expect(api.updateActor.mock.calls[1][1]).toMatchObject({ prompt: "Now smiling" })
  })
})
