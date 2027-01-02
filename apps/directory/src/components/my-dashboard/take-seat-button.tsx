import { useRouter } from "@tanstack/react-router"
import { Loader2Icon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { getMemberErrorMessage, takeOfferedSeat, type ClaimOutcome } from "@/lib/api/my-dashboard/member"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { showErrorToast } from "@/lib/toast/error-toast"

/** Why a seat that was offered could not be taken. The page is read again either way, so the row tells the truth. */
const REFUSED: Partial<Record<ClaimOutcome["outcome"], string>> = {
  "ran-out": "That seat went to the next person in line.",
  started: "That event has already started.",
  off: "That event is not going ahead.",
  unknown: "That seat is not yours to take any more.",
}

/** Takes the seat that came free. The same as the link in the email. */
export function TakeSeatButton({ signUpId, of }: { signUpId: string; of: string }) {
  const router = useRouter()
  const [run, busy] = useAsyncAction(getMemberErrorMessage)
  return (
    <Button
      type="button"
      disabled={busy}
      aria-label={`Take the seat: ${of}`}
      onClick={() =>
        void run(async () => {
          const { outcome } = await takeOfferedSeat(signUpId)
          await router.invalidate()
          const refused = REFUSED[outcome]
          if (refused) showErrorToast(refused)
        })
      }
    >
      {busy ? <Loader2Icon className="animate-spin" /> : null}
      Take the seat
    </Button>
  )
}
