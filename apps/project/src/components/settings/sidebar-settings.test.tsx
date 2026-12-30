// @vitest-environment jsdom
import * as React from "react"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { SidebarSettings } from "@/components/settings/sidebar-settings"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { ShellSection } from "@/lib/custom-shell"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>
let saved: ShellSection[]

function Editor({ start }: { start: ShellSection[] }) {
  const [sections, setSections] = React.useState(start)
  React.useEffect(() => {
    saved = sections
  }, [sections])
  return (
    <TooltipProvider>
      <SidebarSettings
        sections={sections}
        onSectionsChange={setSections}
        onSaveConfig={async () => true}
        card={{ storageId: "test", title: "Your left menu", description: "" }}
        reset={{ label: "Reset", description: "", onReset: () => {} }}
      />
    </TooltipProvider>
  )
}

const listings = {
  type: "item" as const,
  id: "listings",
  label: "Listings",
  href: "/listings",
  icon: "appWindow" as const,
  visible: true,
}

async function mount(entries: ShellSection["entries"]) {
  await act(async () =>
    root.render(<Editor start={[{ id: "nav", title: "Navigation", entries }]} />)
  )
}

const button = (name: string) =>
  document.querySelector<HTMLElement>(`button[aria-label="${name}"]`)

const childrenOf = () => {
  const entry = saved[0].entries[0]
  return entry.type === "item" ? (entry.children ?? []) : []
}

async function openEditor() {
  await act(async () => {
    ;[...document.querySelectorAll<HTMLElement>("button")]
      .find((element) => element.textContent?.startsWith("Listings"))
      ?.click()
  })
}

async function pick(option: string) {
  await act(async () => {
    ;[...document.querySelectorAll("button")]
      .find((element) => element.textContent === "Add child")
      ?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true })
      )
  })
  const items = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')]
  expect(items.map((item) => item.textContent)).toEqual(["Link", "Spacer"])
  await act(async () => {
    items.find((item) => item.textContent === option)?.click()
  })
  // The menu hands over on a timer once it has closed.
  await act(async () => new Promise((resolve) => setTimeout(resolve, 20)))
}

beforeEach(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  Element.prototype.scrollIntoView ??= () => {}
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})

afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  window.localStorage.clear()
})

const child = { id: "food", label: "Food", href: "/food", visible: true }

describe("Add child on a left menu link", () => {
  it("adds a line spacer at the end, and the bin takes it away at once", async () => {
    await mount([{ ...listings, children: [child] }])
    await openEditor()
    await pick("Spacer")
    expect(childrenOf()).toEqual([
      child,
      {
        id: expect.any(String),
        label: "",
        href: "",
        visible: true,
        spacer: "line",
      },
    ])
    // The row counts links, and a spacer is not one.
    expect(host.textContent).toContain("1 child")

    await act(async () => button("Delete spacer")?.click())
    expect(childrenOf()).toEqual([child])
  })

  it("adds a link with the cursor in its label", async () => {
    await mount([{ ...listings, children: [child] }])
    await openEditor()
    await pick("Link")
    expect(childrenOf()).toHaveLength(2)
    expect(childrenOf()[1].spacer).toBeUndefined()
    expect(document.activeElement?.getAttribute("aria-label")).toBe(
      "child link 2 label"
    )
  })

  it("shows the look a saved spacer has", async () => {
    await mount([
      {
        ...listings,
        children: [child, { id: "gap", label: "", href: "", spacer: "dot" }],
      },
    ])
    await openEditor()
    expect(button("Spacer look")?.textContent).toBe("Dot")
  })
})
