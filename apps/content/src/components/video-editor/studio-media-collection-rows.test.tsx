// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"

import { CollectionRows } from "@/components/video-editor/studio-media-collection-rows"
import type { MediaCollectionSummary } from "@/lib/api/video/media"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

let root: Root | null = null
afterEach(() => {
  act(() => root?.unmount())
  document.body.innerHTML = ""
})

const rainWalk = { id: "c1", name: "Rain walk", item_count: 3 } as MediaCollectionSummary

async function mount(props: Partial<React.ComponentProps<typeof CollectionRows>> = {}) {
  const calls = { pick: vi.fn(), rename: vi.fn(), remove: vi.fn(), add: vi.fn() }
  const host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () =>
    root?.render(
      <CollectionRows
        baseRows={[
          { id: "all", label: "All files" },
          { id: "uncollected", label: "Uncollected" },
        ]}
        collections={[rainWalk]}
        counts={{ all: 8, uncollected: 5, c1: 3 }}
        picked="all"
        onPick={calls.pick}
        onRename={calls.rename}
        onDelete={calls.remove}
        onNew={calls.add}
        {...props}
      />
    )
  )
  return calls
}
const rows = () => [...document.querySelectorAll("button")]

describe("the Media panel's collections footer (5 Dec 2026)", () => {
  it("lists All files, Uncollected and each collection with its count, ticks the one showing, and picks another", async () => {
    const calls = await mount()
    expect(rows().map((row) => row.textContent)).toEqual(["All files8", "Uncollected5", "Rain walk3", "+ New collection"])
    expect(rows()[0].getAttribute("aria-pressed")).toBe("true")
    await act(async () => rows()[2].click())
    expect(calls.pick).toHaveBeenCalledWith("c1")
    await act(async () => rows()[3].click())
    expect(calls.add).toHaveBeenCalledTimes(1)
  })

  it("leaves the counts off until they are known, and a new collection at 0", async () => {
    await mount({ counts: undefined })
    expect(rows()[2].textContent).toBe("Rain walk")
    root?.unmount()
    await mount({ counts: { all: 8, uncollected: 8 } })
    expect(rows()[2].textContent).toBe("Rain walk0")
  })
})
