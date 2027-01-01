import type * as React from "react"

import type { CrmFrame } from "@/components/crm/crm-frame"
import type { ViralDashboardSearch } from "@/lib/viral/dashboard-search"

/** What the Vault, Hooks and Formats are handed by the Projects dashboard's frame. */
export type SectionProps<Data> = {
  data: Data
  search: ViralDashboardSearch
  frame: CrmFrame
  /** Something changed: the counts on the left and the list read again. */
  onChanged: () => Promise<unknown>
  /** The start of the header: Viral's Vault, Hooks and Formats tabs, where the list's own name was. */
  tabs: React.ReactNode
}
