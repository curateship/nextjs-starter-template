// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { SavedField } from "@/components/project/settings-rows"
import { TooltipProvider } from "@/components/ui/tooltip"
import { useKeptDates } from "@/lib/project/use-kept-dates"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
vi.mock("@/components/shell/shell-layout", () => ({ useShellRuntime: () => ({}), useOptionalShellRuntime: () => null }))

let root: ReturnType<typeof createRoot>
beforeEach(() => {
  vi.useFakeTimers()
  localStorage.clear()
  const host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  document.body.innerHTML = ""
  vi.useRealTimers()
})
const render = (node: React.ReactNode) => act(async () => root.render(<TooltipProvider>{node}</TooltipProvider>))
const wait = () => act(async () => void (await vi.advanceTimersByTimeAsync(2000)))

describe("a typed setting that saves itself", () => {
  const box = () => document.querySelector<HTMLInputElement>("#title")!
  const type = (words: string) =>
    act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(box(), words)
      box().dispatchEvent(new Event("input", { bubbles: true }))
    })
  const field = (onSave: (value: string) => Promise<unknown>, saved = "Designer") => (
    <SavedField id="title" label="Job title" saved={saved} wrong={(value) => (value ? null : "Type a title.")} onSave={onSave} />
  )

  it("saves once the typing stops", async () => {
    const onSave = vi.fn(async () => undefined)
    await render(field(onSave))
    await type("Copywriter")
    expect(onSave).not.toHaveBeenCalled()
    await wait()
    expect(onSave).toHaveBeenCalledExactlyOnceWith("Copywriter")
  })

  it("turns red with the reason and saves nothing while it can't be saved", async () => {
    const onSave = vi.fn(async () => undefined)
    await render(field(onSave))
    await type("")
    await wait()
    expect(onSave).not.toHaveBeenCalled()
    expect(box().getAttribute("aria-invalid")).toBe("true")
    expect(document.querySelector("[role=alert]")?.textContent).toBe("Type a title.")
  })

  it("throws away what was typed when Escape shuts it", async () => {
    const onSave = vi.fn(async () => undefined)
    await render(field(onSave))
    await type("Copywri")
    await act(async () => void box().dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })))
    await render(null)
    await wait()
    expect(onSave).not.toHaveBeenCalled()
  })

  it("puts back what was there when Escape comes after a save", async () => {
    const onSave = vi.fn(async () => undefined)
    await render(field(onSave))
    await type("Copywriter")
    await wait()
    await act(async () => void box().dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })))
    await render(null)
    expect(onSave).toHaveBeenLastCalledWith("Designer")
  })
})

describe("the dates a Calendar last showed", () => {
  function Month({ today }: { today: string }) {
    const [month, show] = useKeptDates("calendar", today, today.slice(0, 7))
    return <button onClick={() => show("2099-08")}>{month}</button>
  }
  const shown = () => document.querySelector("button")!.textContent

  it("come back the same day, and start at today the next", async () => {
    await render(<Month today="2099-03-31" />)
    expect(shown()).toBe("2099-03")
    await act(async () => document.querySelector("button")!.click())
    await render(null)
    await render(<Month today="2099-03-31" />)
    expect(shown()).toBe("2099-08")
    await render(null)
    await render(<Month today="2099-04-01" />)
    expect(shown()).toBe("2099-04")
  })
})
