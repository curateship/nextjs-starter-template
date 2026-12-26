import { plural } from "@/lib/format/plural"

/**
 * "12 people signed up and the 3 on the waiting list", to follow "the" in a
 * sentence about who is emailed. Null when nobody is on the list.
 */
export function peopleOnTheList(signedUp: number, waiting: number): string | null {
  const who = [
    signedUp ? `${signedUp} ${plural(signedUp, "person", "people")} signed up` : null,
    waiting ? `${waiting} on the waiting list` : null,
  ].filter(Boolean)
  return who.length ? who.join(" and the ") : null
}

/**
 * What a delete or a withdraw says about them: "12 people are signed up and
 * won't be told." Null when nobody is on the list.
 */
export function peopleNotTold({ signedUp, waiting }: { signedUp: number; waiting: number }): string | null {
  if (!signedUp && !waiting) return null
  const on = signedUp
    ? `${signedUp} ${plural(signedUp, "person is", "people are")} signed up`
    : `${waiting} ${plural(waiting, "person is", "people are")} on the waiting list`
  return signedUp && waiting ? `${on}, ${waiting} more on the waiting list, and none of them will be told.` : `${on} and won't be told.`
}
