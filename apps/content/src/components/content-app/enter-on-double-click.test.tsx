// @vitest-environment jsdom

import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { EnterOnDoubleClick, rowMark } from "@/components/content-app/enter-on-double-click"
import { SideTogglesProvider } from "@/components/shared/three-panels"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>

beforeEach(() => {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

/** A double click as a browser sends it: two presses, then the double click. */
const doubleClick = (element: Element | null) => {
  element?.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }))
  element?.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 2 }))
  element?.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, detail: 2 }))
}

// Tyler, 28 Nov 2026: "clicking on content once opens up the right panel and double click goes to the editor".
describe("a double click on a Content row", () => {
  it("goes into the row it landed on, never through the row's own buttons, and not on a row with no mark", () => {
    const entered: string[] = []
    act(() =>
      root.render(
        <EnterOnDoubleClick onEnter={(id) => entered.push(id)}>
          <table>
            <tbody>
              <tr>
                <td>
                  <span {...rowMark("flow-1")}>Transcript to video</span>
                </td>
                <td>
                  <button type="button">Delete</button>
                </td>
              </tr>
              <tr>
                <td>An Archive item</td>
              </tr>
            </tbody>
          </table>
        </EnterOnDoubleClick>
      )
    )
    const cells = host.querySelectorAll("td")
    act(() => void doubleClick(cells[0]))
    act(() => void doubleClick(host.querySelector("button")))
    act(() => void doubleClick(cells[2]))
    expect(entered).toEqual(["flow-1"])
  })
})

const press = (element: Element | null, detail = 1) => element?.dispatchEvent(new MouseEvent("click", { bubbles: true, detail }))

// Misc 3, 29 Nov 2026: "If a row is already selected, clicking on the row again load its page".
describe("a press on a Content row", () => {
  function draw(entered: string[], pressed: string[], ticking = false) {
    act(() =>
      root.render(
        <EnterOnDoubleClick onEnter={(id) => entered.push(id)}>
          <table>
            <tbody>
              <tr aria-current="true" onClick={() => pressed.push("open")}>
                <td>
                  <span {...rowMark("open-row")}>Already open</span>
                </td>
                <td>{ticking ? <span role="checkbox" aria-checked="false" /> : <button type="button">Delete</button>}</td>
              </tr>
              <tr onClick={() => pressed.push("other")}>
                <td>
                  <span {...rowMark("other-row")}>Not open</span>
                </td>
              </tr>
            </tbody>
          </table>
        </EnterOnDoubleClick>
      )
    )
  }

  it("goes into the row already open, and only shows any other row", () => {
    const entered: string[] = []
    const pressed: string[] = []
    draw(entered, pressed)
    const cells = host.querySelectorAll("td")
    act(() => void press(cells[0]))
    act(() => void press(cells[2]))
    // Its own button stays its own, and a double click's second press is the double click's.
    act(() => void press(host.querySelector("button")))
    act(() => void press(cells[0], 2))
    expect(entered).toEqual(["open-row"])
    expect(pressed).toEqual(["other", "open", "open"])
  })

  it("leaves the open row to a shut right panel, and a double click still goes in once (Tyler, 27 Dec 2026)", () => {
    const entered: string[] = []
    act(() =>
      root.render(
        <SideTogglesProvider value={{ left: () => {}, right: () => {}, leftCollapsed: false, rightCollapsed: true }}>
          <EnterOnDoubleClick onEnter={(id) => entered.push(id)}>
            <table>
              <tbody>
                <tr aria-current="true">
                  <td>
                    <span {...rowMark("open-row")}>Already open</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </EnterOnDoubleClick>
        </SideTogglesProvider>
      )
    )
    const cell = host.querySelector("td")
    act(() => void press(cell))
    expect(entered).toEqual([])
    act(() => void doubleClick(cell))
    expect(entered).toEqual(["open-row"])
  })

  it("goes into the row first pressed when another is under the second press, which that row never hears", () => {
    const entered: string[] = []
    const pressed: string[] = []
    draw(entered, pressed)
    const [open, , other] = host.querySelectorAll("td")
    act(() => void press(other))
    act(() => void press(open, 2))
    act(() => void open.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, detail: 2 })))
    expect(entered).toEqual(["other-row"])
    expect(pressed).toEqual(["other"])
  })

  it("goes into the open row once on a double click, not twice", () => {
    const entered: string[] = []
    draw(entered, [])
    const cell = host.querySelectorAll("td")[0]
    act(() => void press(cell))
    act(() => void press(cell, 2))
    act(() => void cell.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, detail: 2 })))
    expect(entered).toEqual(["open-row"])
  })

  it("keeps a double click's second press from the row once the first went in", () => {
    const entered: string[] = []
    const pressed: string[] = []
    draw(entered, pressed)
    const cell = host.querySelectorAll("td")[0]
    act(() => void press(cell))
    act(() => void press(cell, 2))
    expect(entered).toEqual(["open-row"])
    expect(pressed).toEqual([])
  })

  it("never goes in while Select is on, when a press ticks the row", () => {
    const entered: string[] = []
    const pressed: string[] = []
    draw(entered, pressed, true)
    act(() => void press(host.querySelectorAll("td")[0]))
    expect(entered).toEqual([])
    expect(pressed).toEqual(["open"])
  })
})

// Tyler, 2 Dec 2026: YT Channel Tracker's Projects table goes into a project on its open row's first press,
// and the project's channels draw under the pointer before the second.
describe("a list drawn between a double click's two presses", () => {
  it("takes neither the second press nor the double click", () => {
    const entered: string[] = []
    const pressed: string[] = []
    act(() =>
      root.render(
        <EnterOnDoubleClick onEnter={(id) => entered.push(id)}>
          <table>
            <tbody>
              <tr aria-current="true" onClick={() => pressed.push("channel")}>
                <td>
                  <span {...rowMark("channel-1")}>A channel</span>
                </td>
              </tr>
            </tbody>
          </table>
        </EnterOnDoubleClick>
      )
    )
    const cell = host.querySelector("td")
    act(() => void cell?.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 2 })))
    act(() => void cell?.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, detail: 2 })))
    expect(entered).toEqual([])
    expect(pressed).toEqual([])
    // Its own next double click still goes in.
    act(() => void doubleClick(cell))
    expect(entered).toEqual(["channel-1"])
  })
})
