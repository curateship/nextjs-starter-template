/**
 * A line of an open activity's details (task "Misc 3", Tyler's drawing of
 * 20 Dec 2026): the name over the value in a narrow panel, side by side from
 * 18rem, where the longest date fits beside its name. Every line has the same
 * height, whatever it holds (task "Misc 2"; Tyler, 28 Dec 2026: "the spacing
 * between items all must be equal"), so a value is one line of words
 * (`one-line.tsx`). `--property-name` on the box around the lines widens the
 * names' column, for a name longer than an activity has. Shared by the lines that open a choice (`pick-rows.tsx`)
 * and the ones that don't (`activity-details.tsx`).
 */
export const PROPERTY_ROW =
  "grid h-11 w-full grid-cols-1 grid-rows-2 items-center gap-x-3 rounded-md px-2 py-0.5 text-left text-sm @[18rem]/details:h-8 @[18rem]/details:grid-cols-[var(--property-name,7rem)_minmax(0,1fr)] @[18rem]/details:grid-rows-1"
