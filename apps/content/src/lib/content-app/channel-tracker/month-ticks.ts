/**
 * Which months the Months chart labels, so no two labels touch
 * (`workspace/docs/tools.md`; polish batch 7, 30 Nov 2026). The chart used to
 * pick how many to skip from the number of months alone, so a phone printed
 * them on top of each other.
 *
 * - **Every month** in full ("Nov 2026") when the chart is wide enough.
 * - **Every few months** in full on a wide chart with more months than fit.
 * - **Years alone** ("2026", under each January) on a chart as narrow as a
 *   phone's, every few years when even those would touch. A stretch with no
 *   January in it names its first month instead.
 */

/** A label in full at the chart's 10px, with the gap that keeps two apart. */
const MONTH_LABEL_PX = 56
/** A year alone, with its gap. */
const YEAR_LABEL_PX = 34
/** Narrower than this, as a phone's chart is, the labels are years alone. */
const NARROW_CHART_PX = 420

export type MonthTicks = {
  /** The months that get a label, "2026-11", oldest first. */
  months: string[]
  /** Whether a label is the year alone. */
  years: boolean
}

export function monthTicks(months: readonly string[], plotWidth: number): MonthTicks {
  if (!months.length || plotWidth <= 0) return { months: [], years: false }
  if (months.length * MONTH_LABEL_PX <= plotWidth) return { months: [...months], years: false }
  if (plotWidth >= NARROW_CHART_PX) {
    const every = Math.ceil((months.length * MONTH_LABEL_PX) / plotWidth)
    return { months: months.filter((_month, index) => index % every === 0), years: false }
  }
  const januaries = months.filter((month) => month.endsWith("-01"))
  if (!januaries.length) return { months: [months[0]], years: false }
  // Twelve bars apart: how many years one label's width covers.
  const yearPx = (plotWidth / months.length) * 12
  const every = Math.max(1, Math.ceil(YEAR_LABEL_PX / yearPx))
  return { months: januaries.filter((_month, index) => index % every === 0), years: true }
}
