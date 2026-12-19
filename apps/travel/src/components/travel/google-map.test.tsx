// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, expect, it, vi } from "vitest"

import { GoogleMap } from "@/components/travel/google-map"

vi.mock("@/components/travel/use-travel-services", () => ({ useTravelServices: () => ({ mapsKey: "key", ready: true }) }))
vi.mock("sonner", () => ({ toast: { error: vi.fn(() => "toast-1"), dismiss: vi.fn() } }))

const host = document.createElement("div")
document.body.append(host)
const root = createRoot(host)

afterEach(() => {
  act(() => root.unmount())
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
