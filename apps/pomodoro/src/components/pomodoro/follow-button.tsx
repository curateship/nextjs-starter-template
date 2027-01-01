import * as React from "react"
import { Link, useRouterState } from "@tanstack/react-router"

import { BusyLabel } from "@/components/pomodoro/busy-label"
import { Button } from "@/components/ui/button"
import { followProfile, unfollowProfile } from "@/lib/api/pomodoro/following"
import { followErrorMessage } from "@/lib/pomodoro/following"
import { showErrorToast } from "@/lib/toast/error-toast"

const pill = "h-9 min-w-28 rounded-full px-5 text-[15px]"
const filled = `${pill} bg-foreground text-background hover:bg-foreground/80 dark:hover:bg-foreground/80`

/**
 * The one Follow button, on Users and on a person's own page: Follow,
 * Following, and Unfollow under the pointer or the keyboard's focus, because
 * that is what a click then does. A signed-out reader's Follow opens the log in
 * page and comes back here.
 */
export function FollowButton({
  handle,
  name,
  following,
  onFollowing,
}: {
  handle: string
  name: string
  /** "checking" until the answer is in: Follow shown to somebody who already follows invites the wrong click. */
  following: boolean | "checking" | "signed-out"
  onFollowing: (following: boolean) => void
}) {
  const here = useRouterState({ select: (state) => state.location.href })
  const [busy, setBusy] = React.useState(false)

  if (following === "signed-out")
    return (
      <Button asChild className={filled}>
        <Link to="/login" search={{ redirect: here }}>
          Follow
        </Link>
      </Button>
    )
  if (following === "checking")
    return (
      <Button variant="outline" className={pill} disabled aria-label={`Checking whether you follow ${name}`}>
        <BusyLabel busy doing="Checking…">
          {null}
        </BusyLabel>
      </Button>
    )

  const toggle = async () => {
    setBusy(true)
    try {
      onFollowing((following ? await unfollowProfile(handle) : await followProfile(handle)).following)
    } catch (cause) {
      showErrorToast(followErrorMessage(cause))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Button
      variant={following ? "outline" : "default"}
      className={following ? `group/follow ${pill}` : filled}
      disabled={busy}
      aria-label={`${following ? "Unfollow" : "Follow"} ${name}`}
      onClick={() => void toggle()}
    >
      {following ? (
        <>
          <span className="group-hover/follow:hidden group-focus-visible/follow:hidden">Following</span>
          <span className="hidden group-hover/follow:inline group-focus-visible/follow:inline">Unfollow</span>
        </>
      ) : (
        "Follow"
      )}
    </Button>
  )
}
