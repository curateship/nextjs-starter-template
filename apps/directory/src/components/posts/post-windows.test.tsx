// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const api = vi.hoisted(() => ({ saveNewPost: vi.fn(), savePost: vi.fn(), loadPostForEdit: vi.fn(), showErrorToast: vi.fn() }))
vi.mock("@/lib/api/posts/posts", () => ({ ...api, getPostErrorMessage: String }))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: api.showErrorToast, dismissErrorToast: vi.fn() }))
vi.mock("@/components/directory/listing-picker", () => ({ ListingPicker: () => null }))
vi.mock("@/components/directory/category-combobox", () => ({ CategoryCombobox: () => null }))
vi.mock("@/components/shared/record-preview-link", () => ({ RecordPreviewLink: () => null }))
vi.mock("@/components/shared/image-upload", () => ({ ImageUpload: () => null }))
// The floating bar needs a laid-out page to know where to float.
vi.mock("@tiptap/react/menus", () => ({ BubbleMenu: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }))

import type { Editor } from "@tiptap/react"
import type * as React from "react"

import { PostDialog } from "@/components/posts/post-dialog"
import { PostEditor } from "@/components/posts/post-editor"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { PostBody } from "@/lib/posts/post-body"

/** A post with no title, and a link in a post (task polish/21, Parts 6 and 12). */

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

it("asks for a title before anything is sent, with the cursor in the box", async () => {
  api.saveNewPost.mockResolvedValue({ id: "p1", title: "Best bakeries", slug: "best-bakeries" })
  api.savePost.mockResolvedValue({})
  const onClose = vi.fn()
  await draw(<PostDialog open postId={null} categories={[]} onClose={onClose} onSaved={vi.fn()} />)
  // Folded away, as the last visit may have left it.
  await click("The post")
  expect(box("post-title")).toBeNull()
  await click("Create post")
  await frame()
  expect(document.getElementById("post-title-problem")?.textContent).toBe("Give the post a title first.")
  expect(box("post-title").getAttribute("aria-invalid")).toBe("true")
  expect(document.activeElement).toBe(box("post-title"))
  expect(box("post-title").maxLength).toBe(200)
  expect(api.saveNewPost).not.toHaveBeenCalled()
  expect(api.showErrorToast).not.toHaveBeenCalled()

  await type("post-title", "Best bakeries")
  expect(document.getElementById("post-title-problem")).toBeNull()
  await click("Create post")
  expect(api.saveNewPost).toHaveBeenCalledWith({ title: "Best bakeries", slug: undefined })
  expect(onClose).toHaveBeenCalled()
})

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
