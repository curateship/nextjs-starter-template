import * as React from "react"
import { PencilIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { EDIT_MARK } from "@/lib/posts/post-paths"

const KEPT = "directory.edit-posts"
const noStore = () => () => {}

/** Whether this browser came here from Admin once. A mark in the address is kept as it is read. */
function markIsKept(): boolean {
  try {
    if (new URLSearchParams(window.location.search).get(EDIT_MARK.name) === EDIT_MARK.value) {
      window.localStorage.setItem(KEPT, "1")
    }
    return window.localStorage.getItem(KEPT) === "1"
  } catch {
    return false
  }
}

/**
 * Edit, on a post's own page (task posts/01, Part 48).
 *
 * An admin signs in at the platform's address, and that sign-in is never sent
 * to the site's own, so this page can't tell an admin from a reader. The link
 * from Admin carries a mark instead. This keeps it in that browser and takes
 * it out of the address at once, so a copied link never hands it on. Somebody
 * who fakes the mark gets a link to a page that asks them to sign in.
 */
export function EditPostButton({ href }: { href: string }) {
  const shown = React.useSyncExternalStore(noStore, markIsKept, () => false)
  React.useEffect(() => {
    const address = new URL(window.location.href)
    if (address.searchParams.get(EDIT_MARK.name) !== EDIT_MARK.value) return
    address.searchParams.delete(EDIT_MARK.name)
    window.history.replaceState(window.history.state, "", address)
  }, [])
  if (!shown) return null
  return (
    <Button asChild size="sm" variant="outline" className="w-fit">
      <a href={href}>
        <PencilIcon />
        Edit
      </a>
    </Button>
  )
}
