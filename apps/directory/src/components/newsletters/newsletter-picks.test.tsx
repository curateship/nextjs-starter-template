// @vitest-environment jsdom

import { act } from "react"
import { createRoot } from "react-dom/client"
import { expect, it, vi } from "vitest"

const api = vi.hoisted(() => ({ set: vi.fn(async () => {}), read: vi.fn(async () => ({ a: "in", b: "out" })) }))
vi.mock("@/lib/api/newsletters/picks", () => ({
  loadNewsletterPicks: api.read,
  setNewsletterPicks: api.set,
}))

import { NewsletterPickLine, useNewsletterPicks } from "@/components/newsletters/newsletter-picks"
import type { SelectedMenuControls } from "@/components/shared/mass-select"
import { PropertyRows } from "@/components/shared/property-rows"
import { TooltipProvider } from "@/components/ui/tooltip"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

const menu = { close: () => {}, step: () => {} } as unknown as SelectedMenuControls

function Menu({ ids }: { ids: string[] }) {
  return useNewsletterPicks("people").pick(ids).content(menu)
}

/** The Newsletters page of the "N selected" menu (task newsletters/01, Part 33). */
it("offers each way back only for the records that have it, and changes only those", async () => {
  const container = document.body.appendChild(document.createElement("div"))
  const root = createRoot(container)
  const labels = () => [...container.querySelectorAll("button")].map((button) => button.textContent)
  const click = (label: string) => act(async () => [...container.querySelectorAll("button")].find((button) => button.textContent === label)!.click())

  await act(async () => root.render(<Menu ids={["c"]} />))
  expect(labels()).toEqual(["Put in the next newsletter", "Keep out of newsletters"])

  await act(async () => root.render(<Menu ids={["a", "b", "c"]} />))
  expect(labels()).toEqual(["Put in the next newsletter", "Not in the next newsletter", "Keep out of newsletters", "Allow in newsletters"])
  await click("Not in the next newsletter")
  expect(api.set).toHaveBeenLastCalledWith("people", ["a"], null)
  await click("Allow in newsletters")
  expect(api.set).toHaveBeenLastCalledWith("people", ["b"], null)
  expect(labels()).toEqual(["Put in the next newsletter", "Keep out of newsletters"])
  await click("Keep out of newsletters")
  expect(api.set).toHaveBeenLastCalledWith("people", ["a", "b", "c"], "out")
  await act(async () => root.unmount())
})

/** The picks are read once, by the open record or by the list beside it, whichever is drawn first. */
it("reads the picks for an open record by itself, and once beside a list that reads them too", async () => {
  api.read.mockClear()
  const container = document.body.appendChild(document.createElement("div"))
  const root = createRoot(container)
  await act(async () =>
    root.render(
      <TooltipProvider>
        <PropertyRows><NewsletterPickLine kind="jobs" id="a" /></PropertyRows>
      </TooltipProvider>
    )
  )
  expect(container.textContent).toContain("Goes in the next one")
  expect(api.read).toHaveBeenCalledTimes(1)

  function ListAndRecord() {
    useNewsletterPicks("events")
    return <PropertyRows><NewsletterPickLine kind="events" id="b" /></PropertyRows>
  }
  await act(async () =>
    root.render(
      <TooltipProvider>
        <ListAndRecord />
      </TooltipProvider>
    )
  )
  expect(container.textContent).toContain("Kept out")
  expect(api.read).toHaveBeenCalledTimes(2)
  await act(async () => root.unmount())
})
