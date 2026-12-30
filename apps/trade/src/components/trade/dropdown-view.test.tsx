// @vitest-environment jsdom
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import {
  DropdownAt,
  DropdownView,
  DropdownViews,
  DropdownViewsContent,
} from "@/components/trade/dropdown-view"
import { useDropdownAt } from "@/components/trade/use-dropdown-at"
import { onSingleClick } from "@/components/trade/on-single-click"
import { OptionCard } from "@/components/trade/option-card"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { PopoverTrigger } from "@/components/ui/popover"
import { TooltipProvider } from "@/components/ui/tooltip"

let host: HTMLDivElement
let root: Root
const left = vi.fn()

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  )
  ;(
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

function Example({
  dirty = false,
  busy = false,
  confirming = false,
}: {
  dirty?: boolean
  busy?: boolean
  confirming?: boolean
}) {
  const [open, setOpen] = React.useState(true)
  const [asking, setAsking] = React.useState(confirming)
  return (
    <DropdownViews open={open} onOpenChange={setOpen}>
      <PopoverTrigger>Open it</PopoverTrigger>
      <DropdownViewsContent>
        <DropdownView title="Edit" dirty={dirty} busy={busy} onLeave={left}>
          <p>The view</p>
          <ConfirmDialog
            open={asking}
            onOpenChange={setAsking}
            title="Delete it?"
            description="Gone for good."
            confirmLabel="Delete"
            onConfirm={() => {}}
          />
        </DropdownView>
      </DropdownViewsContent>
    </DropdownViews>
  )
}

async function show(props: React.ComponentProps<typeof Example> = {}) {
  await act(async () => root.render(<Example {...props} />))
  // Clicks outside are listened for a moment after the dropdown opens.
  await act(async () => new Promise((resolve) => setTimeout(resolve, 10)))
}
const escape = () =>
  act(async () => {
    document.activeElement!.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
        cancelable: true,
      })
    )
  })
const clickOutside = () =>
  act(async () => {
    document.body.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }))
    document.body.click()
  })
const button = (text: string) =>
  [...document.querySelectorAll("button")].find(
    (one) => one.textContent === text
  )!
const click = (text: string) => act(async () => button(text).click())
const shows = () => document.body.textContent!.includes("The view")

it("goes back on Escape and on the arrow, and shuts on a click outside", async () => {
  await show()
  await escape()
  await click("Edit")
  expect(left).toHaveBeenCalledTimes(2)
  expect(shows()).toBe(true)
  await clickOutside()
  expect(shows()).toBe(false)
})

it("keeps typed work through a click outside and on the opening button, and asks on the way back", async () => {
  await show({ dirty: true })
  await clickOutside()
  await click("Open it")
  expect(shows()).toBe(true)

  await escape()
  expect(left).not.toHaveBeenCalled()
  expect(document.body.textContent).toContain("Discard changes?")
  await click("Keep editing")
  expect(left).not.toHaveBeenCalled()

  await click("Edit")
  await click("Discard changes")
  expect(left).toHaveBeenCalledOnce()
})

it("lets nothing out while something is being sent", async () => {
  await show({ busy: true })
  await clickOutside()
  await click("Open it")
  await escape()
  await click("Edit")
  expect(shows()).toBe(true)
  expect(left).not.toHaveBeenCalled()
  expect(document.body.textContent).not.toContain("Discard changes?")
})

it("leaves Escape to a confirm window opened from the view", async () => {
  await show({ confirming: true })
  await escape()
  expect(document.body.textContent).not.toContain("Delete it?")
  expect(left).not.toHaveBeenCalled()
  await escape()
  expect(left).toHaveBeenCalledOnce()
})

it("does not take the second click of a double-click as an answer", async () => {
  const sell = vi.fn()
  await act(async () =>
    root.render(<button onClick={onSingleClick(sell)}>Sell</button>)
  )
  const press = (detail: number) =>
    act(async () => {
      button("Sell").dispatchEvent(
        new MouseEvent("click", { bubbles: true, detail })
      )
    })
  await press(2)
  expect(sell).not.toHaveBeenCalled()
  await press(1)
  expect(sell).toHaveBeenCalledOnce()
})

it("opens a folded card for a problem and leaves it open once it is put right", async () => {
  const card = (problem: boolean) =>
    act(async () =>
      root.render(
        <TooltipProvider>
          <OptionCard id="c" title="Warn" defaultOpen={false} problem={problem}>
            <p>inside</p>
          </OptionCard>
        </TooltipProvider>
      )
    )
  await card(false)
  expect(host.textContent).not.toContain("inside")
  await card(true)
  expect(host.textContent).toContain("inside")
  await card(false)
  expect(host.textContent).toContain("inside")
  await act(async () =>
    host.querySelector<HTMLElement>('[aria-label="Hide Warn"]')!.click()
  )
  expect(host.textContent).not.toContain("inside")
})

function Rows({ dirty = false, gone = false }: { dirty?: boolean; gone?: boolean }) {
  const { shown, show, viewRef } = useDropdownAt<string>()
  return (
    <>
      {["BTC", "ETH"].map((coin) => (
        <button
          key={coin}
          type="button"
          onClick={(event) => show(coin, event.currentTarget)}
        >
          {coin}
        </button>
      ))}
      {shown && !gone ? (
        <DropdownAt
          key={shown.nth}
          spot={shown.spot}
          viewRef={viewRef}
          label={`${shown.what} position`}
          onClose={shown.close}
        >
          <DropdownView
            title={`Close ${shown.what}`}
            back={false}
            dirty={dirty}
            onLeave={shown.close}
          >
            <input aria-label="Amount" />
          </DropdownView>
        </DropdownAt>
      ) : null}
    </>
  )
}

const box = () => document.querySelector('[data-slot="popover-content"]')
/** A mouse click on a row's button, press and all. */
const clickRow = (coin: string, detail = 1) =>
  act(async () => {
    const button = [...host.querySelectorAll("button")].find(
      (one) => one.textContent === coin
    )!
    button.dispatchEvent(
      new MouseEvent("pointerdown", { bubbles: true, button: 0 })
    )
    button.dispatchEvent(new MouseEvent("click", { bubbles: true, detail }))
    await new Promise((done) => setTimeout(done, 5))
  })

it("opens one dropdown for whichever row was clicked, and a second click on its button closes it", async () => {
  await act(async () => root.render(<Rows />))
  await clickRow("BTC")
  expect(box()?.textContent).toContain("Close BTC")
  // The box has the keyboard, not the amount: a held Enter lands on nothing.
  expect(document.activeElement).toBe(box())
  await clickRow("ETH")
  expect(document.querySelectorAll('[data-slot="popover-content"]')).toHaveLength(1)
  expect(box()?.textContent).toContain("Close ETH")
  // The tail of a double-click leaves it open.
  await clickRow("ETH", 2)
  expect(box()?.textContent).toContain("Close ETH")
  await clickRow("ETH")
  expect(box()).toBeNull()
})

it("keeps typed work when another row's button is clicked, and closes when its row is gone", async () => {
  await act(async () => root.render(<Rows dirty />))
  await clickRow("BTC")
  await clickRow("ETH")
  expect(box()?.textContent).toContain("Close BTC")
  await act(async () => root.render(<Rows gone />))
  expect(box()).toBeNull()
  // Nothing is left holding it, so the next one opens.
  await act(async () => root.render(<Rows />))
  await clickRow("ETH")
  expect(box()?.textContent).toContain("Close ETH")
})
