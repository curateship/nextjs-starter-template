import type { OwnerEvents } from "@/lib/api/events/submissions"

import type { InboxItem } from "./desk"

/** How many rows the Messages page opens with. */
export const INBOX_SHOWN = 20

/** A sign-up joins the inbox for as long as an applicant does. Who's coming, on Events, keeps them all. */
const SIGN_UP_DAYS = 90

/** About the picked listing, or about all of them. A page about a person has no listing, so its messages are in every one. */
const isAbout = (item: InboxItem, listingId: string | null) => listingId === null || item.listingId === null || item.listingId === listingId

/** The number beside Messages, and in the first line of its page. */
export const messagesToAnswer = (items: InboxItem[], listingId: string | null) =>
  items.filter((item) => item.kind === "message" && item.open && isAbout(item, listingId)).length

/** How many applicants each of a listing's jobs has that nobody has looked at, by job. */
export function newApplicants(items: InboxItem[], listingId: string): Map<string, number> {
  const counts = new Map<string, number>()
  for (const { kind, open, opens, listingId: at } of items) {
    if (kind === "applicant" && open && opens && at === listingId) counts.set(opens.id, (counts.get(opens.id) ?? 0) + 1)
  }
  return counts
}

/**
 * Everybody who reached this owner, newest first: what the server found, and
 * the people signed up to their events, which the Events page has read
 * already. A page about a person has no listing, so its messages are there
 * whichever listing is picked.
 */
export function wholeInbox(items: InboxItem[], events: OwnerEvents, listingId: string | null, now: number): InboxItem[] {
  const since = now - SIGN_UP_DAYS * 24 * 60 * 60 * 1000
  const signUps = Object.entries(events.events).flatMap(([at, list]) =>
    list.flatMap((event) =>
      (event.signUps?.people ?? [])
        .filter((person) => person.signedUpAt.getTime() > since)
        .map(
          (person): InboxItem => ({
            id: `signUp:${event.id}:${person.email}:${person.signedUpAt.getTime()}`,
            kind: "signUp",
            listingId: at,
            about: event.title,
            opens: null,
            name: person.name,
            email: person.email,
            text: person.answer,
            at: person.signedUpAt,
            open: false,
            message: null,
          })
        )
    )
  )
  return [...items, ...signUps]
    .filter((item) => isAbout(item, listingId))
    .sort((a, b) => b.at.getTime() - a.at.getTime())
}
