import { Link, useRouter } from "@tanstack/react-router"
import { CircleAlertIcon } from "lucide-react"

import { MemberRow, MemberRowLine } from "@/components/my-dashboard/member-card"
import { CardTop, FeedCard } from "@/components/shared/feed-card"
import { Button } from "@/components/ui/button"
import { getOwnerDeskErrorMessage, sayMyPageIsRight } from "@/lib/api/my-dashboard/owner"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { BUSINESS_ENTRY_PATHS } from "@/lib/my-dashboard/entries"
import type { OwnerNeed } from "@/lib/my-dashboard/owner-needs"

/** What waits on the owner, each row with the button that puts it right (task directory/52, Part 1). Left off while there is nothing. */
export function OwnerNeedsYou({ needs, nameOf }: { needs: OwnerNeed[]; /** The listing's name on each row, while several are shown at once. */ nameOf?: (listingId: string) => string | undefined }) {
  if (!needs.length) return null
  return (
    <FeedCard>
      <CardTop icon={CircleAlertIcon} title="Needs you" meta={String(needs.length)} />
      <ul className="divide-y">
        {needs.map((need) => {
          const place = need.listingId ? nameOf?.(need.listingId) : undefined
          return (
            <MemberRow
              key={need.id}
              name={need.title}
              href={null}
              actions={
                <>
                  <Button asChild variant="outline">
                    <Link
                      to={BUSINESS_ENTRY_PATHS[need.entry]}
                      search={{ ...(need.listingId ? { listing: need.listingId } : {}), ...need.search }}
                      aria-label={`${need.button}: ${need.title}`}
                    >
                      {need.button}
                    </Link>
                  </Button>
                  {need.reportId ? <PageIsRightButton reportId={need.reportId} of={need.title} /> : null}
                </>
              }
            >
              {place ? <MemberRowLine>{place}</MemberRowLine> : null}
              <MemberRowLine>{need.line}</MemberRowLine>
            </MemberRow>
          )
        })}
      </ul>
    </FeedCard>
  )
}

function PageIsRightButton({ reportId, of }: { reportId: string; of: string }) {
  const router = useRouter()
  const [run, busy] = useAsyncAction(getOwnerDeskErrorMessage)
  return (
    <Button
      type="button"
      variant="ghost"
      disabled={busy}
      aria-label={`The page is right: ${of}`}
      onClick={() =>
        void run(async () => {
          await sayMyPageIsRight(reportId)
          await router.invalidate()
        })
      }
    >
      The page is right
    </Button>
  )
}
