import * as React from "react"

import {
  DropdownMenuItem,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu"
import { BROADCAST_BLOCK_ICONS } from "@/lib/broadcasts/block-icons"
import {
  BROADCAST_BLOCK_KINDS,
  BROADCAST_BLOCK_META,
  type AppEmailBlockEntry,
  type EmailBlockPick,
} from "@/lib/broadcasts/blocks"

/**
 * The rows of every menu that adds a block to an email: the entries this
 * email's owner offers under their own headings, then the shell's six.
 */
export function EmailBlockItems({
  appBlocks,
  heading = false,
  onPick,
}: {
  appBlocks: readonly AppEmailBlockEntry[]
  /** "Email blocks" over the six even when they are the whole list. */
  heading?: boolean
  onPick: (pick: EmailBlockPick) => void
}) {
  const groups = [...new Set(appBlocks.map((entry) => entry.group))]
  return (
    <>
      {groups.map((group) => (
        <React.Fragment key={group}>
          <Heading>{group}</Heading>
          {appBlocks
            .filter((entry) => entry.group === group)
            .map((entry) => (
              <Row key={entry.key} icon={entry.icon} label={entry.label} onSelect={() => onPick(entry)} />
            ))}
        </React.Fragment>
      ))}
      {heading || groups.length > 0 ? <Heading>Email blocks</Heading> : null}
      {BROADCAST_BLOCK_KINDS.map((kind) => (
        <Row
          key={kind}
          icon={BROADCAST_BLOCK_ICONS[kind]}
          label={BROADCAST_BLOCK_META[kind].name}
          onSelect={() => onPick(kind)}
        />
      ))}
    </>
  )
}

/** Room over every group but the first keeps the sections apart (Tyler, 31 Dec 2026). */
function Heading({ children }: { children: React.ReactNode }) {
  return <DropdownMenuLabel className="not-first:mt-3">{children}</DropdownMenuLabel>
}

function Row({
  icon: Icon,
  label,
  onSelect,
}: {
  icon: React.ComponentType<{ className?: string }>
  label: string
  onSelect: () => void
}) {
  return (
    <DropdownMenuItem onSelect={onSelect}>
      <Icon className="size-4 text-muted-foreground" />
      {label}
    </DropdownMenuItem>
  )
}
