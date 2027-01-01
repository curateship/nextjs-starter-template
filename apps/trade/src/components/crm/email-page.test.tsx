// @vitest-environment jsdom

import { act, useLayoutEffect, useState } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { AppEmailBlockPanelProps, AppEmailBlockProps } from "@/lib/app-options"

/** The panel's own change, kept so a test can answer after its box has closed. */
const held = vi.hoisted(() => ({ change: null as AppEmailBlockPanelProps["onChange"] | null }))

vi.mock("@/app/options", () => ({
  appOptions: {
    email: {
      blockKinds: [
        {
          key: "weather",
          label: "Weather",
          nameOf: (content: Record<string, unknown>) => (content.city ? `Weather in ${String(content.city)}` : null),
          panel: async () => ({
            default: ({ content, onChange, onRemove }: AppEmailBlockPanelProps) => {
              held.change = onChange
              return (
                <>
                  <button onClick={onRemove}>Bin the weather</button>
                  <Select value={String(content.city ?? "Leeds")} onValueChange={(city) => onChange((now) => ({ ...now, city }))}>
                    <SelectTrigger aria-label="City">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Leeds">Leeds</SelectItem>
                      <SelectItem value="York">York</SelectItem>
                    </SelectContent>
                  </Select>
                </>
              )
            },
          }),
          component: async () => ({
            default: ({ content, onChange }: AppEmailBlockProps) => (
              <button onClick={() => onChange((now) => ({ ...now, words: `${String(now.words)}!` }))}>
                {String(content.words)}
              </button>
            ),
          }),
        },
      ],
    },
  },
}))
vi.mock("@/lib/branding", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useAppName: () => "Harbour News",
}))

import { EmailPage, type EmailEditableFields } from "@/components/crm/email-page"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { TooltipProvider } from "@/components/ui/tooltip"
import { createBroadcastBlock, type AppEmailBlockEntry, type BroadcastBlock } from "@/lib/broadcasts/blocks"

Object.assign(globalThis, {
  IS_REACT_ACT_ENVIRONMENT: true,
  ResizeObserver: class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
})

const OFFERED: AppEmailBlockEntry[] = [
  { key: "snow", label: "Snow", icon: () => null, group: "From the site", appKind: "weather", content: { words: "Snow", city: "Leeds" } },
]

let container: HTMLDivElement
let root: Root
let now: EmailEditableFields

function Harness({ blocks, appBlocks }: { blocks: BroadcastBlock[]; appBlocks?: AppEmailBlockEntry[] }) {
  const [fields, setFields] = useState<EmailEditableFields>({ subject: "", preheader: "", fromName: "", blocks })
  useLayoutEffect(() => {
    now = fields
  }, [fields])
  return (
    <TooltipProvider>
      <EmailPage fields={fields} change={setFields} blockDefaults={{}} editable appBlocks={appBlocks} />
    </TooltipProvider>
  )
}

const show = (element: React.ReactElement) => act(async () => root.render(element))
const button = (name: string) =>
  Array.from(document.querySelectorAll<HTMLElement>("button, [role=menuitem]")).find(
    (one) => (one.getAttribute("aria-label") ?? one.textContent) === name
  )!
const click = (element: HTMLElement) =>
  act(async () => {
    element.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0 }))
    element.click()
  })
/** The list a right-click on the email opens, row by row. */
async function rightClickRows() {
  await act(async () => {
    container.querySelector("[data-slot=scroll-area]")!.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }))
  })
  return Array.from(document.querySelectorAll("[role=menuitem], [data-slot=dropdown-menu-label]")).map((row) => row.textContent)
}

describe("the email editor and an app's own blocks", () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = () => {}
    Element.prototype.hasPointerCapture = () => false
    container = document.createElement("div")
    document.body.appendChild(container)
    root = createRoot(container)
    held.change = null
  })
  afterEach(() => {
    act(() => root.unmount())
    container.remove()
  })

  it("offers the shell's six alone when the owner passes none", async () => {
    await show(<Harness blocks={[createBroadcastBlock("divider")]} />)
    expect(await rightClickRows()).toEqual(["Email blocks", "Header", "Rich text", "Button", "Divider", "Spacer", "Footer"])
  })

  it("adds an offered block set up as its entry says, and names it by its content", async () => {
    await show(<Harness blocks={[createBroadcastBlock("divider")]} appBlocks={OFFERED} />)
    expect((await rightClickRows()).slice(0, 4)).toEqual(["From the site", "Snow", "Email blocks", "Header"])
    await click(button("Snow"))
    expect(now.blocks.map((block) => block.kind)).toEqual(["divider", "app"])
    expect(now.blocks[1]).toMatchObject({ appKind: "weather", content: { words: "Snow", city: "Leeds" } })
    expect(button("Options for the Weather in Leeds block")).toBeTruthy()
  })

  it("changes the right block from its drawing, and from an answer that lands after its box closed", async () => {
    const weather: BroadcastBlock = { id: "w1", kind: "app", appKind: "weather", content: { words: "Rain" } }
    await show(<Harness blocks={[{ ...weather, id: "w0" }, weather]} appBlocks={OFFERED} />)
    const drawings = () => Array.from(container.querySelectorAll<HTMLElement>("[data-block] [role=button] button"))
    await click(drawings()[1])
    expect(now.blocks.map((block) => (block.content as { words: string }).words)).toEqual(["Rain", "Rain!"])

    await click(container.querySelectorAll<HTMLElement>('[aria-label="Options for the Weather block"]')[0])
    expect(button("Bin the weather")).toBeTruthy()
    await act(async () => {
      document.body.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }))
    })
    expect(button("Bin the weather")).toBeUndefined()
    await act(async () => held.change!((content) => ({ ...content, words: "Late" })))
    expect(now.blocks.map((block) => (block.content as { words: string }).words)).toEqual(["Late", "Rain!"])
  })

  it("takes a choice from a dropdown inside the app's own box, and keeps the box open", async () => {
    await show(<Harness blocks={[{ id: "w1", kind: "app", appKind: "weather", content: { words: "Rain" } }]} />)
    await click(button("Options for the Weather block"))
    await click(button("City"))
    await click(Array.from(document.querySelectorAll<HTMLElement>("[role=option]")).find((one) => one.textContent === "York")!)
    expect(now.blocks[0]).toMatchObject({ content: { words: "Rain", city: "York" } })
    expect(button("Bin the weather")).toBeTruthy()
  })

  it("takes a block out from the app's own box, and still lets a kind the app lost be removed", async () => {
    await show(
      <Harness
        blocks={[
          { id: "w1", kind: "app", appKind: "weather", content: { words: "Rain" } },
          { id: "t1", kind: "app", appKind: "tides", content: {} },
        ]}
      />
    )
    expect(container.textContent).toContain("This app no longer has this block")
    await click(button("Options for the Weather block"))
    await click(button("Bin the weather"))
    expect(now.blocks.map((block) => block.id)).toEqual(["t1"])
    await click(button("Remove the Unknown block"))
    expect(now.blocks).toEqual([])
  })
})
