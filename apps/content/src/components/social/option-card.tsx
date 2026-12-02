import * as React from "react"
import { ChevronDownIcon } from "lucide-react"

import { Checkbox } from "@/components/ui/checkbox"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { FieldLabel } from "@/components/ui/field-label"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

/**
 * A grey card with a tick, its name and hint, and a fold arrow at the right,
 * drawn as Trade's `OptionCard` (`apps/trade/src/components/trade/option-card.tsx`;
 * Tyler, 2 Dec 2026, of YouTube's AI in New post: "Put them in a toggle", then
 * "look like that" with a picture of Trade's Exit card).
 *
 * The tick turns what it holds on and opens it; the arrow folds it away. With
 * the tick off the card has nothing to fold, and a press anywhere on its strip
 * ticks it. Ticked, a press on the strip folds it. The tick, the hint and the
 * arrow keep their own jobs.
 */
export function OptionCard({
  id,
  title,
  hint,
  checked,
  onCheckedChange,
  children,
}: {
  /** The tick's id, which its name is tied to. */
  id: string
  title: string
  hint?: React.ReactNode
  checked: boolean
  onCheckedChange: (next: boolean) => void
  children: React.ReactNode
}) {
  const [open, setOpen] = React.useState(checked)

  return (
    <Collapsible open={checked && open} onOpenChange={setOpen} className="grid gap-4 rounded-lg border bg-muted/30 p-3">
      <div
        className="flex cursor-pointer items-center gap-2"
        onClick={(event) => {
          const target = event.target as Element
          if (target.closest("button, input, label, [role='checkbox']")) return
          // Off, a press anywhere on the strip ticks it and opens it (Tyler, 2 Dec 2026: "clicking the whole body
          // should select it"); on, it folds and unfolds.
          if (!checked) {
            onCheckedChange(true)
            setOpen(true)
            return
          }
          setOpen(!open)
        }}
      >
        <Checkbox
          id={id}
          checked={checked}
          onCheckedChange={(next) => {
            const wanted = next === true
            onCheckedChange(wanted)
            if (wanted) setOpen(true)
          }}
        />
        <FieldLabel htmlFor={id} className="min-w-0 flex-1" hint={hint}>
          {title}
        </FieldLabel>
        {checked ? (
          <CollapsibleTrigger asChild>
            <button
              type="button"
              aria-label={open ? `Hide ${title}` : `Show ${title}`}
              className={cn("group/card shrink-0 cursor-pointer rounded-md text-muted-foreground select-none hover:text-foreground", focusRingInset)}
            >
              <ChevronDownIcon className="size-4 transition-transform duration-200 group-data-[state=closed]/card:-rotate-90" />
            </button>
          </CollapsibleTrigger>
        ) : (
          <ChevronDownIcon aria-hidden className="size-4 shrink-0 -rotate-90 text-muted-foreground/50" />
        )}
      </div>
      <CollapsibleContent className="grid gap-4">{children}</CollapsibleContent>
    </Collapsible>
  )
}
