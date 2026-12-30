import * as React from "react"
import { NodeViewWrapper } from "@tiptap/react"
import { Trash2Icon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"

/** What every block of a post's editor is made of (`post-editor-nodes.tsx`, `post-person-node.tsx`). */

/**
 * One of a block's values. It is written into the copied HTML too, so a block
 * that is cut and pasted, or dragged to another tab, keeps what it holds. What
 * comes back is cleaned with everything else when the post saves.
 */
function kept(name: string, fallback: unknown) {
  const attribute = `data-${name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`
  return {
    default: fallback,
    parseHTML: (element: HTMLElement) => {
      try {
        const value: unknown = JSON.parse(element.getAttribute(attribute) ?? "null")
        // Only the kind of value this one holds, so a page's own markup can't break the block that draws it.
        const same = fallback === null || (typeof value === typeof fallback && Array.isArray(value) === Array.isArray(fallback))
        return value === null || !same ? fallback : value
      } catch {
        return fallback
      }
    },
    renderHTML: (attributes: Record<string, unknown>) => ({ [attribute]: JSON.stringify(attributes[name] ?? null) }),
  }
}

/** Every value of a block, from what each one starts as. */
export function values(starts: Record<string, unknown>) {
  return () => Object.fromEntries(Object.entries(starts).map(([name, start]) => [name, kept(name, start)]))
}

export function Block({
  selected,
  className,
  children,
}: {
  selected: boolean
  className?: string
  children: React.ReactNode
}) {
  return (
    <NodeViewWrapper
      data-post-block=""
      data-drag-handle=""
      className={cn("my-3 overflow-hidden rounded-lg border bg-card text-sm leading-normal", selected && "ring-2 ring-ring", className)}
    >
      {children}
    </NodeViewWrapper>
  )
}

/** The grey row at a block's foot: its own controls, and the bin last. */
export function BlockFoot({ label, onRemove, children }: { label: string; onRemove: () => void; children?: React.ReactNode }) {
  return (
    <div contentEditable={false} className="flex min-h-10 flex-wrap items-center gap-2 border-t bg-muted/40 px-2 py-1">
      {children}
      <Tooltip>
        <TooltipTrigger asChild>
          <Button type="button" variant="ghost" size="icon-sm" className="ml-auto" aria-label={label} onClick={onRemove}>
            <Trash2Icon className="size-4" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>{label}</TooltipContent>
      </Tooltip>
    </div>
  )
}

export function Kind({ children }: { children: React.ReactNode }) {
  return <span className="px-1 text-xs text-muted-foreground">{children}</span>
}
