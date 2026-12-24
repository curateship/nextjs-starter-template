import * as React from "react"

import { WrappedTitle } from "@/components/directory/wrapped-title"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { formatDate } from "@/lib/format/format-time"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { notGoingAheadWords } from "@/lib/real-estate/rental-application-fields"

/**
 * "Mark as Not going ahead?", with "Email them too" left unticked (task
 * real-estate/01, Part 37), as the Jobs dashboard asks about Not a fit. It
 * shows the whole email, because the words are fixed. Asked on the dashboard
 * and on My listings.
 *
 * Somebody already emailed is never emailed twice, so for them the box gives
 * way to the day it went (polish/18, Part 9).
 */
export function NotGoingAheadDialog({
  application,
  busy,
  onCancel,
  onConfirm,
}: {
  application: { name: string; propertyTitle: string; refusalSentAt: Date | string | null } | null
  busy: boolean
  onCancel: () => void
  onConfirm: (emailThem: boolean) => void
}) {
  const [emailThem, setEmailThem] = React.useState(false)
  // Unticked every time it opens: an email nobody meant to send can't be taken back.
  const [askedOf, setAskedOf] = React.useState(application)
  if (askedOf !== application) {
    setAskedOf(application)
    setEmailThem(false)
  }
  // Kept while the window fades out, so it never loses the person first.
  const asked = useLastValue(application)
  const emailedAt = asked?.refusalSentAt ?? null
  return (
    <Dialog open={application !== null} onOpenChange={(open) => !open && !busy && onCancel()}>
      <DialogContent variant="admin" className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            <WrappedTitle>Mark {asked?.name} as Not going ahead?</WrappedTitle>
          </DialogTitle>
          <DialogDescription>
            {emailedAt
              ? `They were emailed on ${formatDate(emailedAt)}, and are not emailed again.`
              : "They only find out if you email them."}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <div className="grid gap-3">
            {emailedAt ? null : (
              <div className="flex items-center gap-2">
                <Checkbox
                  id="not-going-ahead-email"
                  checked={emailThem}
                  disabled={busy}
                  onCheckedChange={(next) => setEmailThem(next === true)}
                />
                <Label htmlFor="not-going-ahead-email" className="font-normal">
                  Email them too
                </Label>
              </div>
            )}
            {asked ? (
              <p className="rounded-lg border bg-muted/50 p-3 text-sm">
                {notGoingAheadWords({ title: asked.propertyTitle })}
              </p>
            ) : null}
          </div>
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={onCancel}>
            Cancel
          </Button>
          <Button type="button" disabled={busy} onClick={() => onConfirm(!emailedAt && emailThem)}>
            Not going ahead
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
