// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"

import { TooltipProvider } from "@/components/ui/tooltip"
import { MediaPicker } from "@/components/video-editor/studio-media-picker"
import { describeMediaPick } from "@/lib/video/media-pick"
import type { MediaCollectionSummary } from "@/lib/api/video/media"
import type { MediaFilterValue } from "@/lib/video/media-saved-views"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

let root: Root | null = null
afterEach(() => {
  act(() => root?.unmount())
  document.body.innerHTML = ""
})

const rainWalk = { id: "c1", name: "Rain walk", item_count: 3 } as MediaCollectionSummary

describe("what the Media filter says it shows", () => {
  it("names the Show row unless it is All files, then the types", () => {
    expect(describeMediaPick({ types: [], collection: "all" }, [rainWalk])).toBe("All media")
    expect(describeMediaPick({ types: [], collection: "video" }, [rainWalk])).toBe("This video")
    expect(describeMediaPick({ types: ["video"], collection: "all" }, [rainWalk])).toBe("Videos")
    expect(describeMediaPick({ types: ["video", "audio"], collection: "c1" }, [rainWalk])).toBe("Rain walk · Videos, Sounds")
  })
})

async function open(value: MediaFilterValue, guest = false, search = "") {
  const calls = { change: vi.fn(), add: vi.fn(), order: vi.fn(), search: vi.fn() }
  const host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () =>
    root?.render(
      <TooltipProvider><MediaPicker
        value={value}
        onChange={calls.change}
        search={search}
        onSearchChange={calls.search}
        collections={guest ? [] : [rainWalk]}
        counts={{ video: 2, all: 8, uncollected: 5, c1: 3 }}
        guest={guest}
        onRename={vi.fn()}
        onDelete={vi.fn()}
        onNew={calls.add}
        order="newest"
        onOrderChange={calls.order}
      /></TooltipProvider>
    )
  )
  const trigger = document.querySelector<HTMLButtonElement>('button[aria-label^="Showing"]')!
  await act(async () => {
    trigger.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0 }))
    trigger.click()
  })
  return calls
}
const buttons = () => [...document.querySelectorAll<HTMLButtonElement>("[data-radix-popper-content-wrapper] button")]
const named = (text: string) => buttons().find((button) => button.textContent?.startsWith(text))!

describe("the Media panel's one dropdown (5 Dec 2026)", () => {
  it("ticks types, picks one Show row with its count, and adds a collection from its foot", async () => {
    const calls = await open({ types: ["video"], collection: "video" })
    expect(buttons().filter((b) => b.getAttribute("aria-pressed") !== null).map((b) => b.textContent)).toEqual([
      "This video2",
      "All files8",
      "Uncollected5",
      "Rain walk3",
    ])
    expect(named("This video").getAttribute("aria-pressed")).toBe("true")

    await act(async () => document.querySelector<HTMLButtonElement>('[role="checkbox"]:not([data-state="checked"])')!.click())
    expect(calls.change).toHaveBeenLastCalledWith({ types: ["video", "image"], collection: "video" })

    await act(async () => named("Rain walk").click())
    expect(calls.change).toHaveBeenLastCalledWith({ types: ["video"], collection: "c1" })

    await act(async () => named("+ Add collection").click())
    expect(calls.add).toHaveBeenCalledTimes(1)
  })

  it("searches from the top of the menu, and says on its icon what is searched for", async () => {
    const calls = await open({ types: [], collection: "video" }, false, "rain")
    const trigger = document.querySelector('button[aria-label^="Showing"]')
    expect(trigger?.getAttribute("aria-label")).toBe("Showing This video · “rain”")
    // A dot says something is picked; This video with nothing typed has none.
    expect(trigger?.querySelector("span")).toBeTruthy()
    const box = document.querySelector<HTMLInputElement>('input[aria-label="Search media"]')!
    expect(box.value).toBe("rain")
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(box, "rainy")
      box.dispatchEvent(new Event("input", { bubbles: true }))
    })
    expect(calls.search).toHaveBeenLastCalledWith("rainy")
  })

  it("offers Newest first and Filmed, the picked one checked (Polish/14 Part 28)", async () => {
    const calls = await open({ types: [], collection: "all" })
    const orders = [...document.querySelectorAll<HTMLButtonElement>('[role="radio"]')]
    expect(orders.map((b) => [b.textContent, b.getAttribute("aria-checked")])).toEqual([
      ["Newest first", "true"],
      ["Filmed", "false"],
    ])
    await act(async () => orders[1].click())
    expect(calls.order).toHaveBeenCalledWith("filmed")
  })

  it("ticking the last type goes back to every type", async () => {
    const calls = await open({ types: ["video", "image"], collection: "all" })
    const unticked = document.querySelector<HTMLButtonElement>('[role="checkbox"]:not([data-state="checked"])')!
    await act(async () => unticked.click())
    expect(calls.change).toHaveBeenLastCalledWith({ types: [], collection: "all" })
  })

  it("gives a guest This video and All files, and no Add collection", async () => {
    await open({ types: [], collection: "video" }, true)
    expect(document.querySelector('button[aria-label="Showing This video"] span')).toBeNull()
    expect(buttons().filter((b) => b.getAttribute("role") === null).map((b) => b.textContent)).toEqual([
      "This video2",
      "All files8",
    ])
  })
})
