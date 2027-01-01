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
 *
 * A click never changes a row's height (Polish/18 Part 2). The picked row's
 * bar took 20px beside the name, so "Overview 6" dropped its count under the
 * name and went from 34px to 53px, and every row below moved. Here the bar
 * lies over the row and the name is moved across by those 20px without
 * taking them, so a row is laid out the same picked or not.
 *
 * A name keeps some room free after it for that move: 10px with no count, so
 * a picked name never passes its row, and 6px before a count. With the 8px
 * gap that leaves a picked name up to 6px inside the count's grey box, which
 * has 10px before its number. Keeping the whole 20px free would put the
 * count under "Overview", "Accounts" and "Messages" at rest at 1440, where
 * a name has 79px beside its count and they are 64, 63 and 68px. The move
 * slides only when the shell's bar does (`press-motion.ts`): armed by a
 * click, and never with less motion asked for.
 */
// Each class is written out whole: Tailwind finds a class by reading this file, and can't read one put together here.
export const WRAP_ROW_NAMES =
  // The page editor round the blocks breaks words anywhere, so a name's own box would split one before its count moved down.
  "[overflow-wrap:normal] [&_*]:[overflow-wrap:normal] " +
  // Under 136px wide, as at 1280, "Dashboards" has 76px and needs 84 at its full size.
  "@max-[8.5rem]/left-panel:[&_[data-fold-heading]_h2]:text-[0.8125rem] @max-[8.5rem]/left-panel:[&_[data-fold-heading]_h2_*]:text-[0.8125rem] " +
  // A row with its count beside it (Anti Detect's Projects) gives the name the whole line while the panel is narrow.
  "@max-[11rem]/left-panel:[&_button:has(>[data-row-name])]:flex @max-[11rem]/left-panel:[&_button:has(>[data-row-name])]:flex-wrap @max-[11rem]/left-panel:[&_button:has(>[data-row-name])]:gap-y-0.5 " +
  // "Connected", its dot and its count stay on one line, picked or not (Polish/23 Part 15): 4px between them, the
  // count with no grey box, as the Dashboards rows have it this narrow, and a small bar in the row's own left padding.
  "@max-[11rem]/left-panel:[&_button:has(>[data-row-name])]:gap-x-1 " +
  "@max-[11rem]/left-panel:[&_:has(>[data-row-name])>*:last-child:not([data-row-name])]:bg-transparent @max-[11rem]/left-panel:[&_:has(>[data-row-name])>*:last-child:not([data-row-name])]:px-0 @max-[11rem]/left-panel:[&_:has(>[data-row-name])>*:last-child:not([data-row-name])]:text-xs " +
  "@max-[11rem]/left-panel:[&_button>[data-row-name]]:relative @max-[11rem]/left-panel:[&_button>[data-row-name]>[data-dashboards-bar]]:absolute " +
  "@max-[11rem]/left-panel:[&_button>[data-row-name]>[data-dashboards-bar]]:-left-2 @max-[11rem]/left-panel:[&_button>[data-row-name]>[data-dashboards-bar]]:mr-0 " +
  "@max-[11rem]/left-panel:[&_button>[data-row-name]>[data-dashboards-bar]]:max-w-1.5 " +
  "@max-[11rem]/left-panel:[&_button:has(>[data-row-name])>*:last-child:not([data-row-name])]:ml-auto " +
  "[&_.truncate]:leading-snug [&_.truncate]:whitespace-normal " +
  "[&_[data-side-rows-all]>button]:flex [&_[data-side-rows-all]>button]:flex-wrap " +
  "[&_[data-side-rows-all]>button]:gap-x-2 [&_[data-side-rows-all]>button]:gap-y-0.5 " +
  "[&_[data-side-rows-all]>button>span:nth-child(2)]:ml-auto " +
  // The bar, out of the line and in the middle of the name's height.
  "[&_[data-side-rows-all]>button>span:first-child]:relative " +
  // The room a name keeps free for its move: 10px with no count, 6px before a count.
  "[&_[data-side-rows-all]>button>span:only-child]:pr-2.5 [&_[data-side-rows-all]>button>span:first-child:not(:only-child)]:pr-1.5 " +
  "[&_[data-side-rows-all]_[data-dashboards-bar]]:absolute [&_[data-side-rows-all]_[data-dashboards-bar]]:top-1/2 " +
  "[&_[data-side-rows-all]_[data-dashboards-bar]]:left-0 [&_[data-side-rows-all]_[data-dashboards-bar]]:-translate-y-1/2 " +
  // The picked name, across by the bar's 12px and its 8px gap.
  "[&_[data-side-rows-all]>button[aria-current=true]_.truncate]:translate-x-5 " +
  "motion-safe:[&_[data-slide-armed]+span]:transition-transform " +
  "motion-safe:[&_[data-slide-armed]+span]:duration-[220ms] " +
  "motion-safe:[&_[data-slide-armed]+span]:ease-[cubic-bezier(0.2,0.8,0.2,1)]"
