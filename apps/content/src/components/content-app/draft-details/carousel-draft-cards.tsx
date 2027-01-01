import * as React from "react"
import { GalleryHorizontalIcon } from "lucide-react"

import { listTimeText } from "@/lib/content-app/list-time"
import { DraftCard, DraftPlaceProvider, FactRows } from "@/components/content-app/draft-details/draft-card"
import { useDraftPlace, useReadAgainWhile, WAITING_RECHECK_MS } from "@/components/content-app/draft-details/draft-place"
import { isExportActive } from "@/components/video-editor/use-project-exports"
import { ExportsCard } from "@/components/content-app/draft-details/draft-export-cards"
import { DraftStandingLines, WentOutCard } from "@/components/content-app/draft-details/video-draft-cards"
import { ErrorRow } from "@/components/ui/error-row"
import { getDraftDetailsErrorMessage, loadCarouselDraftDetails } from "@/lib/api/content-app/draft-details"
import type { CarouselDraftDetails } from "@/lib/content-app/draft-details"
import { useLoad } from "@/lib/hooks/use-load"

/**
 * A carousel's cards (`workspace/docs/draft-panel.md`): its newest exports and
 * where they went out, on a project's Content and under the carousel editor's
 * Slide card. On Content where they went out is a tab of Details. What it is comes before them, as Details on a
 * dashboard and as This carousel in the editor. A carousel's exports go into
 * its project's Content by themselves, so there is no All exports here.
 */
export function CarouselDraftCards({
  details,
  onChanged,
}: {
  details: CarouselDraftDetails
  onChanged: () => void
}) {
  const { where } = useDraftPlace()
  return (
    <>
      <ExportsCard exports={details.exports} onChanged={onChanged} />
      {where === "editor" ? <WentOutCard wentOut={details.wentOut} /> : null}
    </>
  )
}

/**
 * The carousel editor's cards with no layer picked, under the Slide card. Read
 * again each time a save lands, and blank until the first read arrives, as
 * every editor side panel is.
 */
export function EditorCarouselCards({ carouselId, saveStatus }: { carouselId: string; saveStatus: string }) {
  const [saves, setSaves] = React.useState(0)
  const lastStatus = React.useRef(saveStatus)
  React.useEffect(() => {
    if (lastStatus.current === "saving" && saveStatus === "saved") setSaves((count) => count + 1)
    lastStatus.current = saveStatus
  }, [saveStatus])
  const details = useLoad(() => loadCarouselDraftDetails(carouselId), getDraftDetailsErrorMessage, { keys: [carouselId, saves] })
  useReadAgainWhile(Boolean(details.data?.exports.newest.some(isExportActive)), WAITING_RECHECK_MS.exporting, details.retry, details.data)
  const shown = details.data && details.data.id === carouselId ? details.data : null
  return (
    // The carousel editor has no rail panel these open, and no other video to show.
    <DraftPlaceProvider value={{ where: "editor", guest: false, showVideo: () => undefined }}>
      {details.error ? <ErrorRow message={details.error} onRetry={details.retry} /> : null}
      {shown ? (
        <>
          <DraftStandingLines exports={shown.exports} wentOut={shown.wentOut} />
          <DraftCard id="this-carousel" title="This carousel" icon={<GalleryHorizontalIcon />}>
            <FactRows
              rows={[
                ["Format", shown.format],
                ["Slides", String(shown.slides)],
                ["Last edited", listTimeText(shown.updatedAt)],
                ...(shown.isTemplate ? ([["Template", "New carousels can start from it"]] as [string, React.ReactNode][]) : []),
              ]}
            />
          </DraftCard>
          <CarouselDraftCards details={shown} onChanged={details.retry} />
        </>
      ) : null}
    </DraftPlaceProvider>
  )
}
