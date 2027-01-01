import { ImageIcon, ListMusicIcon, MusicIcon, PlusIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import type { FlowflyTab } from "@/lib/pomodoro/flowfly-search"

const CHOICES = [
  { tab: "backgrounds", label: "New background", icon: ImageIcon },
  { tab: "sounds", label: "New sound", icon: MusicIcon },
  { tab: "presets", label: "New room preset", icon: ListMusicIcon },
] as const satisfies readonly { tab: FlowflyTab; label: string; icon: typeof ImageIcon }[]

/** The + in the left panel's header: everything an admin can make here. It opens the list it belongs to, with the form dropped. */
export function FlowflyAdd({ onAdd }: { onAdd: (tab: FlowflyTab) => void }) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="icon" className="size-8" aria-label="New">
          <PlusIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-48">
        {CHOICES.map(({ tab, label, icon: Icon }) => (
          <DropdownMenuItem key={tab} onSelect={() => onAdd(tab)}>
            <Icon />
            {label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
