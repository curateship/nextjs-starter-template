import * as React from "react"

import { PersonCards } from "@/components/directory-people/public/person-cards"
import { Button } from "@/components/ui/button"
import { loadRecentPeople, type StyledPeople } from "@/lib/api/directory-people/public"
import {
  clearRecentPeople,
  readRecentPeople,
  RECENT_PEOPLE_SHOWN,
  rememberPerson,
} from "@/lib/directory-people/people-browser-list"

/**
 * "Recently viewed" at the foot of the People page and of each person's page
 * (task people/01, Part 36). It is the listing row in
 * `components/directory/public/recently-viewed-listings.tsx` with people.
 *
 * On a person's page it also records them, after reading the list, so the page
 * being read is never one of its own cards. The cards are read fresh each
 * time, so somebody deleted, unpublished or off the lists is simply not there.
 */
export function RecentlyViewedPeople({
  currentId,
  remember = true,
}: {
  /** The person whose page this is. Absent on the People page. */
  currentId?: string
  /** False for somebody off the lists: they could never be one of the cards. */
  remember?: boolean
}) {
  // Tagged with the page they were read for, so moving from one person to
  // another through this row never leaves the last page's cards up.
  const [row, setRow] = React.useState<{ forId: string | undefined; found: StyledPeople | null }>({ forId: undefined, found: null })

  React.useEffect(() => {
    const ids = readRecentPeople().filter((id) => id !== currentId)
    if (currentId && remember) rememberPerson(currentId)
    if (ids.length === 0) return
    let current = true
    loadRecentPeople(ids)
      .then((fresh) => {
        if (current) setRow({ forId: currentId, found: fresh })
      })
      // The row is an extra. A failed read leaves it out of a page that loaded fine.
      .catch(() => undefined)
    return () => {
      current = false
    }
  }, [currentId, remember])

  const found = row.forId === currentId ? row.found : null
  if (!found?.people.length) return null

  return (
    <section className="grid gap-2 md:gap-3" aria-labelledby="recently-viewed-people">
      <div className="flex items-center justify-between gap-2">
        <h2 id="recently-viewed-people" className="text-lg font-semibold tracking-tight">
          Recently viewed
        </h2>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            clearRecentPeople()
            setRow({ forId: currentId, found: null })
          }}
        >
          Clear
        </Button>
      </div>
      <PersonCards people={found.people.slice(0, RECENT_PEOPLE_SHOWN)} style={found.style} showRole />
    </section>
  )
}
