// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, expect, it, vi } from "vitest"

import { GoogleMap } from "@/components/travel/google-map"

vi.mock("@/components/travel/use-travel-services", () => ({ useTravelServices: () => ({ mapsKey: "key", ready: true }) }))
vi.mock("sonner", () => ({ toast: { error: vi.fn(() => "toast-1"), dismiss: vi.fn() } }))

const host = document.createElement("div")
document.body.append(host)
let root = createRoot(host)

afterEach(() => {
  act(() => root.unmount())
  root = createRoot(host)
  delete window.google
})

// Travel polish 3, part 24: both ways a load can fail are forgotten, so Try again loads Google Maps afresh.
it("says Google Maps didn't load, and Try again draws the map with no reload", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const script = () => document.head.querySelector<HTMLScriptElement>('script[src*="maps.googleapis.com"]')
  const retry = () => [...host.querySelectorAll("button")].find((each) => each.textContent === "Try again")
  await act(async () => root.render(<GoogleMap pins={[]} onPick={() => {}} emptyText="Nothing here." />))

  await act(async () => void script()!.dispatchEvent(new Event("error")))
  expect(host.textContent).toContain("Google Maps didn't load.")
  expect(script()).toBeNull()

  // It loads this time, with no Google Maps in it.
  await act(async () => retry()!.click())
  await act(async () => void script()!.dispatchEvent(new Event("load")))
  expect(retry()).toBeDefined()

  await act(async () => retry()!.click())
  const Map = vi.fn(function () {})
  window.google = { maps: { Map, LatLngBounds: vi.fn(function () {}) } } as never
  await act(async () => void script()!.dispatchEvent(new Event("load")))
  expect(Map).toHaveBeenCalledTimes(1)
  expect(retry()).toBeUndefined()
  expect(host.querySelector('[aria-label="Map"]')).not.toBeNull()
})

// Travel features 6, part 11: each map drawn is a paid load, so opening a card only changes its pin.
it("makes the open card's pin bigger and over the others, without drawing the map again", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const made: { title: string; setIcon: ReturnType<typeof vi.fn>; setZIndex: ReturnType<typeof vi.fn> }[] = []
  const Map = vi.fn(function () { return { fitBounds: () => {} } })
  const Marker = vi.fn(function (options: { title: string }) {
    const marker = { title: options.title, addListener: () => {}, setMap: () => {}, setIcon: vi.fn(), setZIndex: vi.fn() }
    made.push(marker)
    return marker
  })
  window.google = { maps: { Map, Marker, LatLngBounds: vi.fn(function () { return { extend: () => {} } }), SymbolPath: { CIRCLE: 0 } } } as never
  const pins = ["a", "b"].map((id, index) => ({ id, title: id, lat: 35 + index, lng: 139 }))
  const draw = (openId?: string) =>
    act(async () => root.render(<GoogleMap pins={pins} openId={openId} onPick={() => {}} emptyText="Nothing here." />))

  await draw("a")
  expect(made[0].setIcon).toHaveBeenLastCalledWith(expect.objectContaining({ scale: 17 }))
  expect(made[1].setIcon).not.toHaveBeenCalled()

  await draw("b")
  expect(made[0].setIcon).toHaveBeenLastCalledWith(expect.objectContaining({ scale: 11 }))
  expect(made[0].setZIndex).toHaveBeenLastCalledWith(null)
  expect(made[1].setIcon).toHaveBeenLastCalledWith(expect.objectContaining({ scale: 17 }))
  expect(made[1].setZIndex).toHaveBeenLastCalledWith(3)
  expect(Map).toHaveBeenCalledTimes(1)
})
