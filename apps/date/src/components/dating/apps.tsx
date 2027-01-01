import * as React from "react"

import { FoldingMenu, MenuAction } from "@/components/shared/folding-menu"
import type { DatingDashboard } from "@/lib/api/dating/dashboard"
import { appName, type DatingApp } from "@/lib/dating/options"

import { keepFocusOnWhatOpened } from "./keep-focus"
import { appWhyNot, type AppOnDashboard } from "./phone-apps"

/**
 * A button that works one app: Start swiping, and Today's Profiles and Chats.
 * With one app to pick from a click acts at once. With more it drops a small
 * menu with a row per app (Tyler, 23 Dec 2026: "A small menu to pick"), and
 * a row says why its app cannot work now.
 */
export function AppPicker({
  label,
  data,
  apps,
  onPick,
  children,
}: {
  /** What the menu is for, read out by screen readers. */
  label: string
  data: DatingDashboard
  apps: AppOnDashboard[]
  onPick: (app: DatingApp) => void
  /** The button. `onClick` is set when a click acts at once. */
  children: (onClick?: () => void) => React.ReactElement
}) {
  const [open, setOpen] = React.useState(false)
  if (apps.length === 1) return children(() => onPick(apps[0].app))
  return (
    <FoldingMenu label={label} fit open={open} onOpenChange={setOpen} onCloseAutoFocus={keepFocusOnWhatOpened} trigger={children()}>
      {apps.map((item) => {
        const why = appWhyNot(data, item)
        return (
          <MenuAction
            key={item.app}
            icon={null}
            onClick={() => {
              setOpen(false)
              onPick(item.app)
            }}
          >
            {appName(item.app)}
            {why ? <span className="ml-auto pl-6 text-muted-foreground">{why}</span> : null}
          </MenuAction>
        )
      })}
    </FoldingMenu>
  )
}
