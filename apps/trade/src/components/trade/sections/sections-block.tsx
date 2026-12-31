import { EyeIcon, EyeOffIcon } from "lucide-react"

import { useBlockMenu } from "@/components/shared/notes/block-card"
import { DashboardsRows } from "@/components/shared/notes/dashboards-rows"

/** The sections hidden in the block's ⋮ and the order they were dragged into. */
export type SavedSections<View extends string> = {
  /** Never Overview, which is where the block starts. */
  hidden: Exclude<View, "overview">[]
  order: View[]
}

/**
 * The rows of a dashboard's fixed Dashboards block: one per section with its
 * count, the one showing picked. Also drawn on its own while the left page is
 * read or could not be, because it is the only way between them.
 *
 * Its ⋮ lists every section but Overview, an eye on each that hides or shows
 * it, and the rows drag into a new order (Tyler, 11 Nov 2026: "add this same
 * feature for all apps that has dashboards block"), as the shell's Admin
 * Dashboards block does. Overview stays first and is never hidden. The
 * section showing keeps its row until another is picked.
 */
export function SectionsBlock<View extends string>({
  views,
  labels,
  current,
  values,
  sections,
  onPick,
  onReturn,
  onHiddenChange,
  onOrderChange,
}: {
  views: readonly View[]
  labels: Record<View, string>
  current: View
  /** The count on each row; left out while it is read. */
  values: Partial<Record<View, string>>
  /** Null while they are read. */
  sections: SavedSections<View> | null
  onPick: (view: View) => void
  /**
   * While a record is open in the middle, pressing its own row goes back to
   * that row's table. The shell's rows ignore a press on the row already
   * picked, so this block hears it itself.
   */
  onReturn?: () => void
  onHiddenChange: (hidden: SavedSections<View>["hidden"]) => void
  onOrderChange: (order: View[]) => void
}) {
  type Movable = Exclude<View, "overview">
  const hidden: readonly View[] = sections?.hidden ?? []
  const ordered: readonly View[] = sections?.order ?? views
  useBlockMenu(
    sections
      ? ordered
          .filter((view): view is Movable => view !== "overview")
          .map((view) => {
            const isHidden = hidden.includes(view)
            return {
              label: labels[view],
              ariaLabel: `${isHidden ? "Show" : "Hide"} ${labels[view]}`,
              muted: isHidden,
              keepOpen: true,
              end: isHidden ? <EyeOffIcon aria-hidden /> : <EyeIcon aria-hidden />,
              sortKey: view,
              onSelect: () =>
                onHiddenChange(isHidden ? sections.hidden.filter((other) => other !== view) : [...sections.hidden, view]),
            }
          })
      : undefined,
    sections
      ? (keys) => onOrderChange([...views.filter((view) => view === "overview"), ...(keys as View[]).filter((key) => key !== "overview")])
      : undefined
  )
  return (
    // Hears a press on the picked row, which the shell's rows leave alone, so
    // Recipes takes you from a recipe's canvas back to the Recipes table
    // (Tyler, 9 Nov 2026: "if im in the canvas, clicking the sidebar link here
    // doesnt work").
    <div
      onClick={(event) => {
        if (onReturn && event.target instanceof Element && event.target.closest('[aria-current="true"]')) onReturn()
      }}
    >
      <DashboardsRows
        current={current}
        onPick={onPick}
        sections={ordered
          .filter((view) => view === current || !hidden.includes(view))
          .map((view) => ({ key: view, label: labels[view], value: values[view] }))}
      />
    </div>
  )
}
