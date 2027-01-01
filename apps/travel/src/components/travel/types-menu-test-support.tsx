import * as React from "react"

import { TabbedMenu } from "@/components/shared/notes/tabbed-menu"
import { ActivityTypesRow } from "@/components/travel/activity-types-menu"
import { TooltipProvider } from "@/components/ui/tooltip"

/** Activity types in a ⋮ like the Trips dashboards', for a test to open. */
export function TypesMenu() {
  return (
    <TooltipProvider>
      <TabbedMenu label="Trips menu" flat tabs={[{ value: "settings", label: "Settings", content: <ActivityTypesRow /> }]} />
    </TooltipProvider>
  )
}

/** Opens the ⋮, then its Activity types row. */
export async function showTypes() {
  const row = () => [...document.body.querySelectorAll("button")].find((each) => each.textContent?.startsWith("Activity types"))
  await React.act(async () => document.body.querySelector<HTMLButtonElement>('[aria-label="Trips menu"]')!.click())
  await React.act(async () => row()!.click())
}
