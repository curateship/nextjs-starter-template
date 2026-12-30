import * as React from "react"
import { ChevronDownIcon } from "lucide-react"

import { useCardFold } from "@/components/trade/card-folds-store"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import { FieldLabel } from "@/components/ui/field-label"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

/**
 * One group of settings on a trading window: a titled card that folds away.
 *
 * Every option in the DCA window sits in one of these, so a long window reads
 * as a handful of decisions rather than a wall of boxes, and the ones already
 * settled can be folded out of the way.
 *
 * `toggle` is for a group that can be switched off wholesale — take profit,
 * the stop. The box and the fold are deliberately separate controls: the box
 * turns the rule on, the chevron shows its settings, and neither does the
 * other's job. One control doing both is how somebody ends up switching on a
 * rule they only wanted to read.
 */
export function OptionCard({
  id,
  title,
  hint,
  toggle,
  summary,
  defaultOpen = true,
  foldWhenOff = true,
  problem = false,
  foldId = id,
  styled = false,
  footer,
  children,
}: {
  /** Used for the checkbox and to tie the title to it. */
  id: string
  title: string
  hint?: React.ReactNode
  toggle?: { checked: boolean; disabled?: boolean; onChange: (next: boolean) => void }
  /**
   * The card's answer — "±5.2%", "$1,200" — printed on the right of the
   * header, so a folded card still says what will be placed.
   */
  summary?: React.ReactNode
  defaultOpen?: boolean
  /** Whether an unchecked card still offers its empty settings fold. */
  foldWhenOff?: boolean
  /**
   * Something inside is refused or needs reading. The card opens for it, and
   * can't be shut until it is put right. It stays open then too, so it never
   * shuts under the box being typed in. The remembered fold is left as it was.
   */
  problem?: boolean
  /** What the fold is remembered as, when `id` is one record's own. */
  foldId?: string
  /** Follows Settings, Styling the way a card on a page does. */
  styled?: boolean
  /**
   * Drawn under the fold rather than inside it — for a note that explains
   * something printed elsewhere on the window. A warning nobody can see
   * because the card is shut warns nobody.
   */
  footer?: React.ReactNode
  children: React.ReactNode
}) {
  // Remembered against the account when a `CardFolds` sits above this, and
  // just for as long as the window is open when one does not.
  const [remembered, remember] = useCardFold(foldId, defaultOpen)
  const [openedForProblem, setOpenedForProblem] = React.useState(problem)
  if (problem && !openedForProblem) setOpenedForProblem(true)
  const open = remembered || openedForProblem
  const setOpen = (next: boolean) => {
    if (problem && !next) return
    setOpenedForProblem(false)
    remember(next)
  }
  const canFold = foldWhenOff || !toggle || toggle.checked

  return (
    <Collapsible
      data-slot={styled ? "card" : "collapsible"}
      open={canFold && open}
      onOpenChange={setOpen}
      className="grid gap-4 rounded-lg border bg-muted/30 p-3"
    >
      <div
        className={cn("flex items-center gap-2", canFold && "cursor-pointer")}
        /**
         * The whole header folds the card, not only the chevron — a strip
         * that says "Range −6%" reads as one control, and a click on it that
         * does nothing reads as broken. The real controls keep their own
         * jobs: a click that lands on the checkbox, the hint, the chevron —
         * or, on a card with a switch, its label — is theirs alone.
         */
        onClick={(event) => {
          if (!canFold) return
          const target = event.target as Element
          if (target.closest("button, input, [role='checkbox']")) return
          if (toggle && target.closest("label")) return
          setOpen(!open)
        }}
      >
        {toggle ? (
          <Checkbox
            id={id}
            checked={toggle.checked}
            disabled={toggle.disabled}
            onCheckedChange={(next) => {
              const wanted = next === true
              toggle.onChange(wanted)
              // Switching a rule on shows what it is set to, rather than
              // leaving its settings behind a fold nobody thought to open.
              if (wanted) setOpen(true)
            }}
          />
        ) : null}
        <FieldLabel
          htmlFor={toggle ? id : undefined}
          className="min-w-0 flex-1"
          hint={canFold ? hint : undefined}
        >
          {title}
        </FieldLabel>
        {summary !== undefined && summary !== null ? (
          <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
            {summary}
          </span>
        ) : null}
        {canFold ? (
          <CollapsibleTrigger asChild>
            <button
              type="button"
              aria-label={open ? `Hide ${title}` : `Show ${title}`}
              className={cn(
                "group/card shrink-0 cursor-pointer rounded-md text-muted-foreground select-none hover:text-foreground",
                focusRingInset
              )}
            >
              <ChevronDownIcon className="size-4 transition-transform duration-200 group-data-[state=closed]/card:-rotate-90" />
            </button>
          </CollapsibleTrigger>
        ) : null}
      </div>

      <CollapsibleContent className="grid gap-4">{children}</CollapsibleContent>
      {footer}
    </Collapsible>
  )
}
