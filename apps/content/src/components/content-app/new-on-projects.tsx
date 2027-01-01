import * as React from "react"
import { FolderOpenIcon, PlusIcon, UsersIcon, WorkflowIcon, type LucideIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import type { NewOnProjects } from "@/lib/content-app/start-new"

const ROWS: { list: NewOnProjects; label: string; icon: LucideIcon }[] = [
  { list: "projects", label: "New project", icon: FolderOpenIcon },
  { list: "accounts", label: "New account", icon: UsersIcon },
  { list: "flow", label: "New flow", icon: WorkflowIcon },
]

/** The + in the left panel's header: each row opens its own list with the New form showing. */
export function NewOnProjectsMenu({ onPick }: { onPick: (list: NewOnProjects) => void }) {
  // Run once the menu has gone, so it doesn't take the keyboard back from the form it opened.
  const next = React.useRef<NewOnProjects | null>(null)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="icon" aria-label="New" className="shrink-0">
          <PlusIcon className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="w-48"
        onCloseAutoFocus={(event) => {
          if (!next.current) return
          event.preventDefault()
          onPick(next.current)
          next.current = null
        }}
      >
        {ROWS.map((row) => (
          <DropdownMenuItem
            key={row.list}
            onSelect={() => {
              next.current = row.list
            }}
          >
            <row.icon />
            {row.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
