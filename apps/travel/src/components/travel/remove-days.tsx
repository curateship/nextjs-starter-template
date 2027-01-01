import * as React from "react"
import { Loader2Icon } from "lucide-react"

import { ViewDropdown } from "@/components/shared/clicked-dropdown"
import { DropdownView } from "@/components/shared/dropdown-view"
import { Button } from "@/components/ui/button"
import { onSingleClick } from "@/lib/on-single-click"

/** Where the cards on a day that goes end up: the trip's Bin, or Ideas. */
export type LostCards = "bin" | "ideas"

/** "Days 4 to 6 come off the end, with 3 activities on them." */
export function daysThatGo(first: number, last: number, count: number) {
  const one = first === last
  return `${one ? `Day ${first} comes` : `Days ${first} to ${last} come`} off the end, with ${count === 1 ? "1 activity" : `${count} activities`} on ${one ? "it" : "them"}.`
}

type Question = {
  title: string
  description: string
  /** How many activities are on the days that go: one is "it", more are "them". */
  count: number
  /** Resolves true once the days are gone; a refusal leaves the question open. */
  onRemove: (cards: LostCards) => Promise<boolean>
}

/**
 * What to do with the activities on days that are going, asked by Remove this
 * day and by an earlier End date (Travel features 6, part 13). Nothing leaves
 * while the days are going.
 */
export function RemoveDaysView({
  title,
  description,
  count,
  onRemove,
  back = true,
  onLeave,
  onDone = onLeave,
}: Question & {
  /** Off when the question is all the dropdown holds. */
  back?: boolean
  onLeave: () => void
  /** The days are gone. Left out, it leaves the same way. */
  onDone?: () => void
}) {
  // Which of the two buttons was clicked, for its spinner (Travel polish 2, part 3).
  const [clicked, setClicked] = React.useState<LostCards | null>(null)
  const busy = clicked !== null

  async function remove(cards: LostCards) {
    setClicked(cards)
    const ok = await onRemove(cards)
    setClicked(null)
    if (ok) onDone()
  }

  return (
    <DropdownView
      title={title}
      back={back}
      busy={busy}
      onLeave={onLeave}
      footer={
        <>
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={onLeave}>
            Cancel
          </Button>
          <Button type="button" variant="destructive" size="sm" disabled={busy} onClick={onSingleClick(() => void remove("bin"))}>
            {clicked === "bin" ? <Loader2Icon className="size-4 animate-spin" /> : null}
            {count === 1 ? "Delete it" : "Delete them"}
          </Button>
          <Button type="button" size="sm" disabled={busy} onClick={onSingleClick(() => void remove("ideas"))}>
            {clicked === "ideas" ? <Loader2Icon className="size-4 animate-spin" /> : null}
            Send to Ideas
          </Button>
        </>
      }
    >
      <div className="grid gap-2 text-sm text-muted-foreground">
        <p>{description}</p>
        <p>
          {count === 1
            ? "Send it to Ideas to keep it for another day, or delete it to the trip's Bin."
            : "Send them to Ideas to keep them for another day, or delete them to the trip's Bin."}
        </p>
      </div>
    </DropdownView>
  )
}

/** The same question in a dropdown of its own, hanging from what was clicked. */
export function RemoveDaysDropdown({ open, onClose, ...question }: Question & { open: boolean; onClose: () => void }) {
  if (!open) return null
  return (
    <ViewDropdown
      label={question.title}
      onClose={onClose}
      view={({ back, onLeave }) => <RemoveDaysView {...question} back={back} onLeave={onLeave} />}
    />
  )
}
