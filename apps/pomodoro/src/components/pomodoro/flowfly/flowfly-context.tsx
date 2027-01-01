import * as React from "react"

import type { CrmFrame } from "@/components/crm/crm-frame"
import type { FlowflyLoaded } from "@/lib/pomodoro/flowfly-load"
import type { FlowflySearch, FlowflyTab } from "@/lib/pomodoro/flowfly-search"

/** What the Flowfly dashboard hands the list showing: which tab it is, its address, and where it draws. */
export type FlowflyTabFrame = {
  tab: FlowflyTab
  search: FlowflySearch
  /** What the route read. A new one means something changed. */
  loaded: FlowflyLoaded
  frame: CrmFrame
  /** Reads the list and the counts again. */
  onChanged: () => Promise<unknown>
  /** The list whose New form is open, when the left panel's + opened it. */
  adding: FlowflyTab | null
  onAdding: (tab: FlowflyTab | null) => void
}

const TabFrame = React.createContext<FlowflyTabFrame | null>(null)

export const FlowflyTabProvider = TabFrame.Provider

export function useFlowflyTab(): FlowflyTabFrame {
  const value = React.useContext(TabFrame)
  if (!value) throw new Error("A Flowfly list is drawn outside the Flowfly dashboard.")
  return value
}
