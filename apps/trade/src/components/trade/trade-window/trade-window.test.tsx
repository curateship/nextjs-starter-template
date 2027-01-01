// @vitest-environment jsdom

import { act, useState } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { tradeStatus, TradeWindow, TradeWindowBody, type WindowTrade } from "@/components/trade/trade-window/trade-window"
import { setHidePnl } from "@/lib/trade/hide-pnl"

Object.assign(globalThis, {
  IS_REACT_ACT_ENVIRONMENT: true,
  ResizeObserver: class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
})

const trade = (id: string, made: number): WindowTrade => ({
  id,
  coin: id,
  direction: "long",
  line: "Dec 30",
  result: { words: `${made}%` },
  status: tradeStatus(made),
})
const TRADES = [trade("BTC", 3), trade("ETH", -1), trade("SOL", 2)]

let root: Root
let host: HTMLDivElement
/** Each trade whose chart was asked for, in order. */
let charts: string[]

function Page({ start = null }: { start?: string | null }) {
  const [picked, setPicked] = useState<string | null>(start)
  return (
    <>
      <button id="row" onClick={() => setPicked("BTC")} />
      <TradeWindow trades={TRADES} picked={picked} onPick={setPicked} onClose={() => setPicked(null)} line="Trades of Amy">
        {(id) => {
          if (charts.at(-1) !== id) charts.push(id)
          return <p id="chart">{id}</p>
        }}
      </TradeWindow>
    </>
  )
}

const draw = (page: React.ReactNode) => act(async () => root.render(page))
const press = (key: string) =>
  act(async () => {
    document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }))
  })
const open = () =>
  act(async () => {
    const row = document.querySelector<HTMLElement>("#row")!
    row.focus()
    row.click()
  })
const pickedRow = () => document.querySelector('aside [aria-current="true"]')?.textContent

beforeEach(() => {
  vi.useFakeTimers()
  charts = []
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.useRealTimers()
})

it("steps through the list with the arrow keys, and reads only the chart they stop on", async () => {
  await draw(<Page />)
  await open()
  expect(document.querySelector("#chart")?.textContent).toBe("BTC")
  await press("ArrowDown")
  await press("ArrowDown")
  await press("ArrowDown")
  expect(pickedRow()).toContain("SOL")
  await act(async () => vi.advanceTimersByTime(300))
  expect(document.querySelector("[role=dialog] h2")?.textContent).toBe("SOL long")
  expect(charts).toEqual(["BTC", "SOL"])
})

it("shuts on Escape, back to what opened it", async () => {
  await draw(<Page />)
  await open()
  await press("ArrowDown")
  await press("Escape")
  await act(async () => vi.advanceTimersByTime(300))
  expect(document.querySelector("[role=dialog]")).toBeNull()
  expect(document.activeElement?.id).toBe("row")
})

it("opens a trade from a link though the list hasn't got it", async () => {
  await draw(<Page start="DOGE" />)
  expect(document.querySelector("#chart")?.textContent).toBe("DOGE")
  expect(pickedRow()).toBeUndefined()
  await press("ArrowDown")
  expect(pickedRow()).toContain("BTC")
})

it("blurs what your own trades made while Hide profit and loss is on, and never a trader's", async () => {
  const page = (ownMoney: boolean) => (
    <TradeWindow trades={TRADES} picked="BTC" onPick={() => {}} onClose={() => {}} line="Journal" ownMoney={ownMoney}>
      {() => (
        <TradeWindowBody
          figures={[
            { label: "Made / lost", value: "+3%, +$9", hideable: ownMoney },
            { label: "In at", value: "$100" },
          ]}
        >
          {null}
        </TradeWindowBody>
      )}
    </TradeWindow>
  )
  const blurred = () => [...document.querySelectorAll("[role=dialog] span.select-none")].map((one) => one.textContent)
  setHidePnl(true)
  await draw(page(true))
  expect(blurred()).toEqual(["3%", "-1%", "2%", "+3%, +$9"])
  await draw(page(false))
  expect(blurred()).toEqual([])
  setHidePnl(false)
})
