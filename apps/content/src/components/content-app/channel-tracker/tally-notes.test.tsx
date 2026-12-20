// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest"

import { TallyNotesCard } from "@/components/content-app/channel-tracker/tally-notes"

const toast = vi.hoisted(() => vi.fn())
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: toast }))
// The real editor needs a browser; this keeps what matters here: the words are read once, and a change is saved.
let type: (text: string) => Promise<unknown>
vi.mock("@/components/viral/saving-document", () => ({
  SavingDocument: ({ value, onSave }: { value: string; onSave: (json: string) => Promise<unknown> }) => (
    <textarea
      defaultValue={value}
      ref={(box) => {
        type = (text) => {
          box!.value = text
          return onSave(text)
        }
      }}
    />
  ),
}))

let root: Root
let place: HTMLElement
const save = vi.fn(async (_id: string, _notes: string) => {})
const box = () => place.querySelector("textarea")!
const show = (id: string, notes: string) => act(() => root.render(<TallyNotesCard key={id} id={id} notes={notes} save={save} />))

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
beforeEach(() => {
  save.mockReset()
  toast.mockReset()
  place = document.createElement("div")
  root = createRoot(place)
})
afterEach(() => act(() => root.unmount()))

it("shows what was typed in the list's panel when the channel is opened, though its own read is older", async () => {
  show("one", "before")
  await act(() => type("after"))
  expect(save).toHaveBeenCalledWith("one", "after")
  act(() => root.render(null))
  show("one", "before")
  expect(box().value).toBe("after")
})

it("takes newer words from the server until something is typed, then leaves the box alone", async () => {
  show("two", "first")
  show("two", "second")
  expect(box().value).toBe("second")
  const typedIn = box()
  await act(() => type("mine"))
  show("two", "a late read")
  expect(box()).toBe(typedIn)
  expect(box().value).toBe("mine")
})

it("says a save failed and keeps the words in the box", async () => {
  save.mockRejectedValueOnce(new Error("offline"))
  show("three", "")
  await act(() => type("do not lose this"))
  expect(toast).toHaveBeenCalledOnce()
  expect(box().value).toBe("do not lose this")
})
