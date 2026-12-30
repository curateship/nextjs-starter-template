// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

vi.mock("@/lib/api/posts/posts", () => ({ findLinkTargets: vi.fn(), getPostErrorMessage: String }))
vi.mock("@/components/directory/listing-picker", () => ({ ListingPicker: () => null }))
vi.mock("@tiptap/react/menus", () => ({ BubbleMenu: () => null }))

import { placePostBlock } from "@/components/posts/post-block-list"
import { PostEditorWords, usePostEditor, type PostEditorHandle } from "@/components/posts/post-document-editor"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { PostDocument } from "@/lib/posts/post-blocks"

/** Putting a block in: where it goes, and that the next thing typed goes inside it. */

let root: Root
let handle: PostEditorHandle
let saved: PostDocument | null

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  Element.prototype.scrollIntoView = () => {}
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList
  Range.prototype.getBoundingClientRect = () => new DOMRect()
  saved = null
  const host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.innerHTML = ""
})

const line = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] })

function Writing({ value }: { value: PostDocument }) {
  const editor = usePostEditor({ value, onChange: (next) => void (saved = next) })
  // eslint-disable-next-line react-hooks/globals -- The test drives the editor from outside.
  handle = editor
  return <PostEditorWords handle={editor} listings={new Map()} onListingPicked={() => {}} people={new Map()} onPersonPicked={() => {}} />
}

async function open(content: unknown[]) {
  await act(async () =>
    root.render(
      <TooltipProvider>
        <Writing value={{ type: "doc", content } as PostDocument} />
      </TooltipProvider>
    )
  )
}
const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 40))))
async function add(key: string) {
  await act(async () => placePostBlock(handle.editor!, key))
  await settle()
}
const typed = (text: string) => act(async () => void handle.editor!.commands.insertContent(text))
const types = () => (saved?.content ?? []).map((block) => block.type)

it("puts what is typed next inside a new question, box, heading or table", async () => {
  await open([])
  for (const [key, block] of [["question", "postQuestion"], ["box", "postBox"], ["heading", "heading"], ["table", "table"]] as const) {
    await act(async () => void handle.editor!.commands.clearContent())
    await add(key)
    await typed("Is it open late?")
    expect(types()).toEqual([block])
    expect(JSON.stringify(saved)).toContain("Is it open late?")
  }
})

it("goes under a line with words, and never inside another block", async () => {
  await open([line("First."), line("Last.")])
  await act(async () => void handle.editor!.commands.setTextSelection(3))
  await add("box")
  expect(types()).toEqual(["paragraph", "postBox", "paragraph"])
  await add("question")
  expect(types()).toEqual(["paragraph", "postBox", "postQuestion", "paragraph"])
})

it("holds one sign-up box, and saves nothing just for being opened", async () => {
  await open([line("First.")])
  await settle()
  expect(saved).toBeNull()
  await add("signUp")
  await add("signUp")
  expect(types().filter((type) => type === "postSignUp")).toHaveLength(1)
})
