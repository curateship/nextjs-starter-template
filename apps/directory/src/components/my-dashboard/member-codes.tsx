import { Link } from "@tanstack/react-router"
import { TicketPercentIcon } from "lucide-react"

import { MemberListCard, MemberRow, MemberRowLine } from "@/components/my-dashboard/member-card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import type { MyDealCode } from "@/lib/api/my-dashboard/member"
import { formatEventMonthDay } from "@/lib/events/event-time"
import { formatDate } from "@/lib/format/format-time"
import { codeToUse } from "@/lib/my-dashboard/needs-you"
import { shownHeadline } from "@/lib/promotions/deal-headline"

/** Deal codes (task directory/52, Part 2): every code claimed with this account's email, the ones good to use first. */
export function MemberCodes({ codes }: { codes: MyDealCode[] }) {
  const toUse = codes.filter(codeToUse).length
  return (
    <MemberListCard
      title={codes.length ? "My deal codes" : "No deal codes yet"}
      line={
        codes.length
          ? `${toUse ? `${toUse.toLocaleString()} still to use. ` : ""}The codes you claimed with this account's email. Show one at the counter to use it.`
          : "Claim a deal with this account's email, and its code is kept here."
      }
      action={
        codes.length ? null : (
          <Button asChild variant="outline">
            <Link to="/deals">
              <TicketPercentIcon />
              See deals
            </Link>
          </Button>
        )
      }
    >
      {codes.length
        ? codes.map((code) => (
            <MemberRow
              key={code.id}
              name={code.dealTitle}
              href={null}
              badge={<CodeBadge code={code} />}
              actions={
                codeToUse(code) ? (
                  <Button asChild variant="outline">
                    <Link to="/deals/code/$code" params={{ code: code.code }} aria-label={`Show code: ${code.dealTitle}`}>
                      Show code
                    </Link>
                  </Button>
                ) : null
              }
            >
              <MemberRowLine>
                {shownHeadline(code.headline)} at {code.listingTitle}. {codeDayText(code)}
              </MemberRowLine>
            </MemberRow>
          ))
        : null}
    </MemberListCard>
  )
}

function CodeBadge({ code }: { code: MyDealCode }) {
  if (code.usedAt) return <Badge variant="outline">Used</Badge>
  if (code.ended) return <Badge variant="outline">Ended</Badge>
  if (!code.opens) return <Badge variant="outline">Not on the site</Badge>
  return <Badge variant="secondary">Not used yet</Badge>
}

/** "Use by Jan 4." for one still good, or what became of it. */
export function codeDayText(code: Pick<MyDealCode, "usedAt" | "ended" | "endDate">): string {
  if (code.usedAt) return `Used ${formatDate(code.usedAt)}.`
  if (!code.endDate) return code.ended ? "It is over." : "It has no last day."
  return code.ended ? `It ended ${formatEventMonthDay(code.endDate)}.` : `Use by ${formatEventMonthDay(code.endDate)}.`
}
