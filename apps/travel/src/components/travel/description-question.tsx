import * as React from "react"
import { Loader2Icon } from "lucide-react"

import { ViewDropdown } from "@/components/shared/clicked-dropdown"
import { DropdownView } from "@/components/shared/dropdown-view"
import { CancelButton } from "@/components/travel/ai-dropdown"
import { Button } from "@/components/ui/button"
import { onSingleClick } from "@/lib/on-single-click"

export type AskedDescription =
  | { kind: "clear"; day: number; days: readonly number[]; note: string; onClear: (only: boolean) => Promise<boolean> }
  | { kind: "replace"; note: string; lost: readonly { day: number; note: string }[]; onReplace: () => Promise<boolean> }

/**
 * What a description on several days asks (Travel features 9, parts 104 and
 * 105): whether clearing it is for this day or all of them, and whether it may
 * take the place of what another day says.
 */
export function DescriptionQuestion({ question, onClose }: { question: AskedDescription; onClose: () => void }) {
  const [clicked, setClicked] = React.useState<string | null>(null)
  const busy = clicked !== null
  const button = (label: string, act: () => Promise<boolean>, variant?: "destructive") => (
    <Button
      type="button"
      size="sm"
      variant={variant}
      disabled={busy}
      onClick={onSingleClick(async () => {
        setClicked(label)
        const ok = await act()
        setClicked(null)
        if (ok) onClose()
      })}
    >
      {clicked === label ? <Loader2Icon className="size-4 animate-spin" /> : null}
      {label}
    </Button>
  )
  const title =
    question.kind === "clear"
      ? `Clear Day ${question.day}'s description?`
      : question.lost.length === 1
        ? `Replace Day ${question.lost[0].day}'s description?`
        : `Replace ${question.lost.length} descriptions?`
  return (
    <ViewDropdown
      label={title}
      onClose={onClose}
      view={({ back, onLeave }) => (
        <DropdownView
          title={title}
          back={back}
          busy={busy}
          onLeave={onLeave}
          footer={
            <>
              <CancelButton disabled={busy} />
              {question.kind === "clear" ? (
                <>
                  {button(`All ${question.days.length} days`, () => question.onClear(false), "destructive")}
                  {button("This day", () => question.onClear(true))}
                </>
              ) : (
                button("Replace", question.onReplace, "destructive")
              )}
            </>
          }
        >
          <p className="text-sm text-muted-foreground">
            {question.kind === "clear"
              ? `"${question.note}" is on ${question.days.length} days.`
              : `"${question.note}" takes the place of ${question.lost.map(({ day, note }) => `"${note}" on Day ${day}`).join(" and ")}. This can't be undone.`}
          </p>
        </DropdownView>
      )}
    />
  )
}
