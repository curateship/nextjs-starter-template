import * as React from "react"
import { Loader2Icon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { resendTipLink } from "@/lib/api/city-tracker/tips"
import { sendClaimLinkAgain } from "@/lib/api/directory/claims"
import { getSubmissionErrorMessage, resendSubmissionEmail } from "@/lib/api/directory/submissions"
import { sendPersonClaimLinkAgain } from "@/lib/api/directory-people/claims"
import { resendSuggestPersonLink } from "@/lib/api/directory-people/suggestions"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import type { ConfirmAgain } from "@/lib/my-dashboard/needs-you"

/** Each form's own "send it again", with its own hourly limit. It answers with where the link went. */
async function sendAgain(again: ConfirmAgain, email: string): Promise<string> {
  switch (again.kind) {
    case "claim":
      return (await sendClaimLinkAgain({ listingId: again.recordId })).sentTo
    case "person-claim":
      return (await sendPersonClaimLinkAgain(again.recordId)).sentTo
    case "submission":
      await resendSubmissionEmail(email)
      return email
    case "suggestion":
    case "tip": {
      const sent = { email, name: again.name }
      const answer = await (again.kind === "tip" ? resendTipLink(sent) : resendSuggestPersonLink(sent))
      if (!answer.sent) throw new Error(answer.problem)
      return email
    }
  }
}

/** Emails a fresh confirm link, and says where it went in the button's own place. */
export function SendLinkAgainButton({
  again,
  of,
  email,
}: {
  again: ConfirmAgain
  of: string
  /** The account's own email, which everything sent from a form here was sent with. */
  email: string
}) {
  const [sentTo, setSentTo] = React.useState("")
  const [run, busy] = useAsyncAction(getSubmissionErrorMessage)
  if (sentTo) {
    return (
      <p role="status" className="text-sm text-muted-foreground wrap-anywhere">
        Sent to {sentTo}
      </p>
    )
  }
  return (
    <Button
      type="button"
      variant="outline"
      disabled={busy}
      aria-label={`Send the link again: ${of}`}
      onClick={() => void run(async () => setSentTo(await sendAgain(again, email)))}
    >
      {busy ? <Loader2Icon className="animate-spin" /> : null}
      Send the link again
    </Button>
  )
}
