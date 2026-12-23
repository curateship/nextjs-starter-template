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
import { notGoingAheadWords } from "@/lib/real-estate/rental-application-fields"

/**
 * "Mark as Not going ahead?", with "Email them too" left unticked (task
 * real-estate/01, Part 37), as the Jobs dashboard asks about Not a fit. It
 * shows the whole email, because the words are fixed. Asked on the dashboard
 * and on My listings.
 */
export function NotGoingAheadDialog({
  application,
  busy,
  onCancel,
  onConfirm,
}: {
  application: { name: string; propertyTitle: string } | null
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
  return (
    <Dialog open={application !== null} onOpenChange={(open) => !open && !busy && onCancel()}>
      <DialogContent variant="admin" className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Mark {application?.name} as Not going ahead?</DialogTitle>
          <DialogDescription>They only find out if you email them.</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <div className="grid gap-3">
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
            {application ? (
              <p className="rounded-lg border bg-muted/50 p-3 text-sm">
                {notGoingAheadWords({ title: application.propertyTitle })}
              </p>
            ) : null}
          </div>
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={onCancel}>
            Cancel
          </Button>
          <Button type="button" disabled={busy} onClick={() => onConfirm(emailThem)}>
            Not going ahead
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
