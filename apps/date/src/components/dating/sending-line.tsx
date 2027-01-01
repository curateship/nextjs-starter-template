import { Loader2Icon, Undo2Icon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { plural } from "@/lib/format/plural"
import { cn } from "@/lib/utils"

import { useSecondsLeft } from "./use-seconds-left"

/** A Send that has not left the server yet. */
export type SentJustNow = {
  batchId: string
  sendAt: Date
  /** The one lead it went to, or null for Send drafts. */
  to: { leadId: string; matchId: string; chatId: string | null; name: string } | null
  /** How many leads Send drafts wrote to. */
  count: number
}

/**
 * "Sending to Noor in 8" with Undo (part 29 of "features/12"), over the next
 * lead's reply box, since Send opens the next lead at once, and under the
 * list's header for Send drafts, which has one Undo for the lot. Each Send has
 * a line of its own, which goes when its ten seconds are over.
 */
export function SendingLine({ sent, busy, className, onUndo }: { sent: SentJustNow; busy: string | null; className?: string; onUndo: () => void }) {
  const seconds = useSecondsLeft(sent.sendAt)
  if (!seconds) return null
  const undoing = busy === `undo:${sent.batchId}`
  return (
    <div className={cn("flex shrink-0 items-center gap-2 bg-muted/50 px-4 py-2 text-sm", className)}>
      <span className="min-w-0 flex-1 truncate tabular-nums">{sent.to ? `Sending to ${sent.to.name} in ${seconds}` : `Sending ${sent.count} ${plural(sent.count, "draft")} in ${seconds}`}</span>
      <Button type="button" variant="outline" size="sm" disabled={undoing} onClick={onUndo}>
        {undoing ? <Loader2Icon className="animate-spin" /> : <Undo2Icon />}
        Undo
      </Button>
    </div>
  )
}
