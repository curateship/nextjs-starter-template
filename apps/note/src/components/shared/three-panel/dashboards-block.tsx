import * as React from "react"
import { EyeIcon, EyeOffIcon, LayoutDashboardIcon } from "lucide-react"

import { blockView, useBlockMenu } from "@/components/shared/notes/block-card"
import { DashboardsRows } from "@/components/shared/notes/dashboards-rows"
import { blockNode, keepOnPage, type AppBlock } from "@/components/shared/notes/note-block-nodes"
import { orderSections } from "@/lib/layout/styling-values"

/** What the Dashboards block draws, handed down by the left panel. */
export type DashboardsBlockRows = {
  /** The section showing. One on no row, such as People's Roles, picks nothing. */
  current: string
  /** Every row in the dashboard's own order. `fixed` is one that is never hidden or moved, such as Overview. */
  rows: readonly {
    key: string
    label: string
    /** Null while it is read, or for a section with no count. */
    count?: number | null
    fixed?: boolean
  }[]
  hidden: readonly string[]
  /** The order dragged in the block's ⋮. A row it doesn't name comes after the one it follows in `rows`. */
  order?: readonly string[]
  onPick: (key: string) => void
  /** A press on the row already showing. */
  onRepick?: (key: string) => void
  /** Left out while the saved rows are not read yet, so nothing is written over them. */
  onHide?: (hidden: string[]) => void
  onReorder?: (order: string[]) => void
}

const Rows = React.createContext<DashboardsBlockRows | null>(null)

export const DashboardsBlockProvider = Rows.Provider

/**
 * The Dashboards block at the top of every three-panel dashboard's left panel:
 * a row per section with its count, the one showing picked (Tyler, 8 Nov 2026:
 * "we're moving the 3 tabs ... to the left side as a block").
 *
 * Its ⋮ has an eye on every row that can be hidden and drags them into order.
 * The section showing keeps its row until another is picked. Also drawn on its
 * own while the panel is read or could not be, because it is the only way
 * between the sections.
 */
export function DashboardsBlock() {
  const block = React.useContext(Rows)
  const byKey = new Map(block?.rows.map((row) => [row.key, row]))
  const ordered = orderSections([...byKey.keys()], block?.order).flatMap((key) => byKey.get(key) ?? [])
  const free = ordered.filter((row) => !row.fixed)
  // A name saved for a row the dashboard no longer has is let go.
  const hidden = free.map((row) => row.key).filter((key) => block?.hidden.includes(key))
  const onHide = block?.onHide
  useBlockMenu(
    onHide
      ? free.map((row) => {
          const isHidden = hidden.includes(row.key)
          return {
            label: row.label,
            ariaLabel: `${isHidden ? "Show" : "Hide"} ${row.label}`,
            muted: isHidden,
            keepOpen: true,
            end: isHidden ? <EyeOffIcon aria-hidden /> : <EyeIcon aria-hidden />,
            sortKey: row.key,
            onSelect: () => onHide(isHidden ? hidden.filter((other) => other !== row.key) : [...hidden, row.key]),
          }
        })
      : undefined,
    block?.onReorder
  )
  if (!block) return <p className="p-3 text-xs text-muted-foreground">This block shows on its own dashboard.</p>
  return (
    <DashboardsRows
      current={block.current}
      onPick={block.onPick}
      onRepick={block.onRepick}
      sections={ordered
        .filter((row) => row.key === block.current || !hidden.includes(row.key))
        .map((row) => ({ key: row.key, label: row.label, value: row.count?.toLocaleString() }))}
    />
  )
}

/**
 * The block as a dashboard's page holds it: fixed, and never in the "/" list.
 * Make it once, outside a component. `node` and `kind` are saved, the block in
 * every site's page and its fold in every browser, so neither is ever renamed.
 */
export function dashboardsBlock({ key, node, kind }: { key: string; node: string; kind: string }): AppBlock {
  const view = blockView({
    kind,
    title: "Dashboards",
    icon: <LayoutDashboardIcon />,
    Draw: DashboardsBlock,
    fixed: true,
  })
  return {
    key,
    label: "Dashboards",
    icon: LayoutDashboardIcon,
    node,
    extension: keepOnPage(blockNode(node, {}, view)),
    offered: false,
  }
}
