// @vitest-environment jsdom

import { act } from "react"
import { createRoot } from "react-dom/client"
import { beforeAll, expect, it, vi } from "vitest"

import { SavingDocument } from "@/components/viral/saving-document"

const given = vi.hoisted(() => vi.fn())
vi.mock("@/components/shared/rich-text-editor", () => ({
  DocumentEditor: ({ value }: { value: unknown }) => {
    given(value)
    return null
  },
}))

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})

function opensWith(value: string) {
  const root = createRoot(document.createElement("div"))
  act(() => root.render(<SavingDocument value={value} onSave={async () => {}} />))
  act(() => root.unmount())
  return given.mock.lastCall![0]
}

it("opens an empty note on one blank line, where the hint is drawn, and a written one on its own words", () => {
  expect(opensWith("")).toEqual({ type: "doc", content: [{ type: "paragraph" }] })
  const written = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Films at night" }] }] }
  expect(opensWith(JSON.stringify(written))).toEqual(written)
})
