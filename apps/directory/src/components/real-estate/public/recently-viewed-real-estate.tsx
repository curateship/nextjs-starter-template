import * as React from "react"

import { RealEstateCards } from "@/components/real-estate/public/real-estate-cards"
import { Button } from "@/components/ui/button"
import { loadRecentRealEstate, type PublicRealEstateCard } from "@/lib/api/real-estate/public"
import {
  RECENT_REAL_ESTATE_SHOWN,
  clearRecentRealEstate,
  readRecentRealEstate,
  rememberRealEstate,
} from "@/lib/real-estate/real-estate-browser-lists"

/**
 * "Recently viewed" on the Real estate page and under each property (task
 * real-estate/01, Part 27): the last few properties this browser opened, as
 * the page's own cards. It is the listing row in
 * `components/directory/public/recently-viewed-listings.tsx` with properties.
 *
 * On a property's page it also records that property, and leaves it out of
 * its own row. It reads the list before recording, so the page being read is
 * never one of its cards.
 *
 * Drawn only in the browser, after the page has loaded: the server has no
 * idea what this browser opened. The cards are read fresh each time, so a
 * property that has since ended is simply not there. With none, nothing is
 * drawn at all.
 */
export function RecentlyViewedRealEstate({
  currentId,
  remember = true,
}: {
  /** The property whose page this is. Absent on the Real estate page. */
  currentId?: string
  /** False on the page of a property that has ended: it could never be one of the cards. */
  remember?: boolean
}) {
  // Tagged with the page they were read for, so moving from one property to
  // another through this row never leaves the last page's cards up.
  const [row, setRow] = React.useState<{ forId: string | undefined; cards: PublicRealEstateCard[] }>({
    forId: undefined,
    cards: [],
  })

  React.useEffect(() => {
    const ids = readRecentRealEstate().filter((id) => id !== currentId)
    if (currentId && remember) rememberRealEstate(currentId)
    if (ids.length === 0) return

    let current = true
    loadRecentRealEstate(ids)
      .then((fresh) => {
        if (current) setRow({ forId: currentId, cards: fresh.slice(0, RECENT_REAL_ESTATE_SHOWN) })
      })
      // The row is an extra. A failed read leaves it out rather than putting
      // an error at the foot of a page that loaded fine.
      .catch(() => undefined)
    return () => {
      current = false
    }
  }, [currentId, remember])

  const cards = row.forId === currentId ? row.cards : []
  if (cards.length === 0) return null

  return (
    <section className="grid gap-2 md:gap-3" aria-labelledby="recently-viewed-real-estate">
      <div className="flex items-center justify-between gap-2">
        <h2 id="recently-viewed-real-estate" className="text-lg font-semibold tracking-tight">
          Recently viewed
        </h2>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            clearRecentRealEstate()
            setRow({ forId: currentId, cards: [] })
          }}
        >
          Clear
        </Button>
      </div>
      <RealEstateCards properties={cards} compare />
    </section>
  )
}
