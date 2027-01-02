import { CalendarClockIcon } from "lucide-react"

import { MemberRow, MemberRowLine } from "@/components/my-dashboard/member-card"
import { CardTop, FeedCard } from "@/components/shared/feed-card"
import type { ComingUp } from "@/lib/my-dashboard/coming-up"

/** The dated list on both Overviews (task directory/52, Part 33). Left off while nothing has a day. */
export function ComingUpCard({ rows, nameOf }: { rows: ComingUp[]; nameOf?: (listingId: string) => string | undefined }) {
  if (!rows.length) return null
  return (
    <FeedCard>
      <CardTop icon={CalendarClockIcon} title="Coming up" meta="Next 30 days" />
      <ul className="divide-y">
        {rows.map((row) => {
          const place = row.listingId ? nameOf?.(row.listingId) : undefined
          return (
            <MemberRow key={row.id} name={row.name} href={row.href}>
              <MemberRowLine>
                {row.what}. {row.when}
                {place && place !== row.name ? `. ${place}` : ""}
              </MemberRowLine>
            </MemberRow>
          )
        })}
      </ul>
    </FeedCard>
  )
}
