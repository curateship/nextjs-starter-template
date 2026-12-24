import * as React from "react"

import { LEAD_GROUPS, type LeadGroup } from "@/lib/dating/leads"
import { useEffectBeforePaint } from "@/lib/hooks/use-effect-before-paint"

const keyOf = (section: string) => `date-folded-headings:${section}`

function readFolded(section: string): Set<LeadGroup> {
  try {
    const kept: unknown = JSON.parse(window.localStorage.getItem(keyOf(section)) ?? "[]")
    return new Set(Array.isArray(kept) ? LEAD_GROUPS.filter((group) => kept.includes(group)) : [])
  } catch {
    // Storage is blocked, or holds something else.
    return new Set()
  }
}

/**
 * Which status headings are closed in one section's list, remembered in this
 * browser for each of Leads, Matches and Dates. Read just before the first
 * paint, not on the first draw, so the server and the browser draw the same
 * page (`useRememberedChoice`); `ready` says that read has happened.
 *
 * Over is left out of what is remembered. Its heading is only there when over
 * leads are asked for (`overAsked`), and being asked for opens it. Closing it
 * by hand holds until they are asked for again.
 */
export function useFoldedHeadings(section: string, overAsked: boolean) {
  const [folded, setFolded] = React.useState<{ groups: Set<LeadGroup>; ready: boolean }>({ groups: new Set(), ready: false })
  useEffectBeforePaint(() => setFolded({ groups: readFolded(section), ready: true }), [section])

  const [over, setOver] = React.useState({ asked: overAsked, shut: false })
  if (over.asked !== overAsked) setOver({ asked: overAsked, shut: false })

  return {
    ready: folded.ready,
    isFolded: (group: LeadGroup) => (group === "over" ? over.shut : folded.groups.has(group)),
    toggle: (group: LeadGroup) => {
      if (group === "over") return setOver((now) => ({ ...now, shut: !now.shut }))
      const groups = new Set(folded.groups)
      if (!groups.delete(group)) groups.add(group)
      setFolded({ groups, ready: true })
      try {
        window.localStorage.setItem(keyOf(section), JSON.stringify([...groups]))
      } catch {
        // Not remembered, and closed all the same.
      }
    },
  }
}
