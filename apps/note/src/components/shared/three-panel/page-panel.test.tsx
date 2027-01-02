// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const drawn = vi.hoisted(() => ({
  document: null as null | { value: string; locked: boolean; onSave: (body: string) => Promise<unknown> },
  lockedPage: null as null | { locked: boolean; moveBlock: (node: string, direction: -1 | 1) => Promise<void> },
}))
vi.mock("@/components/shared/notes/saving-document", async () => {
  const { useContext } = await import("react")
  const { LockedPageContext } = await import("@/components/shared/notes/block-card")
  return {
    SavingDocument: (props: NonNullable<typeof drawn.document>) => {
      drawn.document = props
      drawn.lockedPage = useContext(LockedPageContext)
      return null
    },
  }
})
vi.mock("@/components/media/media-picker", () => ({ MediaPicker: () => null }))

import { DashboardPagePanel } from "@/components/shared/three-panel/page-panel"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { StoredPage } from "@/lib/notes/page-body"

/** The left panel with no signal, and with words whose save was refused. */

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

const body = (...names: string[]) => JSON.stringify({ type: "doc", content: names.map((type) => ({ type })) })
const page = (patch: Partial<StoredPage> = {}) => ({ body: body("one", "two"), locked: false, coverUrl: null, coverImages: [], ...patch }) as StoredPage
const api = { save: vi.fn(async () => undefined), lock: vi.fn(async () => undefined), setCover: vi.fn(), message: String }

let root: Root
beforeEach(() => {
  vi.clearAllMocks()
  root = createRoot(document.body.appendChild(document.createElement("div")))
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.innerHTML = ""
})
const draw = (props: Partial<React.ComponentProps<typeof DashboardPagePanel>> = {}) =>
  act(async () =>
    root.render(
      <TooltipProvider>
        <DashboardPagePanel
          title="Trips"
          add={<button type="button">New trip</button>}
          page={page()}
          error={null}
          onRetry={() => undefined}
          api={api}
          onPageChange={() => undefined}
          dashboards={{ current: "trips", rows: [{ key: "trips", label: "Trips" }], hidden: [], onPick: () => undefined }}
          appBlocks={[]}
          {...props}
        />
      </TooltipProvider>
    )
  )
const named = (name: string) => [...document.querySelectorAll("button")].some((each) => (each.getAttribute("aria-label") ?? each.textContent) === name)

it("reads and changes nothing while it is read only", async () => {
  await draw()
  expect(named("Trips settings") && named("New trip")).toBe(true)
  expect(drawn.document!.locked).toBe(false)
  await draw({ readOnly: true })
  expect(named("Trips settings") || named("New trip")).toBe(false)
  expect(drawn.document!.locked).toBe(true)
  // A locked page's blocks can still be moved and deleted. These can't.
  expect(drawn.lockedPage).toBeNull()
})

it("draws the words that are held, and moves a locked page's blocks in them", async () => {
  const held = { body: body("one", "two", "typed"), save: vi.fn(async () => undefined), onSaved: vi.fn(), onLeave: vi.fn() }
  await draw({ page: page({ locked: true }), held })
  expect(drawn.document!.value).toBe(held.body)
  await act(async () => drawn.lockedPage!.moveBlock("typed", -1))
  expect(api.save).toHaveBeenCalledWith(body("one", "typed", "two"))
  expect(held.onSaved).toHaveBeenCalledTimes(1)
  await act(async () => void (await drawn.document!.onSave(body("one"))))
  expect(held.save).toHaveBeenCalledWith(body("one"))
  expect(api.save).toHaveBeenCalledTimes(1)
})

it("keeps what is held when a block's save is refused", async () => {
  const held = { body: body("one", "two"), save: vi.fn(), onSaved: vi.fn(), onLeave: vi.fn() }
  api.save.mockRejectedValueOnce(new Error("No signal"))
  await draw({ page: page({ locked: true }), held })
  await act(async () => drawn.lockedPage!.moveBlock("two", -1))
  expect(held.onSaved).not.toHaveBeenCalled()
  // Locked again whatever happened.
  expect(api.lock).toHaveBeenLastCalledWith(true)
})
