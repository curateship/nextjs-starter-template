import * as React from "react"
import { GlobeIcon, MailIcon, MonitorIcon, PlusIcon, ServerIcon, SmartphoneIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import type { AntiDetectListSection } from "@/lib/anti-detect/search"

/** The lists that have a New button. Bans come from the accounts, and numbers are bought when an app asks for a code. */
export type NewOnAntiDetectSection = Exclude<AntiDetectListSection, "bans" | "numbers">

const ROWS: { section: NewOnAntiDetectSection; label: string; icon: React.ReactNode }[] = [
  { section: "profiles", label: "New profile", icon: <MonitorIcon /> },
  { section: "proxies", label: "New proxy", icon: <GlobeIcon /> },
  { section: "phones", label: "New phone", icon: <SmartphoneIcon /> },
  { section: "emails", label: "New email", icon: <MailIcon /> },
]

/** The + in the left panel's header: each opens its own list with the New form showing, and New rack opens where it is. */
export function NewOnAntiDetect({ onPick, onNewRack }: { onPick: (section: NewOnAntiDetectSection) => void; onNewRack: () => void }) {
  // Run once the menu has gone, so it doesn't take the keyboard back from the form it opened.
  const next = React.useRef<(() => void) | null>(null)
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
          next.current()
          next.current = null
        }}
      >
        {ROWS.map((row) => (
          <DropdownMenuItem key={row.section} onSelect={() => void (next.current = () => onPick(row.section))}>
            {row.icon}
            {row.label}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void (next.current = onNewRack)}>
          <ServerIcon />
          New rack
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
