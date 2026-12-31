// @vitest-environment jsdom

import { act, useLayoutEffect, useState } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const api = vi.hoisted(() => ({ fill: vi.fn(), write: vi.fn(), writeAll: vi.fn(), add: vi.fn(), kept: vi.fn(async () => {}) }))
vi.mock("@/lib/api/newsletters/open-draft", () => ({
  fillBlockAgain: api.fill,
  writeBlockAgain: api.write,
  writeNewsletterWithAi: api.writeAll,
  loadPlaceToAdd: api.add,
  markAiWordsKept: api.kept,
  searchNewsletterPlaces: async () => [],
  searchNewsletterPages: async () => [],
  tryNewsletterPrompt: async () => ({ value: [], problem: null }),
}))
const toast = vi.hoisted(() => vi.fn())
vi.mock("@/lib/toast/error-toast", async (importOriginal) => ({ ...(await importOriginal<object>()), showErrorToast: toast }))
vi.mock("@/lib/api/newsletters/errors", () => ({ getNewsletterErrorMessage: String }))
vi.mock("@tanstack/react-router", () => ({ Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a> }))

import type { EmailEditableFields } from "@/components/crm/email-page"
import { newsletterBlockSettings } from "@/components/newsletters/block-settings"
import { NewsletterEditorContext } from "@/components/newsletters/newsletter-editor"
import { ToCheck } from "@/components/newsletters/to-check"
import { useDraftEditor } from "@/components/newsletters/use-draft-editor"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { BroadcastBlock } from "@/lib/broadcasts/blocks"
import { asContent, readBlockContent, readIntroContent, readPlacesContent, type NewsletterBlock } from "@/lib/newsletters/block-types"

Object.assign(globalThis, {
  IS_REACT_ACT_ENVIRONMENT: true,
  ResizeObserver: class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
})

/** The buttons of an open draft while an answer is on its way (task newsletters/01, Parts 34 and 47 to 51). */

const block = (id: string, kind: NewsletterBlock, content: object): BroadcastBlock => ({ id, kind: "app", appKind: kind, content: asContent(readBlockContent(kind, content)) })
const place = (key: string, words = `${key} in short.`) => ({ key, id: key, name: key, own: `${key} in short.`, words })
const contentOf = (id: string, blocks = now.blocks) => {
  const found = blocks.find((each) => each.id === id)!
  return found.kind === "app" ? found.content : {}
}
const events = () => readPlacesContent("events", contentOf("e1"))
/** An answer the test lets through when it wants to. */
function late<Value>() {
  let answer!: (value: Value) => void
  const promise = new Promise<Value>((resolve) => {
    answer = resolve
  })
  return { promise, answer: (value: Value) => act(async () => answer(value)) }
}

let container: HTMLDivElement
let root: Root
let now: EmailEditableFields
let open: ReturnType<typeof useDraftEditor>
const save = vi.fn(async () => true)

const START: BroadcastBlock[] = [
  block("i1", "intro", { hello: "Hello,", lead: "Also:", points: [{ key: "Swim", text: "Swim at dawn", href: "https://site.test/swim" }] }),
  block("e1", "events", { heading: "Events", places: [place("Swim"), place("Jazz")], changed: true }),
]

const IntroSettings = newsletterBlockSettings("intro")
const EventsSettings = newsletterBlockSettings("events")

function Draft({ settingsOf, locked = null }: { settingsOf: "i1" | "e1"; locked?: string | null }) {
  const [fields, setFields] = useState<EmailEditableFields>({ subject: "Mine", preheader: "", fromName: "", blocks: START })
  const editor = useDraftEditor({ draftId: "d1", blocks: fields.blocks, change: setFields, choices: null, changes: [], locked, saveNow: save, onSpent: () => {} })
  useLayoutEffect(() => {
    now = fields
    open = editor
  })
  const Settings = settingsOf === "i1" ? IntroSettings : EventsSettings
  return (
    <TooltipProvider>
      <NewsletterEditorContext.Provider value={editor.editor}>
        <Settings
          blockId={settingsOf}
          content={contentOf(settingsOf, fields.blocks)}
          disabled={false}
          onRemove={() => {}}
          onChange={(change) => setFields((was) => ({ ...was, blocks: was.blocks.map((each) => (each.id === settingsOf && each.kind === "app" ? { ...each, content: change(each.content) } : each)) }))}
        />
        <ToCheck
          blocks={fields.blocks}
          changes={[{ key: "Jazz", what: "was cancelled", gone: true }]}
          banned={[]}
          who={null}
          withoutAi="failed"
          bytes={0}
          writing={editor.writing}
          busy={editor.writing || editor.editor.busy.size > 0}
          changeBlocks={editor.changeBlocks}
          onFillAgain={() => {}}
          onWriteWithAi={() => void editor.writeWithAi(fields)}
        />
      </NewsletterEditorContext.Provider>
    </TooltipProvider>
  )
}

