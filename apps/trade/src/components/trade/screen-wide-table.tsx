import * as React from "react"

/**
 * Holds a table to the width of the page. A table wider than that slides inside
 * its own card and never pushes the page sideways.
 *
 * Settings sizes its panel to what is inside it, so on a phone a wide table made
 * the whole page wide. The empty bar asks for the full width of the screen and
 * takes no height, and the column gives out only what there is.
 */
export function ScreenWideTable({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)]">
      <div aria-hidden="true" className="w-screen max-w-full" />
      <div className="@container">{children}</div>
    </div>
  )
}

/**
 * What an empty table inside `ScreenWideTable` says, wrapped to the part of the
 * table on screen. Centred in the whole table, the words would run off a phone.
 */
export function EmptyTableWords({ children }: { children: React.ReactNode }) {
  return (
    <div className="sticky left-4 flex w-[calc(100cqw-2rem)] flex-col items-center gap-3 py-4 whitespace-normal">
      {children}
    </div>
  )
}
