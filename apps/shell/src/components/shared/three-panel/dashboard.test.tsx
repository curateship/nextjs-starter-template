// @vitest-environment jsdom

import * as React from "react"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { expect, it, vi } from "vitest"

const drawn = vi.hoisted(() => ({ panels: null as null | { layoutKey: string; middle: { bare: boolean }; right?: unknown } }))
vi.mock("@/components/shared/three-panels", async (original) => ({
  ...(await original<object>()),
  ThreePanels: (panels: never) => {
    drawn.panels = panels
    return null
  },
}))

import { ThreePanelDashboard } from "@/components/shared/three-panel/dashboard"
import { panelLayoutKey } from "@/lib/layout/panel-layout"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

/** What the frame draws for a list that says this of itself. */
async function frameOf(section: string, place: { bare: boolean; hasRight: boolean } | null) {
  const root = createRoot(document.createElement("div"))
  const dash = { section, search: {}, showing: true, read: null, widgets: { layout: null }, menu: { openAt: () => {} }, place, api: {} }
  const props = { dash, title: "T", placeKey: "k", sectionLabel: "L", rows: [], offer: {}, appBlocks: [], recordLabel: "Flow", addLabel: "New" }
  await act(async () => root.render(React.createElement(ThreePanelDashboard as never, { ...props, onPick: () => {}, overview: () => null } as never)))
  const { layoutKey, middle, right } = drawn.panels!
  await act(async () => root.unmount())
  return { layoutKey, bare: middle.bare, right: Boolean(right) }
}

it("draws a list on a card beside its record, unless the list says otherwise", async () => {
  const usual = { layoutKey: panelLayoutKey.dashboards, bare: false, right: true }
  expect(await frameOf("flows", null)).toEqual(usual)
  expect(await frameOf("flows", { bare: false, hasRight: true })).toEqual(usual)
  // A flow's builder: its own panels straight on the page, then its node's panel beside them.
  expect(await frameOf("flows", { bare: true, hasRight: true })).toEqual({ ...usual, bare: true })
  expect(await frameOf("flows", { bare: true, hasRight: false })).toEqual({ layoutKey: panelLayoutKey.dashboardsOverview, bare: true, right: false })
  expect(await frameOf("overview", null)).toEqual({ layoutKey: panelLayoutKey.dashboardsOverview, bare: true, right: false })
})