const show = (settingsOf: "i1" | "e1") => act(async () => root.render(<Draft settingsOf={settingsOf} />))
const button = (name: string) => [...container.querySelectorAll("button")].find((each) => (each.getAttribute("aria-label") ?? each.textContent) === name)!
const click = (name: string) => act(async () => button(name).click())
const type = (box: HTMLInputElement | HTMLTextAreaElement, words: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(box), "value")!.set!.call(box, words)
    box.dispatchEvent(new Event("input", { bubbles: true }))
  })

beforeEach(() => {
  vi.clearAllMocks()
  container = document.body.appendChild(document.createElement("div"))
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
})

describe("while an answer is on its way", () => {
  it("keeps the heading typed meanwhile, and holds what would be undone", async () => {
    const filled = late<{ content: object; problem: null }>()
    api.fill.mockReturnValue(filled.promise)
    await show("e1")
    await act(async () => void open.editor.fillAgain("e1"))
    expect(button("Remove").matches(":disabled")).toBe(true)
    await click("Write it with the AI")
    expect(api.writeAll).not.toHaveBeenCalled()
    await type(container.querySelector("input")!, "Out tonight")
    await filled.answer({ content: asContent(readBlockContent("events", { heading: "Events", places: [place("Skate"), place("Jazz")] })), problem: null })
    expect(events()).toMatchObject({ heading: "Out tonight", changed: false })
    expect(events().places.map(({ key }) => key)).toEqual(["Skate", "Jazz"])
    expect(button("Remove").matches(":disabled")).toBe(false)
  })

  it("puts a swapped place at the end when the old one was removed meanwhile", async () => {
    const swapped = late<{ place: object; problem: null }>()
    api.add.mockReturnValue(swapped.promise)
    await show("e1")
    await act(async () => void open.editor.putPlace("e1", "Skate", "Swim"))
    await act(async () => open.editor.removePlace("Swim"))
    await swapped.answer({ place: place("Skate"), problem: null })
    expect(events().places.map(({ key }) => key)).toEqual(["Jazz", "Skate"])
  })
})

it("writes and fills nothing in a newsletter that was reviewed already, and says why", async () => {
  await act(async () => root.render(<Draft settingsOf="e1" locked="It is scheduled." />))
  await act(async () => void open.editor.fillAgain("e1"))
  await act(async () => void open.editor.writeAgain("e1", ""))
  await act(async () => void open.editor.putPlace("e1", "Skate"))
  await click("Write it with the AI")
  for (const asked of [api.fill, api.write, api.add, api.writeAll]) expect(asked).not.toHaveBeenCalled()
  expect(toast.mock.calls).toEqual([["It is scheduled."], ["It is scheduled."], ["It is scheduled."], ["It is scheduled."]])
})

describe("Write it with the AI", () => {
  const written = { problem: null, value: { subject: "New", preheader: "", blocks: START } }

  it("says the words are kept only once they are saved", async () => {
    api.writeAll.mockResolvedValue(written)
    save.mockResolvedValueOnce(false)
    await show("i1")
    await click("Write it with the AI")
    expect(now.subject).toBe("New")
    expect(api.kept).not.toHaveBeenCalled()
    await click("Write it with the AI")
    expect(api.kept).toHaveBeenCalledWith("d1")
  })

  it("leaves the offer when the draft was left before the answer", async () => {
    const answer = late<typeof written>()
    api.writeAll.mockReturnValue(answer.promise)
    await show("i1")
    await click("Write it with the AI")
    await act(async () => root.render(null))
    await answer.answer(written)
    expect(save).not.toHaveBeenCalled()
    expect(api.kept).not.toHaveBeenCalled()
  })
})

describe("a block's box", () => {
  it("never leaves the keyboard on the bin when a view closes", async () => {
    await show("e1")
    await click("Fill again")
    expect(container.textContent).toContain("This replaces what you changed by hand in this block.")
    await click("Cancel")
    expect(document.activeElement).toBe(button("Fill again"))

    api.write.mockReturnValue(new Promise(() => {}))
    await click("Write again")
    await click("Write again, about 1 cent")
    expect(document.activeElement).toBe(button("Write again"))
    await click("Write again")
    expect(container.textContent).not.toContain("A short note")
  })

  it("keeps a highlight that is cleared, and every paragraph typed", async () => {
    await show("i1")
    await click("What it says")
    await type(container.querySelector<HTMLInputElement>('[aria-label="Highlight 1"]')!, "")
    expect(readIntroContent(contentOf("i1")).points).toEqual([{ key: "Swim", text: "", href: "https://site.test/swim" }])
    const seven = [1, 2, 3, 4, 5, 6, 7].join("\n\n")
    await type(container.querySelector("textarea")!, seven)
    expect(readIntroContent(contentOf("i1")).paragraphs).toEqual(["1", "2", "3", "4", "5", "6\n\n7"])
    expect(container.querySelector("textarea")!.value).toBe(seven)
  })
})
