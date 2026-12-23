import * as React from "react"
import { Loader2Icon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

/** Where the cards on a day that goes end up: the trip's bin, or Ideas. */
export type LostCards = "bin" | "ideas"

/**
 * What to do with the cards on days that are going, asked by Remove this day
 * and by an earlier End date (Travel features 6, part 13). Escape, a press
 * outside and the × wait while the days are going.
 */
export function RemoveDaysDialog({
  open,
  title,
  description,
  count,
  onRemove,
  onClose,
}: {
  open: boolean
  title: string
  description: string
  /** How many cards are on the days that go: one is "it", more are "them". */
  count: number
  /** Resolves true once the days are gone; a refusal leaves the window open. */
  onRemove: (cards: LostCards) => Promise<boolean>
  onClose: () => void
}) {
  // Which of the two buttons was pressed, for its spinner (Travel polish 2, part 3).
  const [pressed, setPressed] = React.useState<LostCards | null>(null)
  const busy = pressed !== null

  async function remove(cards: LostCards) {
    setPressed(cards)
    const ok = await onRemove(cards)
    setPressed(null)
    if (ok) onClose()
  }

  return (
    <Dialog open={open} onOpenChange={(next) => (busy || next ? undefined : onClose())}>
      <DialogContent variant="admin" className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <p className="text-sm text-muted-foreground">
            {count === 1
              ? "Send it to Ideas to keep it for another day, or delete it to the trip's bin."
              : "Send them to Ideas to keep them for another day, or delete them to the trip's bin."}
          </p>
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" variant="destructive" disabled={busy} onClick={() => void remove("bin")}>
            {pressed === "bin" ? <Loader2Icon className="size-4 animate-spin" /> : null}
            {count === 1 ? "Delete it" : "Delete them"}
          </Button>
          <Button type="button" disabled={busy} onClick={() => void remove("ideas")}>
            {pressed === "ideas" ? <Loader2Icon className="size-4 animate-spin" /> : null}
            Send to Ideas
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
