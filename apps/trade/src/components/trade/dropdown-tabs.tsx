import * as React from "react"
import { Tabs as TabsPrimitive } from "radix-ui"

import { UnderlineTabsTrack, underlineTabClassName } from "@/components/shared/dashboard-tabs"
import { TabsCount } from "@/components/ui/tabs"

/**
 * Tabs inside one of Trade's dropdowns: words over a sliding line, as the ⋮'s
 * own tabs above them are (Tyler, 1 Jan 2027, of Fired and Alert: "should use
 * the underline tab ui"). They sit in the `Tabs` of the lists they switch.
 */
export function DropdownTabsHeader({ action, children }: { action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex h-11 shrink-0 items-stretch gap-3 border-b px-3">
      <div className="flex min-w-0 flex-1">
        <UnderlineTabsTrack>{children}</UnderlineTabsTrack>
      </div>
      {action ? <div className="flex shrink-0 items-center">{action}</div> : null}
    </div>
  )
}

export function DropdownTab({ value, label, count }: { value: string; label: string; count?: number }) {
  return (
    <TabsPrimitive.Trigger value={value} data-slot="dashboard-tab" className={underlineTabClassName}>
      {label}
      {count === undefined ? null : <TabsCount>{count.toLocaleString("en-US")}</TabsCount>}
    </TabsPrimitive.Trigger>
  )
}
