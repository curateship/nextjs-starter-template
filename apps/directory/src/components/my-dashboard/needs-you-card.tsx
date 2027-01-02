import * as React from "react"
import { Link, useRouter } from "@tanstack/react-router"
import { CircleAlertIcon } from "lucide-react"

import { MemberRow, MemberRowLine } from "@/components/my-dashboard/member-card"
import { SendLinkAgainButton } from "@/components/my-dashboard/send-link-again-button"
import { TakeSeatButton } from "@/components/my-dashboard/take-seat-button"
import { CardTop, FeedCard } from "@/components/shared/feed-card"
import { Button } from "@/components/ui/button"
import { formatEventMonthDay } from "@/lib/events/event-time"
import { formatDateTime } from "@/lib/format/format-time"
import type { MemberNeed } from "@/lib/my-dashboard/needs-you"

/**
 * What the member has to do something about, each row with the button that
 * does it (task directory/52, Part 31). Left off while there is nothing.
 */
export function MemberNeedsYou({ needs, email }: { needs: MemberNeed[]; email: string }) {
  const shown = useStillOffered(needs)
  if (!shown.length) return null
  return (
    <FeedCard>
      <CardTop icon={CircleAlertIcon} title="Needs you" meta={String(shown.length)} />
      <ul className="divide-y">
        {shown.map((need) => (
          <NeedRow key={need.id} need={need} email={email} />
        ))}
      </ul>
    </FeedCard>
  )
}

function NeedRow({ need, email }: { need: MemberNeed; email: string }) {
  switch (need.do) {
    case "take-seat":
      return (
        <MemberRow name={need.title} href={need.href} actions={<TakeSeatButton signUpId={need.signUpId} of={need.title} />}>
          <MemberRowLine>A seat came free. It is held for you until {formatDateTime(need.endsAt)}.</MemberRowLine>
        </MemberRow>
      )
    case "show-code":
      return (
        <MemberRow
          name={need.title}
          href={null}
          actions={
            <Button asChild variant="outline">
              <Link to="/deals/code/$code" params={{ code: need.code }} aria-label={`Show code: ${need.title}`}>
                Show code
              </Link>
            </Button>
          }
        >
          <MemberRowLine>Your code is not used yet. Its last day is {formatEventMonthDay(need.endDate)}.</MemberRowLine>
        </MemberRow>
      )
    case "confirm":
      return (
        <MemberRow name={need.title} href={null} actions={<SendLinkAgainButton again={need.again} of={need.title} email={email} />}>
          <MemberRowLine>Click the link in the email we sent you. Nobody looks at it until you do.</MemberRowLine>
        </MemberRow>
      )
  }
}

/** The needs without a seat whose time is up. Its row leaves the moment it passes, and the page is read again. */
function useStillOffered(needs: MemberNeed[]): MemberNeed[] {
  const router = useRouter()
  const [now, setNow] = React.useState<number | null>(null)
  const next = Math.min(...needs.flatMap((need) => (need.do === "take-seat" && need.endsAt.getTime() > (now ?? 0) ? [need.endsAt.getTime()] : [])))
  React.useEffect(() => {
    if (!Number.isFinite(next)) return
    const timer = setTimeout(() => {
      setNow(next)
      void router.invalidate()
    }, Math.max(0, next - Date.now()))
    return () => clearTimeout(timer)
  }, [next, router])
  return needs.filter((need) => need.do !== "take-seat" || now === null || need.endsAt.getTime() > now)
}
