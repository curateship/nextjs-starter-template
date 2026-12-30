import * as React from "react"
import { Link } from "@tanstack/react-router"

import { Button } from "@/components/ui/button"
import { findPeopleLike, type SamePerson } from "@/lib/api/directory-people/listing-people"
import { PERSON_STATUS_LABELS } from "@/lib/directory-people/person-fields"
import type { SamePersonInput } from "@/lib/directory-people/same-person"
import { describeDuplicateMatch } from "@/lib/directory/submission-duplicates"
import { formatDate } from "@/lib/format/format-time"
import { focusRing } from "@/lib/layout/focus-ring"
import { SEARCH_SETTLE_MS } from "@/lib/nav/list-search"
import { cn } from "@/lib/utils"

/** The people already here who look like the one given, asked again once typing stops. A failed look warns about nobody. */
function useSamePeople(typed: SamePersonInput, exceptId?: string): SamePerson[] {
  const key = JSON.stringify([typed.names, typed.phone ?? "", typed.website ?? "", exceptId ?? ""])
  const [answer, setAnswer] = React.useState<{ key: string; people: SamePerson[] }>({ key: "", people: [] })
  const latest = React.useRef(typed)
  React.useLayoutEffect(() => {
    latest.current = typed
  })
  React.useEffect(() => {
    let gone = false
    const timer = setTimeout(() => {
      findPeopleLike(latest.current, exceptId).then(
        (people) => {
          if (!gone) setAnswer({ key, people })
        },
        () => undefined
      )
    }, SEARCH_SETTLE_MS)
    return () => {
      gone = true
      clearTimeout(timer)
    }
  }, [key, exceptId])
  return answer.key === key ? answer.people : []
}

/** "This may be somebody you have already", with who and why (task people/01, Part 13). It only warns. */
export function SamePersonNote({
  typed,
  exceptId,
  busy = false,
  onReject,
}: {
  typed: SamePersonInput
  exceptId?: string
  busy?: boolean
  /** On a suggestion: turns it down and sends the sender to this person's page. */
  onReject?: (personId: string) => void
}) {
  const people = useSamePeople(typed, exceptId)
  if (!people.length) return null
  return (
    <div role="status" className="grid gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
      <p className="font-medium">This may be somebody you have already.</p>
      <ul className="grid gap-2">
        {people.map((person) => (
          <li key={person.id} className="grid gap-0.5">
            <Link
              to="/admin/people"
              search={{ tab: person.status === "published" ? undefined : person.status, open: person.id }}
              className={cn("w-fit max-w-full rounded-sm font-medium underline underline-offset-2 wrap-break-word", focusRing)}
            >
              {person.name}
            </Link>
            <span className="text-muted-foreground">
              {PERSON_STATUS_LABELS[person.status]}. {describeDuplicateMatch(person.matched)}
              {person.askedDownAt ? ` Asked to come down on ${formatDate(person.askedDownAt)}.` : ""}
            </span>
            {onReject && person.status === "published" ? (
              <Button type="button" variant="outline" size="sm" className="mt-1 w-fit" disabled={busy} onClick={() => onReject(person.id)}>
                Reject, point to it
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  )
}
