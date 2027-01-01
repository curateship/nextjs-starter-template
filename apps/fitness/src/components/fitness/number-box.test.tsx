// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { CountBox, LengthBox, NumberBox, WeightBox } from "@/components/fitness/number-box"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

const toast = vi.hoisted(() => vi.fn())
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: toast }))

let root: Root
beforeEach(() => {
  root = createRoot(document.body.appendChild(document.createElement("div")))
})
afterEach(() => {
  act(() => root.unmount())
  document.body.innerHTML = ""
  toast.mockReset()
})

const render = (boxes: React.ReactNode) => act(() => root.render(boxes))
const named = <T extends HTMLElement>(name: string) => document.querySelector<T>(`[aria-label="${name}"]`)!
const box = (name: string) => named<HTMLInputElement>(name)
const click = (name: string) => act(() => named(name).click())
const key = (name: string, pressed: string) =>
  act(() => void box(name).dispatchEvent(new KeyboardEvent("keydown", { key: pressed, bubbles: true })))
const leave = (name: string) => act(() => void box(name).dispatchEvent(new FocusEvent("focusout", { bubbles: true })))
function type(name: string, text: string) {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(box(name), text)
    box(name).dispatchEvent(new Event("input", { bubbles: true }))
  })
  leave(name)
}

describe("the number box", () => {
  it("saves a typed number on leaving it, and nothing when it was only opened", () => {
    const save = vi.fn()
    render(<NumberBox label="Sets" value={3} min={1} max={20} onCommit={save} />)
    act(() => box("Sets").focus())
    leave("Sets")
    expect(save).not.toHaveBeenCalled()
    type("Sets", "5")
    expect(save).toHaveBeenCalledWith(5)
  })

  it("goes to the next box on Enter, saving once, and stays on a wrong number", () => {
    const save = vi.fn()
    render(
      <div data-type-through>
        <NumberBox plain label="Kilos" value={3} min={1} max={20} onCommit={save} />
        <NumberBox plain label="Reps" value={8} min={1} max={20} onCommit={save} />
      </div>
    )
    const put = (name: string, text: string) =>
      act(() => {
        box(name).focus()
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(box(name), text)
        box(name).dispatchEvent(new Event("input", { bubbles: true }))
      })
    put("Kilos", "99")
    key("Kilos", "Enter")
    expect(document.activeElement).toBe(box("Kilos"))
    put("Kilos", "5")
    key("Kilos", "Enter")
    expect(document.activeElement).toBe(box("Reps"))
    expect(save.mock.calls).toEqual([[5]])
  })

  it("steps with the buttons and the keys, and says the range at an end", () => {
    const save = vi.fn()
    render(<NumberBox label="Sets" value={19} min={1} max={20} onCommit={save} />)
    click("Sets, one more")
    expect(save).toHaveBeenLastCalledWith(20)
    key("Sets", "ArrowUp")
    expect(save).toHaveBeenCalledTimes(1)
    expect(toast).toHaveBeenCalledWith("Sets go from 1 to 20.")
    key("Sets", "ArrowDown")
    expect(save).toHaveBeenLastCalledWith(19)
  })

  it("never saves a wrong one, and leaves it on screen marked", () => {
    const save = vi.fn()
    render(<NumberBox label="Sets" value={3} min={1} max={20} onCommit={save} />)
    for (const text of ["", "3.5", "99", "abc"]) {
      type("Sets", text)
      expect(box("Sets").value).toBe(text)
      expect(box("Sets").getAttribute("aria-invalid")).toBe("true")
    }
    expect(save).not.toHaveBeenCalled()
    expect(toast).toHaveBeenCalledWith("Sets: type a whole number from 1 to 20.")
  })

  it("leaves a weight in pounds alone until somebody changes it", () => {
    const save = vi.fn()
    render(<WeightBox label="Weight" valueKg={100} unit="lb" stepKg={2.26796185} onCommit={save} />)
    expect(box("Weight").value).toBe("220.5")
    leave("Weight")
    expect(save).not.toHaveBeenCalled()
    click("Weight, one more")
    expect(save.mock.calls[0][0]).toBeCloseTo(102.285, 2)
  })

  it("empties a count, and keeps a height in centimetres", () => {
    const count = vi.fn()
    const height = vi.fn()
    render(
      <>
        <CountBox label="Reps" value={8} onCommit={count} />
        <LengthBox label="Height" kind="height" valueCm={172} unit="lb" onCommit={height} />
      </>
    )
    type("Reps", "")
    expect(count).toHaveBeenCalledWith(null)
    leave("Height")
    expect(height).not.toHaveBeenCalled()
    type("Height", "6 0")
    expect(height.mock.calls[0][0]).toBeCloseTo(182.88)
  })
})
