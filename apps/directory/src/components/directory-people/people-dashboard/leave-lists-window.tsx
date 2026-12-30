import * as React from "react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import {
  LEFT_REASON_LABELS,
  LEFT_REASON_PAGE_WORDS,
  LEFT_REASONS,
  type LeftReason,
} from "@/lib/directory-people/person-fields"

/**
 * "Take off the lists" (task people/01, Part 16): why, and what each reason
 * makes their page say. The page stays up for anybody who has the link.
 */
export function LeaveListsWindow({
  open,
  name,
  busy,
  onOpenChange,
  onLeave,
  children,
}: {
  open: boolean
  name: string
  busy: boolean
  onOpenChange: (open: boolean) => void
  onLeave: (reason: LeftReason) => void
  /** What else ends with it, such as a paid featured spot. */
  children?: React.ReactNode
}) {
  const [reason, setReason] = React.useState<LeftReason>("retired")
  const group = React.useId()
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent variant="admin">
        <DialogHeader>
          <DialogTitle>Take {name || "them"} off the lists?</DialogTitle>
          <DialogDescription>
            Their page stays up and says why. Every list, the map, the home page and the site's search leave them out.
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <fieldset className="grid gap-2">
            <legend className="mb-2 text-sm font-medium">Why</legend>
            {LEFT_REASONS.map((each) => (
              <label
                key={each}
                className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm has-checked:border-foreground has-focus-visible:ring-2 has-focus-visible:ring-ring"
              >
                <input
                  type="radio"
                  name={group}
                  value={each}
                  checked={reason === each}
                  onChange={() => setReason(each)}
                  className="mt-0.5 size-4 accent-foreground focus-visible:outline-none"
                />
                <span className="grid gap-0.5">
                  <span className="font-medium">{LEFT_REASON_LABELS[each]}</span>
                  <span className="text-muted-foreground">
                    {each === "passed"
                      ? `The page says "${LEFT_REASON_PAGE_WORDS[each]}" above the name.`
                      : `The page says "${LEFT_REASON_PAGE_WORDS[each]}" under the name.`}
                  </span>
                </span>
              </label>
            ))}
          </fieldset>
          <p className="text-sm text-muted-foreground">
            Their phone, main button and message form are hidden too. Nothing is lost: Put back on the lists brings it all back.
          </p>
          {children}
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="button" disabled={busy} onClick={() => onLeave(reason)}>
            Take off the lists
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
