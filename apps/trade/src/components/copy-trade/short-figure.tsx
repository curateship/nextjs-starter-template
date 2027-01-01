import { CutText } from "@/components/trade/tip"
import { formatChange, formatCompactUsd, formatWholeUsd } from "@/lib/trade/format"
import { cn } from "@/lib/utils"

/**
 * A figure in a right panel that says itself shorter while the panel is at its
 * narrowest, in place of being cut off. Pointing at the short one says the
 * whole. It changes at the width the panel's own dates do.
 */
export function ShortFigure({ short, full, className }: { short: string; full: string; className?: string }) {
  return (
    <CutText full={full} shortened className={cn("truncate", className)}>
      <span className="@[14.75rem]/details:hidden">{short}</span>
      <span className="hidden @[14.75rem]/details:inline">{full}</span>
    </CutText>
  )
}

/** "$17,851", and "$1.70m" in place of "$1,697,916". */
export function ShortDollars({ value }: { value: number }) {
  const full = formatWholeUsd(value)
  return <ShortFigure full={full} short={full.length > 7 ? formatCompactUsd(value) : full} />
}

/** "+43.64%", and "+43.6%". A small one keeps both decimals, which take no more room. `percent` is out of 100. */
export function ShortChange({ percent, className }: { percent: number; className?: string }) {
  const size = Math.abs(percent)
  const digits = size >= 100 ? 0 : size >= 10 ? 1 : 2
  return (
    <ShortFigure
      full={formatChange(percent / 100)}
      short={`${percent < 0 ? "-" : "+"}${size.toFixed(digits)}%`}
      className={className}
    />
  )
}

/** The dollars beside a percent, whole so they fit: "+$5,315", "-$1.70m". Not drawn while the panel is at its narrowest. */
export function BesideDollars({ value }: { value: number }) {
  const whole = formatWholeUsd(Math.abs(value))
  const sign = Math.round(value) === 0 ? "" : value > 0 ? "+" : "-"
  return (
    <span className="hidden truncate text-muted-foreground @[14.75rem]/details:inline">
      {`${sign}${whole.length > 7 ? formatCompactUsd(Math.abs(value)) : whole}`}
    </span>
  )
}
