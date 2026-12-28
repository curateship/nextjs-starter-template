import { Loader2Icon } from "lucide-react"

import { MissingDestination } from "@/components/travel/missing-destination"
import { Button } from "@/components/ui/button"
import { canAskAgain, TRAVEL_ERRORS } from "@/lib/travel/errors"

/** The line an AI window shows while it waits. */
export function AiReading({ children }: { children: string }) {
  return (
    <p className="flex items-center gap-2 py-6 text-sm text-muted-foreground" aria-live="polite">
      <Loader2Icon className="size-4 animate-spin" aria-hidden />
      {children} This takes up to a minute.
    </p>
  )
}

/** Why an AI window has nothing to show: a box for a missing destination, or the reason, with Try again where that can help. */
export function AiRefused({ reason, onAsk }: { reason: string; onAsk: () => void }) {
  if (reason === TRAVEL_ERRORS.draftNeedsDestination) return <MissingDestination onSaved={onAsk} />
  return (
    <div className="grid justify-items-start gap-3 py-2">
      <p className="text-sm text-destructive">{reason}</p>
      {canAskAgain(reason) ? (
        <Button type="button" variant="outline" onClick={onAsk}>
          Try again
        </Button>
      ) : null}
    </div>
  )
}
