import { ThumbnailPreview } from "@/components/video-thumbnails/thumbnail-layer"
import { useBoxWidth } from "@/lib/content-app/use-box-width"
import type { ThumbnailDesign } from "@/lib/video/thumbnails"

/**
 * A thumbnail's design drawn as wide as the box it is put in, for a card or
 * a panel that has no picture of it to show (Content's drafts, `thumbnails.md`).
 * Decorative: the card's name says which thumbnail it is.
 */
export function ThumbnailFill({ design, filterKey }: { design: ThumbnailDesign; filterKey: string }) {
  const [box, width] = useBoxWidth()
  return (
    <span ref={box} aria-hidden className="flex size-full items-center justify-center overflow-hidden">
      {width > 0 ? <ThumbnailPreview design={design} width={width} filterKey={filterKey} /> : null}
    </span>
  )
}
