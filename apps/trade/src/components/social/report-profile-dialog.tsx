import * as React from "react"
import { FlagIcon, Loader2Icon } from "lucide-react"

import {
  DropdownView,
  DropdownViews,
  DropdownViewsContent,
} from "@/components/trade/dropdown-view"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { PopoverTrigger } from "@/components/ui/popover"
import { Textarea } from "@/components/ui/textarea"
import {
  getPublicProfileErrorMessage,
  sendProfileReport,
} from "@/lib/api/trade/public-profiles"
import { REPORT_REASON_MAX } from "@/lib/trade/public-profile/profile"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

/**
 * The Report button on every public profile, and the dropdown it opens. No
 * account needed. The report reaches the admins' Profiles list and changes
 * nothing on the page.
 */
export function ReportProfile({ handle }: { handle: string }) {
  const [open, setOpen] = React.useState(false)
  return (
    <DropdownViews open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" size="sm" variant="ghost">
          <FlagIcon className="size-4" />
          Report
        </Button>
      </PopoverTrigger>
      <DropdownViewsContent align="end" aria-label={`Report @${handle}`}>
        <ReportView handle={handle} onLeave={() => setOpen(false)} />
      </DropdownViewsContent>
    </DropdownViews>
  )
}

function ReportView({
  handle,
  onLeave,
}: {
  handle: string
  onLeave: () => void
}) {
  const [reason, setReason] = React.useState("")
  const [sending, setSending] = React.useState(false)
  const [invalid, setInvalid] = React.useState(false)

  async function send() {
    if (sending) return
    if (!reason.trim()) {
      setInvalid(true)
      showErrorToast("Say what is wrong before sending.")
      return
    }
    dismissErrorToast()
    setSending(true)
    try {
      await sendProfileReport(handle, reason)
      onLeave()
    } catch (error) {
      showErrorToast(getPublicProfileErrorMessage(error))
    } finally {
      setSending(false)
    }
  }

  return (
    <DropdownView
      title={`Report @${handle}`}
      back={false}
      dirty={reason.trim().length > 0}
      busy={sending}
      onLeave={onLeave}
      onSubmit={() => void send()}
      footer={
        <>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={sending}
            onClick={onLeave}
          >
            Cancel
          </Button>
          <Button type="submit" size="sm" disabled={sending}>
            {sending ? <Loader2Icon className="size-4 animate-spin" /> : null}
            Send report
          </Button>
        </>
      }
    >
      <p className="text-sm text-muted-foreground">
        Tell the admins what looks wrong. They can hide a profile from the
        public while they look into it.
      </p>
      <div className="grid gap-2">
        <Label htmlFor="profile-report-reason">What is wrong</Label>
        <Textarea
          id="profile-report-reason"
          value={reason}
          maxLength={REPORT_REASON_MAX}
          aria-invalid={invalid || undefined}
          onChange={(event) => {
            setReason(event.target.value)
            if (event.target.value.trim()) setInvalid(false)
          }}
        />
      </div>
    </DropdownView>
  )
}
