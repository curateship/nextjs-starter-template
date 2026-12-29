import * as React from "react"
import { BellIcon, BellRingIcon, Loader2Icon } from "lucide-react"

import { Button } from "@/components/ui/button"
import type { ListingFollowState } from "@/lib/api/directory/public"
import {
  followListing,
  getFollowErrorMessage,
} from "@/lib/api/promotions/follows"
import { signInToFinish, takeUnfinished } from "@/lib/directory/after-sign-in"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

/**
 * Follow on a listing's page: an email when the listing publishes a new deal,
 * one a day at most. Following needs an account, so a signed-out visitor is
 * sent to sign in and brought back here, where the follow they asked for is
 * finished for them.
 */
export function FollowButton({
  listingId,
  start,
}: {
  listingId: string
  listingTitle: string
  /** Read with the page, after its cache, so a reload shows the truth. */
  start: ListingFollowState
}) {
  const [following, setFollowing] = React.useState(start.following)
  const [busy, setBusy] = React.useState(false)

  async function follow(next: boolean) {
    dismissErrorToast()
    setBusy(true)
    try {
      const answer = await followListing({ listingId, following: next })
      if (!answer.done) {
        showErrorToast(answer.problem)
        return
      }
      setFollowing(answer.following)
    } catch (error) {
      showErrorToast(getFollowErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  // Only ever on, never the other way: somebody who already followed stays following.
  const finish = React.useEffectEvent(() => {
    if (start.signedIn && !start.following) void follow(true)
  })
  React.useEffect(() => {
    // Once the page is drawn, because following turns the button over at once.
    if (takeUnfinished("follow", listingId)) queueMicrotask(() => finish())
  }, [listingId])

  const Icon = busy ? Loader2Icon : following ? BellRingIcon : BellIcon
  return (
    <Button
      type="button"
      variant={following ? "secondary" : "outline"}
      aria-pressed={following}
      disabled={busy}
      onClick={() => (start.signedIn ? void follow(!following) : signInToFinish("follow", listingId))}
      className="w-fit"
    >
      <Icon className={busy ? "animate-spin" : undefined} aria-hidden="true" />
      {following ? "Following" : "Follow for deals"}
    </Button>
  )
}
