// @vitest-environment jsdom

import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { RecordCard, RecordCardGrid } from "@/components/content-app/record-cards"
import { NO_PICTURE } from "@/lib/content-app/record-picture"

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

describe("a double click on a project's or flow's card", () => {
  function draw(selecting: boolean) {
    const seen = { entered: [] as string[], picked: [] as string[], ticked: [] as string[] }
    act(() =>
      root.render(
        <RecordCardGrid empty={null}>
          {["first", "second"].map((id) => (
            <RecordCard
              key={id}
              name={id}
              picture={NO_PICTURE}
              open={false}
              onOpen={() => seen.picked.push(id)}
              onEnter={() => seen.entered.push(id)}
              onRightClick={() => {}}
              tick={selecting ? { ticked: false, onToggle: () => seen.ticked.push(id) } : null}
            >
              facts
            </RecordCard>
          ))}
        </RecordCardGrid>
      )
    )
    const [first, second] = host.querySelectorAll("button[aria-pressed]")
    return { seen, first, second }
  }
  const send = (target: Element, type: string, detail: number) => act(() => void target.dispatchEvent(new MouseEvent(type, { bubbles: true, detail })))

  it("goes into the card first clicked when the panel slides another one under the mouse", () => {
    const { seen, first, second } = draw(false)
    send(first, "click", 1)
    send(second, "click", 2)
    send(second, "dblclick", 2)
    expect(seen).toEqual({ entered: ["first"], picked: ["first"], ticked: [] })
  })

  it("only ticks while Select is on", () => {
    const { seen, first } = draw(true)
    send(first, "click", 1)
    send(first, "click", 2)
    send(first, "dblclick", 2)
    expect(seen).toEqual({ entered: [], picked: [], ticked: ["first", "first"] })
  })
})
