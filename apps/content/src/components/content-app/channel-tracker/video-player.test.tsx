// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeAll, beforeEach, expect, it } from "vitest"

import { useWatchVideo, VideoPopupProvider } from "@/components/content-app/channel-tracker/video-player"

let root: Root
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
beforeEach(() => {
  const host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  document.body.innerHTML = ""
})

function List({ sample = false }: { sample?: boolean }) {
  const watch = useWatchVideo(sample)
  return <button onClick={() => watch({ id: "a1", kind: "long", title: "Rain walk" })}>Watch</button>
}
/** `layout` stands for the three panels, drawn again from the start when the page passes 1280px. */
const show = (layout: string, place: string, sample = false) =>
  act(async () =>
    root.render(
      <VideoPopupProvider place={place}>
        <List key={layout} sample={sample} />
      </VideoPopupProvider>
    )
  )
const press = () => act(async () => document.querySelector("button")!.click())
const player = () => document.querySelector("[role=dialog] iframe")

it("keeps the very same player when full screen makes the page draw its panels again", async () => {
  await show("narrow", "tally")
  await press()
  const before = player()
  expect(before).not.toBeNull()
  await show("wide", "tally")
  expect(player()).toBe(before)
  await show("narrow", "tally")
  expect(player()).toBe(before)
})

it("closes when the page goes to another list, and stays closed on the way back", async () => {
  await show("wide", "tally")
  await press()
  await show("wide", "months")
  expect(document.querySelector("[role=dialog][data-state=open]")).toBeNull()
  await show("wide", "tally")
  expect(document.querySelector("[role=dialog][data-state=open]")).toBeNull()
})

it("says a sample has nothing to play", async () => {
  await show("wide", "tally", true)
  await press()
  expect(player()).toBeNull()
  expect(document.querySelector("[role=dialog]")?.textContent).toContain("A sample has nothing to play.")
})
