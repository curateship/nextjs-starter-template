// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const api = vi.hoisted(() => ({ findLinkTargets: vi.fn(), showErrorToast: vi.fn() }))
const picker = vi.hoisted(() => ({ pick: (_listing: { id: string }) => {} }))
vi.mock("@/lib/api/posts/posts", () => ({ ...api, getPostErrorMessage: String }))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: api.showErrorToast, dismissErrorToast: vi.fn() }))
vi.mock("@/components/directory/listing-picker", () => ({
  ListingPicker: ({ onPick }: { onPick: typeof picker.pick }) => {
    picker.pick = onPick
    return null
  },
}))
// The floating bar needs a laid-out page to know where to float.
vi.mock("@tiptap/react/menus", () => ({ BubbleMenu: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }))

import type { Editor } from "@tiptap/react"
import type * as React from "react"

import { PostEditor } from "@/components/posts/post-editor"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { PostBody } from "@/lib/posts/post-body"

/** An event's Body: its links (task polish/21, Part 12) and its listing cards. */

let root: Root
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
  window.localStorage.clear()
  for (const each of Object.values(api)) each.mockReset()
  const host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.innerHTML = ""
})

const draw = (node: React.ReactNode) => act(async () => root.render(<TooltipProvider>{node}</TooltipProvider>))
const box = (id: string) => document.getElementById(id) as HTMLInputElement
const type = (id: string, value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(box(id), value)
    box(id).dispatchEvent(new Event("input", { bubbles: true }))
  })
const button = (name: string) => [...document.querySelectorAll("button")].find((each) => (each.getAttribute("aria-label") ?? each.textContent?.trim()) === name)
const click = (name: string) => act(async () => button(name)!.click())
const frame = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 40))))

it("keeps a link typed without https://, and says so when it is no address", async () => {
  const body: PostBody = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Our bakery" }] }] } as PostBody
  const onChange = vi.fn()
  await draw(<PostEditor value={body} onChange={onChange} listings={new Map()} onListingPicked={vi.fn()} />)
  const editor = (document.querySelector(".tiptap") as unknown as { editor: Editor }).editor
  await act(async () => void editor.commands.setTextSelection({ from: 1, to: 11 }))
  expect(document.querySelector("[title]")).toBeNull()

  await click("Link")
  expect(button("Remove")).toBeUndefined()
  expect(button("Set link")!.disabled).toBe(false)
  await click("Set link")
  expect(document.getElementById("post-link-url-problem")?.textContent).toBe("That isn't a web address.")
  await type("post-link-url", "best bakery")
  expect(document.getElementById("post-link-url-problem")).not.toBeNull()
  await type("post-link-url", "example.com")
  expect(document.getElementById("post-link-url-problem")).toBeNull()
  await click("Set link")
  expect(box("post-link-url")).toBeNull()
  expect(JSON.stringify(onChange.mock.lastCall)).toContain('"href":"https://example.com"')

  // The editor takes the cursor back a frame later, as it does for a person.
  await frame()
  // On a link, Remove shows and takes the whole of it off.
  await act(async () => void editor.commands.setTextSelection({ from: 3, to: 6 }))
  await click("Link")
  expect(box("post-link-url").value).toBe("https://example.com")
  await click("Remove")
  expect(JSON.stringify(onChange.mock.lastCall)).not.toContain("href")
})

it("puts a listing card under the list the cursor is in, so the save keeps it", async () => {
  const line = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] })
  const list = { type: "bulletList", content: [{ type: "listItem", content: [line("Bread")] }, { type: "listItem", content: [line("Cakes")] }] }
  const onChange = vi.fn()
  await draw(<PostEditor value={{ type: "doc", content: [list] } as PostBody} onChange={onChange} listings={new Map()} onListingPicked={vi.fn()} />)
  const editor = (document.querySelector(".tiptap") as unknown as { editor: Editor }).editor
  await act(async () => void editor.commands.setTextSelection(4))
  await act(async () => picker.pick({ id: "joes" }))
  await act(async () => void editor.commands.insertContent("After"))
  const saved = onChange.mock.lastCall![0] as { content: { type: string }[] }
  expect(saved.content.map((block) => block.type)).toEqual(["bulletList", "listingCard", "paragraph"])
  expect(JSON.stringify(saved)).toContain("joes")
  expect(JSON.stringify(saved.content[2])).toContain("After")
})
