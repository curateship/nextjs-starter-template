/**
 * Set on a box around the shell's `DashboardsRows`, so a row's name wraps to
 * a second line instead of being cut in the narrowest left panel
 * ("Thumbnail edi…", "Overvi…"). The rows are the shell's and cut every name,
 * so the wrap is set from Content's side. The Dashboards, Editors and Research
 * blocks all use it (polish batch 10, Polish/07 Part 6).
 *
 * A name wraps only between words. A row is a wrapping line, so a one-word
 * name too long to sit beside its count keeps its line and the count goes
 * under it, at the right; breaking inside the word read "Overvie / w" and
 * "Messag / es" at 1280 (Polish/15 Part 3).
 */
export const WRAP_ROW_NAMES =
  "[&_.truncate]:leading-snug [&_.truncate]:whitespace-normal " +
  "[&_[data-side-rows-all]>button]:flex [&_[data-side-rows-all]>button]:flex-wrap " +
  "[&_[data-side-rows-all]>button]:gap-x-2 [&_[data-side-rows-all]>button]:gap-y-0.5 " +
  "[&_[data-side-rows-all]>button>span:nth-child(2)]:ml-auto"
