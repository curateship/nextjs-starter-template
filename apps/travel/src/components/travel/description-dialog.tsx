import * as React from "react"
import { Loader2Icon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"

export type DescriptionQuestion =
  | { kind: "clear"; day: number; days: readonly number[]; note: string; onClear: (only: boolean) => Promise<boolean> }
  | { kind: "replace"; note: string; lost: readonly { day: number; note: string }[]; onReplace: () => Promise<boolean> }

/**
 * What a description on several days asks (Travel features 9, parts 104 and
 * 105): whether clearing it is for this day or all of them, and whether it may
 * take the place of what another day says.
 */
export function DescriptionDialog({ question, open, onClose }: { question: DescriptionQuestion; open: boolean; onClose: () => void }) {
  const [clicked, setClicked] = React.useState<string | null>(null)
  const busy = clicked !== null
  const button = (label: string, act: () => Promise<boolean>, variant?: "destructive") => (
    <Button
      type="button"
      variant={variant}
      disabled={busy}
      onClick={async () => {
        setClicked(label)
        const ok = await act()
        setClicked(null)
        if (ok) onClose()
      }}
    >
      {clicked === label ? <Loader2Icon className="size-4 animate-spin" /> : null}
      {label}
    </Button>
  )
  return (
    <Dialog open={open} onOpenChange={(next) => (next || busy ? undefined : onClose())}>
      <DialogContent variant="admin" className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {question.kind === "clear"
              ? `Clear Day ${question.day}'s description?`
              : question.lost.length === 1
                ? `Replace Day ${question.lost[0].day}'s description?`
                : `Replace ${question.lost.length} descriptions?`}
          </DialogTitle>
        </DialogHeader>
        <DialogBody>
          <DialogDescription>
            {question.kind === "clear"
              ? `"${question.note}" is on ${question.days.length} days.`
              : `"${question.note}" takes the place of ${question.lost.map(({ day, note }) => `"${note}" on Day ${day}`).join(" and ")}. This can't be undone.`}
          </DialogDescription>
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          {question.kind === "clear" ? (
            <>
              {button(`All ${question.days.length} days`, () => question.onClear(false), "destructive")}
              {button("This day", () => question.onClear(true))}
            </>
          ) : (
            button("Replace", question.onReplace, "destructive")
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
