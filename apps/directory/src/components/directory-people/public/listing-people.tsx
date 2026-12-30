import { Link } from "@tanstack/react-router"

import { PersonRow } from "@/components/directory-people/public/person-cards"
import { Card, CardContent } from "@/components/ui/card"
import type { PeopleRow } from "@/lib/api/directory/public"
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

/**
 * "People": who is at a listing, on that listing's own page (task people/01,
 * Part 8), up to eight and then a link to everybody there. Left out entirely
 * when nobody is linked.
 */
export function ListingPeopleBox({ here, listingSlug }: { here: PeopleRow | null; listingSlug: string }) {
  if (!here?.people.length) return null
  return (
    <Card>
      <CardContent className="grid gap-4">
        <h2 className="text-lg font-semibold">People</h2>
        <ul className="grid gap-4 sm:grid-cols-2">
          {here.people.map((person) => (
            <li key={person.id} className="min-w-0">
              <PersonRow person={person} showRole showPlace={false} />
            </li>
          ))}
        </ul>
        {here.total > here.people.length ? (
          <Link
            to="/people"
            search={{ at: listingSlug }}
            className={cn("w-fit rounded-sm text-sm font-medium hover:underline", focusRing)}
          >
            See all {here.total}
          </Link>
        ) : null}
      </CardContent>
    </Card>
  )
}
