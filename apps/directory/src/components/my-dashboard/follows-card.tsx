import { useRouter } from "@tanstack/react-router"

import { MemberListCard, MemberRow, MemberRowLine } from "@/components/my-dashboard/member-card"
import { Button } from "@/components/ui/button"
import { getMemberErrorMessage, unfollowPlace, type MyFollow } from "@/lib/api/my-dashboard/member"
import { plural } from "@/lib/format/plural"
import { useAsyncAction } from "@/lib/hooks/use-async-action"

/** The places a member follows, on Saved (task directory/52, Part 4). */
export function FollowsCard({ follows }: { follows: MyFollow[] }) {
  const router = useRouter()
  const [run, busy] = useAsyncAction(getMemberErrorMessage)
  return (
    <MemberListCard title="Places you follow" line="A new deal at one of them is emailed to you, one email a day at most.">
      {follows.map((follow) => (
        <MemberRow
          key={follow.listingId}
          name={follow.title}
          href={follow.slug ? `/directory/${follow.slug}` : null}
          actions={
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              aria-label={`Unfollow ${follow.title}`}
              onClick={() =>
                void run(async () => {
                  await unfollowPlace(follow.listingId)
                  await router.invalidate()
                })
              }
            >
              Unfollow
            </Button>
          }
        >
          <MemberRowLine>
            {follow.deals ? `Running ${follow.deals} ${plural(follow.deals, "deal")} today` : "No deals running today"}
          </MemberRowLine>
        </MemberRow>
      ))}
    </MemberListCard>
  )
}
