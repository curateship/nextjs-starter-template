import * as React from "react"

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
import { notAFitWords } from "@/lib/jobs/application-fields"
import { WrappedTitle } from "@/components/directory/wrapped-title"
import { useLastValue } from "@/lib/hooks/use-last-value"

/**
 * "Mark as Not a fit?", with "Email them too" left unticked (task jobs/01,
 * Part 13; Tyler, 21 Dec 2026). It shows the whole email, because the words
 * are fixed. Asked on the dashboard and on My listings.
 *
 * Somebody already emailed is never emailed twice, so for them the box gives
 * way to the day it went (polish/16, Part 8).
 */
export function NotAFitDialog({
  application,
  busy,
  onCancel,
  onConfirm,
}: {
  application: { name: string; jobTitle: string; placeName: string; refusalSentAt: Date | string | null } | null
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
            <WrappedTitle>Mark {asked?.name} as Not a fit?</WrappedTitle>
          </DialogTitle>
          <DialogDescription>
            {emailedAt ? `They were emailed on ${formatDate(emailedAt)}, and are not emailed again.` : "They only find out if you email them."}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <div className="grid gap-3">
            {emailedAt ? null : (
              <div className="flex items-center gap-2">
                <Checkbox
                  id="not-a-fit-email"
                  checked={emailThem}
                  disabled={busy}
                  onCheckedChange={(next) => setEmailThem(next === true)}
                />
                <Label htmlFor="not-a-fit-email" className="font-normal">
                  Email them too
                </Label>
              </div>
            )}
            {application ? (
              <p className="rounded-lg border bg-muted/50 p-3 text-sm">
                {notAFitWords({ title: application.jobTitle, placeName: application.placeName })}
              </p>
            ) : null}
          </div>
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={onCancel}>
            Cancel
          </Button>
          <Button type="button" disabled={busy} onClick={() => onConfirm(!emailedAt && emailThem)}>
            Not a fit
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
