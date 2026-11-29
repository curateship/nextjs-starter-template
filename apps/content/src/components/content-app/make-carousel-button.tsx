import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import { GalleryHorizontalIcon, Loader2Icon } from "lucide-react"

import { useWriter } from "@/components/video-templates/template-store"
import { FitLabel, TipButton } from "@/components/viral/send-to-video"
import { getMakeCarouselErrorMessage, makeCarouselFromWords } from "@/lib/api/content-app/carousels"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"
import { withEstimate, writerCostCents } from "@/lib/video/ai-estimates"

/**
 * Make a carousel, with its price on the button (Tyler's rule,
 * `price-before-you-press.md`): the AI writes a carousel from `words` into
 * `projectId`, and it opens in the carousel editor. `cover` is a line the
 * first slide says word for word, such as a hook. The price is the carousel
 * writer's, read from Settings → AI writer, for the words sent and about
 * seven slides back. In a footer row of buttons it is one of them: in a
 * narrow panel it shows its icon alone, with its words in its tooltip, as
 * Make a draft does (`FitLabel`).
 */
export function MakeCarouselButton({
  projectId,
  words,
  cover,
  className,
}: {
  projectId: string
  words: string
  cover?: string
  className?: string
}) {
  const navigate = useNavigate()
  const writer = useWriter()
  const [busy, setBusy] = React.useState(false)
  const cents = writer ? writerCostCents(writer, 1_800 + words.length + (cover?.length ?? 0), 1_500) : null

  async function make() {
    setBusy(true)
    dismissErrorToast()
    try {
      const made = await makeCarouselFromWords({ projectId, words, cover })
      await navigate({ to: "/admin/video-carousels/$projectId", params: { projectId: made.projectId }, search: { carousel: made.carouselId } })
    } catch (error) {
      showErrorToast(getMakeCarouselErrorMessage(error))
      setBusy(false)
    }
  }

  const label = busy ? "Writing the carousel…" : withEstimate("Make a carousel", cents)
  return (
    <TipButton type="button" variant="outline" tip={label} className={cn("min-w-0", className)} disabled={busy} onClick={() => void make()}>
      {busy ? <Loader2Icon className="animate-spin" /> : <GalleryHorizontalIcon />}
      <FitLabel full={label} short={busy ? "Writing…" : "Carousel"} />
    </TipButton>
  )
}
