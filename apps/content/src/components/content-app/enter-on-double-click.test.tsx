// @vitest-environment jsdom

import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { EnterOnDoubleClick, rowMark } from "@/components/content-app/enter-on-double-click"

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

const doubleClick = (element: Element | null) => element?.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }))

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
