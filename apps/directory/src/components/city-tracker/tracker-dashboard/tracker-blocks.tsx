import * as React from "react"
import { EyeIcon, EyeOffIcon, LayoutDashboardIcon } from "lucide-react"

import { blockView, useBlockMenu } from "@/components/shared/notes/block-card"
import { DashboardsRows } from "@/components/shared/notes/dashboards-rows"
import { blockNode, keepOnPage, type AppBlock } from "@/components/shared/notes/note-block-nodes"
import { TRACKER_SECTIONS_NODE } from "@/lib/city-tracker/tracker-dashboard-page"
import {
  TRACKER_LIST_SECTIONS,
  TRACKER_ROWS,
  TRACKER_SECTION_LABELS,
  type TrackerListSection,
  type TrackerRow,
  type TrackerSection,
} from "@/lib/city-tracker/tracker-dashboard-search"
import { orderSections } from "@/lib/layout/styling-values"

/**
 * The City tracker dashboard's own block on its left page (task city-tracker/01, Part 1),
 * drawn the way the Jobs dashboard's is: **Dashboards**, fixed, with Overview,
 * Places and Custom fields, the one showing picked, each with its count. Its ⋮
 * shows and hides every row but Overview and drags them into order.
 *
 * Needs you is a tab of the Places row and Kinds opens from the left header's
 * ⋮, so neither is a block here.
 */

export type TrackerBlocks = {
  /** Kinds is on no row of this block, so nothing is picked while it shows. */
  section: TrackerSection
  onPickSection: (section: TrackerRow) => void
  hiddenSections: readonly TrackerListSection[]
  sectionOrder: readonly TrackerListSection[]
  onSectionsChange: (sections: { hidden: TrackerListSection[]; order: TrackerListSection[] }) => void
  /** Each row's count. Null while it is read. */
  counts: Record<TrackerRow, number | null>
}

const Context = React.createContext<TrackerBlocks | null>(null)

export function TrackerBlocksProvider({ value, children }: { value: TrackerBlocks; children: React.ReactNode }) {
  return <Context.Provider value={value}>{children}</Context.Provider>
}

const listOnly = (sections: readonly string[]): TrackerListSection[] =>
  sections.filter((section): section is TrackerListSection => (TRACKER_LIST_SECTIONS as readonly string[]).includes(section))

function NotHere() {
  return <p className="p-3 text-xs text-muted-foreground">This block shows on the City tracker dashboard.</p>
}

export function TrackerSectionsBlock() {
  const blocks = React.useContext(Context)
  const hidden: readonly TrackerRow[] = blocks?.hiddenSections ?? []
  const ordered = orderSections(TRACKER_ROWS, blocks?.sectionOrder)
  const change = blocks?.onSectionsChange
  useBlockMenu(
    change
      ? ordered
          .filter((section) => (TRACKER_LIST_SECTIONS as readonly string[]).includes(section))
          .map((section) => {
            const isHidden = hidden.includes(section)
            return {
              label: TRACKER_SECTION_LABELS[section],
              ariaLabel: `${isHidden ? "Show" : "Hide"} ${TRACKER_SECTION_LABELS[section]}`,
              muted: isHidden,
              keepOpen: true,
              end: isHidden ? <EyeOffIcon aria-hidden /> : <EyeIcon aria-hidden />,
              sortKey: section,
              onSelect: () =>
                change({
                  hidden: listOnly(isHidden ? hidden.filter((other) => other !== section) : [...hidden, section]),
                  order: listOnly(ordered),
                }),
            }
          })
      : undefined,
    change ? (keys) => change({ hidden: listOnly(hidden), order: listOnly(keys) }) : undefined
  )
  if (!blocks) return <NotHere />
  return (
    <DashboardsRows<TrackerSection>
      current={blocks.section}
      onPick={(section) => blocks.onPickSection(section as TrackerRow)}
      sections={ordered
        .filter((section) => section === blocks.section || !hidden.includes(section))
        .map((section) => ({
          key: section,
          label: TRACKER_SECTION_LABELS[section],
          value: blocks.counts[section]?.toLocaleString(),
        }))}
    />
  )
}

const SectionsView = blockView({
  kind: "city-tracker-sections",
  title: "Dashboards",
  icon: <LayoutDashboardIcon />,
  Draw: TrackerSectionsBlock,
  fixed: true,
})

/** Dashboards, fixed and never in the "/" list. */
export const TRACKER_APP_BLOCKS: readonly AppBlock[] = [
  {
    key: "trackerSections",
    label: "Dashboards",
    icon: LayoutDashboardIcon,
    node: TRACKER_SECTIONS_NODE,
    extension: keepOnPage(blockNode(TRACKER_SECTIONS_NODE, {}, SectionsView)),
    offered: false,
  },
]
