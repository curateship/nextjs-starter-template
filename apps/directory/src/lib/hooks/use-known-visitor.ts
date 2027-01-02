import * as React from "react"

import { loadCurrentUser } from "@/lib/api/auth/auth"

/** Who is signed in, as a public form fills them in. Both are empty while nobody is, and until the answer comes. */
export type KnownVisitor = {
  name: string
  email: string
  /** Whether a box holds something the visitor typed themselves, and not what was filled in for them. */
  wrote: (words: string) => boolean
}

const visitor = (name: string, email: string): KnownVisitor => ({
  name,
  email,
  wrote: (words) => !["", name, email].includes(words.trim()),
})
const NOBODY = visitor("", "")

/** A page can hold several forms, and they ask together. It is kept for no longer than that, so signing out is never missed. */
let asking: Promise<KnownVisitor> | null = null
function ask(): Promise<KnownVisitor> {
  asking ??= loadCurrentUser()
    .then((user) => (user ? visitor(user.name.trim(), user.email.trim()) : NOBODY))
    // The boxes stay empty, as they are for anybody signed out.
    .catch(() => NOBODY)
    .finally(() => {
      asking = null
    })
  return asking
}

/**
 * Fills a public form in for a signed-in member (task directory/52, Part 41).
 * It is asked in the browser, because the pages these forms are on are kept
 * and shown to everybody.
 *
 * `fill` puts the name and email in the boxes that are still empty. A window
 * passes `opened`: nobody is asked about until it first opens, and it is filled
 * again each time, because it empties its boxes as it opens.
 */
export function useKnownVisitor(fill: (who: { name: string; email: string }) => void, opened: unknown = true): KnownVisitor {
  const [who, setWho] = React.useState(NOBODY)
  const latest = React.useRef(fill)
  React.useEffect(() => {
    latest.current = fill
  })
  const wanted = Boolean(opened)
  React.useEffect(() => {
    if (!wanted) return
    let here = true
    void ask().then((answer) => here && setWho(answer))
    return () => {
      here = false
    }
  }, [wanted])
  React.useEffect(() => {
    if (opened && who !== NOBODY) latest.current(who)
  }, [who, opened])
  return who
}
