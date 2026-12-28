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

// Travel polish 6, part 1: each map made is a paid load, so a change swaps its pins and lines on the one map.
it("makes one map however often its pins change, and moves only when a pin comes, goes or moves", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const map = { fitBounds: vi.fn(), setCenter: vi.fn(), setZoom: vi.fn() }
  const Map = vi.fn(function () { return map })
  const onMap = new Set<string>()
  const Marker = vi.fn(function ({ title }: { title: string }) {
    onMap.add(title)
    return { addListener: () => {}, setMap: () => onMap.delete(title), setIcon: () => {}, setZIndex: () => {} }
  })
  window.google = { maps: { Map, Marker, LatLngBounds: vi.fn(function () { return { extend: () => {} } }), SymbolPath: { CIRCLE: 0 } } } as never
  const pin = (id: string, lat: number, title = id) => ({ id, title, lat, lng: 139 })
  const draw = (pins: ReturnType<typeof pin>[]) =>
    act(async () => root.render(<GoogleMap pins={pins} onPick={() => {}} emptyText="Nothing here." />))

  await draw([pin("a", 35), pin("b", 36), pin("c", 37)])
  expect(map.fitBounds).toHaveBeenCalledTimes(1)

  // A new name and a new order swap the pins and leave the view alone.
  await draw([pin("b", 36), pin("a", 35, "Asakusa"), pin("c", 37)])
  expect([...onMap].sort()).toEqual(["Asakusa", "b", "c"])
  expect(map.fitBounds).toHaveBeenCalledTimes(1)

  await draw([pin("a", 35, "Asakusa"), pin("b", 36)])
  expect(map.fitBounds).toHaveBeenCalledTimes(2)

  // One pin is centred, and moves the map again when its place changes.
  await draw([pin("a", 35)])
  await draw([pin("a", 40)])
  expect(map.setCenter).toHaveBeenLastCalledWith({ lat: 40, lng: 139 })

  await draw([])
  expect(onMap.size).toBe(0)
  expect(host.textContent).toContain("Nothing here.")
  expect(Map).toHaveBeenCalledTimes(1)
})

// Travel polish 7, part 17: Google takes a map's colours only as it is made, and each map made is a paid load.
it("is made dark on a dark dashboard, and is never made again when the look changes", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const Map = vi.fn(function (_box: HTMLElement, _options: { colorScheme: string }) { return { setCenter: () => {}, setZoom: () => {} } })
  const Marker = vi.fn(function () { return { addListener: () => {}, setMap: () => {}, setIcon: () => {}, setZIndex: () => {} } })
  window.google = { maps: { Map, Marker, SymbolPath: { CIRCLE: 0 } } } as never
  const draw = (title: string) =>
    act(async () => root.render(<GoogleMap pins={[{ id: "a", title, lat: 35, lng: 139 }]} onPick={() => {}} emptyText="Nothing here." />))
  const look = (dark: boolean) => act(async () => void document.documentElement.classList.toggle("dark", dark))
  try {
    await look(true)
    await draw("Tea")
    expect(Map.mock.calls.map(([, options]) => options.colorScheme)).toEqual(["DARK"])
    await look(false)
    await draw("Sake")
    expect(Map).toHaveBeenCalledTimes(1)
    act(() => root.render(null))
    await draw("Tea")
    expect(Map.mock.calls.map(([, options]) => options.colorScheme)).toEqual(["DARK", "LIGHT"])
  } finally {
    document.documentElement.classList.remove("dark")
  }
})

// Travel features 9, part 140: two at one place stand one over the other, and zooming in on two close by brings them down.
it("says the time on a pin, and moves the ones that would cover each other apart at each zoom", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  let zoom = 12
  let zoomed = () => {}
  const removed = vi.fn()
  const Map = vi.fn(function () {
    return { fitBounds: () => {}, getZoom: () => zoom, addListener: (_event: string, run: () => void) => { zoomed = run; return { remove: removed } } }
  })
  const made: { icon: { path: string; labelOrigin: { y: number } }; zIndex: number; label: { text: string } }[] = []
  const Marker = vi.fn(function (options: (typeof made)[number]) {
    made.push(options)
    return { addListener: () => {}, setMap: () => {}, setIcon: (icon: (typeof made)[number]["icon"]) => { options.icon = icon }, setZIndex: (zIndex: number) => { options.zIndex = zIndex } }
  })
  const Point = vi.fn(function (this: object, x: number, y: number) { Object.assign(this, { x, y }) })
  window.google = { maps: { Map, Marker, Point, LatLngBounds: vi.fn(function () { return { extend: () => {} } }), SymbolPath: { CIRCLE: 0 } } } as never
  const pins = [{ id: "a", title: "Tea", label: "9:00", time: true, lat: 35.7, lng: 139.7 }, { id: "b", title: "Lunch", label: "1:00", time: true, lat: 35.7001, lng: 139.7 }]
  await act(async () => root.render(<GoogleMap pins={pins} onPick={() => {}} emptyText="Nothing here." />))
  expect(made.map((pin) => [pin.label.text, pin.icon.labelOrigin.y])).toEqual([["9:00", -18], ["1:00", -42]])
  // The lower one is in front.
  expect(made[0].zIndex).toBeGreaterThan(made[1].zIndex)
  zoom = 20
  act(() => zoomed())
  expect(made.map((pin) => pin.icon.labelOrigin.y)).toEqual([-18, -18])
  await act(async () => root.render(<GoogleMap pins={[]} onPick={() => {}} emptyText="Nothing here." />))
  expect(removed).toHaveBeenCalled()
})
