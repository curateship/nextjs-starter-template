import { colorOf } from "@/components/trade/indicator-color"
import type { ChartSurface } from "@/components/trade/price-chart"
import type { IndicatorSide } from "@/lib/trade/indicators/contract"
import { CHART_TAG_HEIGHT, placeTags } from "@/lib/trade/chart-tag-places"
import { formatPrice } from "@/lib/trade/format"
import { cn } from "@/lib/utils"

/** A line's name and price, at its right end. */
export type ChartTag = {
  id: string
  label: string
  price: number
  /** Where the line ends. Null when it runs to the edge of the chart. */
  time: number | null
  color: string
  /** Shown in the app's teal or red instead of `color`. */
  side?: IndicatorSide
}

const EDGE = 4

export function ChartTags({
  surface,
  tags,
  avoid,
}: {
  surface: ChartSurface
  tags: readonly ChartTag[]
  avoid: readonly number[]
}) {
  const shown = tags.flatMap((tag) => {
    const y = surface.yOf(tag.price)
    const x = tag.time === null ? surface.width : surface.xOf(tag.time) + EDGE
    // Scrolled away from the line's end, there is nothing here to name.
    if (y === null || y < 0 || y > surface.height) return []
    if (x < 0 || (tag.time !== null && x > surface.width + EDGE)) return []
    return [{ ...tag, x, y }]
  })
  if (shown.length === 0) return null
  const heights = placeTags(
    shown.map(({ y }) => y),
    avoid.flatMap((price) => surface.yOf(price) ?? []),
    surface.height
  )
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute top-0 left-0 overflow-hidden"
      style={{ width: surface.width, height: surface.height }}
    >
      {shown.map((tag, index) => (
        <span
          key={tag.id}
          className={cn(
            "absolute top-0 left-0 flex items-center rounded border border-current bg-background px-1 text-[10px] leading-none font-medium whitespace-nowrap tabular-nums",
            tag.side && colorOf(tag.side)
          )}
          style={{
            height: CHART_TAG_HEIGHT,
            color: tag.side ? undefined : tag.color,
            // Beside the end of its line, or as far right as it fits.
            transform: `translate(min(${tag.x}px, calc(${surface.width - EDGE}px - 100%)), ${heights[index] - CHART_TAG_HEIGHT / 2}px)`,
          }}
        >
          {tag.label} {formatPrice(tag.price)}
        </span>
      ))}
    </div>
  )
}
