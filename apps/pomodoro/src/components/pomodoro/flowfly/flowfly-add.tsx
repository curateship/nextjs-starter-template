import * as React from "react"
import { ImageIcon, ListMusicIcon, MusicIcon, PlusIcon } from "lucide-react"

import { FoldingMenu, MenuAction } from "@/components/shared/folding-menu"
import { Button } from "@/components/ui/button"
import type { FlowflyTab } from "@/lib/pomodoro/flowfly-search"

const CHOICES = [
  { tab: "backgrounds", label: "New background", icon: ImageIcon },
  { tab: "sounds", label: "New sound", icon: MusicIcon },
  { tab: "presets", label: "New room preset", icon: ListMusicIcon },
] as const satisfies readonly { tab: FlowflyTab; label: string; icon: typeof ImageIcon }[]

/** The + in the left panel's header: everything an admin can make here. It opens the list it belongs to, with the form dropped. */
export function FlowflyAdd({ onAdd }: { onAdd: (tab: FlowflyTab) => void }) {
  const [open, setOpen] = React.useState(false)
  return (
    <FoldingMenu
      label="New"
      fit
      align="start"
      open={open}
      onOpenChange={setOpen}
      trigger={
        <Button type="button" variant="ghost" size="icon" aria-label="New">
          <PlusIcon />
        </Button>
      }
    >
      {CHOICES.map(({ tab, label, icon: Icon }) => (
        <MenuAction
          key={tab}
          icon={<Icon />}
          onClick={() => {
            setOpen(false)
            onAdd(tab)
          }}
        >
          {label}
        </MenuAction>
      ))}
    </FoldingMenu>
  )
}
