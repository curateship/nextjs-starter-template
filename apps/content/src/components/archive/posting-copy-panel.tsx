import * as React from "react"
import { FilmIcon, GalleryHorizontalIcon } from "lucide-react"

import type { PanelDraft } from "@/components/archive/archive-items-panel"
import { CoveredPanel } from "@/components/content-app/covered-panel"
import { useCoveredHeaderClass } from "@/components/content-app/use-covered-header"
import { DashboardCardTitleHeader } from "@/components/shared/dashboard-card-header"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { getArchiveErrorMessage, landNewestExports } from "@/lib/api/archive/items"

/** How often it reads the list again while the copy is on its way, and for how long before it says so. */
const LANDING_POLL_MS = 3_000
const LANDING_GIVE_UP_MS = 90_000

/**
 * The right panel of an Exported or Posted video or carousel that has no
 * posting copy yet (`workspace/tasks/Content/09-one-list-no-archive.md`,
 * Part 2): one exported before exports landed by themselves on 9 Dec 2026,
 * or whose landing failed. It makes one from the newest export as it opens,
 * then the list reads again and the card's posting panel takes its place.
 */
export function PostingCopyPanel({ shown }: { shown: PanelDraft }) {
  const headerClass = useCoveredHeaderClass()
  const [error, setError] = React.useState<string | null>(null)
  const [none, setNone] = React.useState(false)
  const [tries, setTries] = React.useState(0)
  const { draft, copiesLoaded, onLanded } = shown
  const owner = draft.kind === "carousel" ? ("carousel" as const) : ("video" as const)

  React.useEffect(() => {
    // Asked only once the list's copies are read, so one still loading is not made twice.
    if (!copiesLoaded) return
    let cancelled = false
    landNewestExports({ kind: owner, id: draft.id }).then(
      ({ landed }) => {
        if (cancelled) return
        if (!landed) setNone(true)
        else onLanded()
      },
      (failure: unknown) => {
        if (!cancelled) setError(getArchiveErrorMessage(failure))
      }
    )
    return () => {
      cancelled = true
    }
    // Once per card and try; onLanded is the list's and changes with it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [copiesLoaded, owner, draft.id, tries])

  // The copy goes in through the same landing every export uses; read the list until it shows.
  React.useEffect(() => {
    if (!copiesLoaded || error || none) return
    const timer = setInterval(onLanded, LANDING_POLL_MS)
    const giveUp = setTimeout(() => setError("It did not get ready to post. Try again."), LANDING_GIVE_UP_MS)
    return () => {
      clearInterval(timer)
      clearTimeout(giveUp)
    }
  }, [copiesLoaded, error, none, onLanded])

  const Icon = owner === "carousel" ? GalleryHorizontalIcon : FilmIcon
  return (
    <CoveredPanel>
      <DashboardCardTitleHeader icon={<Icon className="size-4" />} title={draft.name} className={headerClass} />
      <div className="grid gap-3 p-3.75">
        {error ? (
          <ErrorRow
            message={error}
            onRetry={() => {
              setError(null)
              setTries((count) => count + 1)
            }}
          />
        ) : none ? (
          <p className="text-sm text-muted-foreground">Its export is gone. Export it again to post it.</p>
        ) : (
          <LoadingRow label="Getting it ready to post…" />
        )}
        <Button type="button" variant="outline" className="justify-self-start" onClick={shown.open}>
          Open in the editor
        </Button>
      </div>
    </CoveredPanel>
  )
}
