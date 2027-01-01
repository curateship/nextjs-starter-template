import * as React from "react"
import { CopyPlusIcon, Loader2Icon, RefreshCwIcon } from "lucide-react"

import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { FoldingMenu, MenuAction } from "@/components/shared/folding-menu"

/**
 * Run again's two choices (Tyler, 5 Dec 2026: "2 options when pressing rerun.
 * Refresh everything or just get new ones"). Get new videos reads the channel
 * only until the first video the tally has, so the older ones keep the
 * numbers they had; Refresh everything reads every video again. The button
 * reads "Running…" while either runs.
 */
export function RunAgainMenu({ running, onRun }: { running: boolean; onRun: (newOnly: boolean) => void }) {
  const [open, setOpen] = React.useState(false)
  const pick = (newOnly: boolean) => () => {
    setOpen(false)
    onRun(newOnly)
  }
  return (
    <FoldingMenu
      label="Run again"
      fit
      open={open}
      onOpenChange={setOpen}
      trigger={
        <DashboardToolbarButton type="button" disabled={running} aria-label="Run again">
          {running ? <Loader2Icon className="size-4 animate-spin" /> : <RefreshCwIcon className="size-4" />}
          <span className="@max-3xl:sr-only">{running ? "Running…" : "Run again"}</span>
        </DashboardToolbarButton>
      }
    >
      <MenuAction icon={<CopyPlusIcon className="size-4" />} onClick={pick(true)}>
        Get new videos
      </MenuAction>
      <MenuAction icon={<RefreshCwIcon className="size-4" />} onClick={pick(false)}>
        Refresh everything
      </MenuAction>
    </FoldingMenu>
  )
}
