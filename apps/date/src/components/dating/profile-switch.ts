import * as React from "react"
import { useNavigate, useRouter } from "@tanstack/react-router"

/**
 * Another profile with no page reload (Tyler, 23 Dec 2026: "Whenever I click
 * on a profile, the whole page reloads"). The Dating route calls this and
 * draws what it hands back.
 *
 * A profile is a whole dashboard: its leads, its left page, its saved views
 * and its own remembered place. So a switch reads all of that first and
 * swaps it in at once:
 *
 * 1. The dashboard being left stays on screen exactly as it is, at the
 *    address it had, so nothing blinks and its remembered place is not
 *    overwritten by the empty address below.
 * 2. `change` runs: picking the other profile, or deleting this one. With no
 *    `change`, the profile was already switched elsewhere.
 * 3. The route's data is read again, which is now the other profile's, and
 *    waited for. This comes before the address moves: asked for after it, the
 *    router drops the read in favour of the navigation's own.
 * 4. The address goes back to the bare dashboard, in place of the entry that
 *    named the old profile's lead.
 * 5. The other profile's dashboard is drawn. Arriving at a bare address, it
 *    goes back to its own last place, or opens its first lead.
 *
 * A switch asked for while one is under way is dropped. A `change` that fails
 * rejects with its own error and leaves everything as it was.
 */
export function useProfileSwitch<Loaded, Search>(loaded: Loaded, search: Search) {
  const router = useRouter()
  const navigate = useNavigate()
  const [leaving, setLeaving] = React.useState<{ loaded: Loaded; search: Search } | null>(null)
  const switching = React.useRef(false)
  const latest = React.useRef({ loaded, search })
  React.useEffect(() => {
    latest.current = { loaded, search }
  })

  const switchProfile = React.useCallback(
    async (change?: () => Promise<unknown>) => {
      if (switching.current) return
      switching.current = true
      setLeaving(latest.current)
      try {
        await change?.()
        // `sync` waits for the loader. Without it a route already showing is
        // read again in the background and this line returns at once, with
        // the old profile's data still in hand.
        await router.invalidate({ sync: true })
        await navigate({ to: "/admin/dating", search: {}, replace: true })
      } finally {
        switching.current = false
        setLeaving(null)
      }
    },
    [router, navigate]
  )

  return { ...(leaving ?? { loaded, search }), switchProfile }
}
