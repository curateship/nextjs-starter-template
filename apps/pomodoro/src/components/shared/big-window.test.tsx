// @vitest-environment jsdom

import { act, useState } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { BigWindow } from "@/components/shared/big-window"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

let root: Root
let host: HTMLDivElement
const gone = vi.fn()

function Page({ narrowShows }: { narrowShows?: "left" | "middle" }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button id="first">First</button>
      <button id="opens" onClick={() => setOpen(true)}>
        Open
      </button>
      <BigWindow
        open={open}
        onOpenChange={setOpen}
        onGone={gone}
        title="A record"
        line="What it is"
        left={{ label: "The list", content: <p>List</p> }}
        narrowShows={narrowShows}
      >
        <p id="middle">Middle</p>
      </BigWindow>
    </>
  )
}

beforeEach(() => {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  gone.mockReset()
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
})

const open = async () => {
  const button = document.querySelector<HTMLElement>("#opens")!
  await act(async () => {
    button.focus()
    button.click()
  })
}
const settle = () => act(() => new Promise<void>((done) => setTimeout(done, 20)))

it("gives the keyboard back to what opened it, on Escape", async () => {
  await act(async () => root.render(<Page />))
  document.querySelector<HTMLElement>("#first")!.focus()
  await open()
  expect(document.querySelector("[role=dialog]")?.textContent).toContain("A record")
  await act(async () => {
    document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))
  })
  await settle()
  expect(document.querySelector("[role=dialog]")).toBeNull()
  expect(document.activeElement?.id).toBe("opens")
  expect(gone).toHaveBeenCalledTimes(1)
})

it("shows one column at a time in a narrow window, the one named", async () => {
  const shown = () => {
    const left = document.querySelector("aside")!
    const middle = document.querySelector("#middle")!.parentElement!
    return [left, middle].map((one) => !one.classList.contains("hidden"))
  }
  await act(async () => root.render(<Page narrowShows="middle" />))
  await open()
  expect(shown()).toEqual([false, true])
  await act(async () => root.render(<Page narrowShows="left" />))
  expect(shown()).toEqual([true, false])
})
