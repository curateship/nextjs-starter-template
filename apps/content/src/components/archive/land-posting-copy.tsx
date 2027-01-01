import * as React from "react"

import type { ContentDraft } from "@/components/content-app/content-layout"
import { RecordNotice } from "@/components/shared/record-status"
import { Button } from "@/components/ui/button"
import { getArchiveErrorMessage, landNewestExports } from "@/lib/api/archive/items"

/** How often it reads the list again while the copy is on its way, and for how long before it says so. */
const LANDING_POLL_MS = 3_000
const LANDING_GIVE_UP_MS = 90_000

/**
 * An Exported or Posted video or carousel with no posting copy yet
 * (`workspace/docs/archive.md`): one exported before exports landed by
 * themselves on 9 Dec 2026, or whose landing failed. Drawn in its open panel,
 * it makes one from the newest export, and the list is read until it shows.
 * The dot after its name says how that goes.
 */
export function LandPostingCopy({ draft, onLanded }: { draft: ContentDraft; /** Reads the list again. */ onLanded: () => void }) {
  const [failed, setFailed] = React.useState<string | null>(null)
  const [none, setNone] = React.useState(false)
  const [tries, setTries] = React.useState(0)
  const kind = draft.kind === "carousel" ? ("carousel" as const) : ("video" as const)
  const landed = React.useEffectEvent(onLanded)

  React.useEffect(() => {
    let cancelled = false
    landNewestExports({ kind, id: draft.id }).then(
      (answer) => {
        if (cancelled) return
        if (answer.landed) landed()
        else setNone(true)
      },
      (failure: unknown) => {
        if (!cancelled) setFailed(getArchiveErrorMessage(failure))
      }
    )
    return () => {
      cancelled = true
    }
  }, [kind, draft.id, tries])

  // The copy goes in through the same landing every export uses; read the list until it shows.
  React.useEffect(() => {
    if (failed || none) return
    const timer = setInterval(() => landed(), LANDING_POLL_MS)
    const giveUp = setTimeout(() => setFailed("It did not get ready to post."), LANDING_GIVE_UP_MS)
    return () => {
      clearInterval(timer)
      clearTimeout(giveUp)
    }
  }, [failed, none, tries])

  if (none) return <RecordNotice>Its export is gone. Export it again to post it.</RecordNotice>
  if (!failed) return <RecordNotice>Getting it ready to post.</RecordNotice>
  return (
    <RecordNotice>
      <span className="grid justify-items-start gap-2">
        {failed}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            setFailed(null)
            setTries((count) => count + 1)
          }}
        >
          Try again
        </Button>
      </span>
    </RecordNotice>
  )
}
